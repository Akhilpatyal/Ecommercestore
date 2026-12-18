import { connection, NextResponse } from "next/server";
import {
  googleConfig,
  challenge,
  exchange,
  resolveGoogle,
} from "../../../../../lib/google.mjs";
import {
  sessionKey,
  token,
  digest,
  currentUser,
} from "../../../../../lib/identity";
import { mergeGuest } from "../../../../../lib/bags";
import { prisma } from "../../../../../lib/prisma";

export async function GET(req) {
  await connection();
  const config = googleConfig();
  if (!config || req.method !== "GET")
    return new Response(null, { status: 404 });
  const secure = config.origin.startsWith("https:");
  function finish(status) {
    const res = NextResponse.redirect(
      config.origin + "/account?google=" + status,
      303,
    );
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.cookies.set("mora_google", "", {
      path: "/api/auth/google/callback",
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge: 0,
    });
    return res;
  }
  try {
    const cookie = req.cookies.get("mora_google")?.value;
    const temporary = cookie?.startsWith("temp.");
    const verifier = temporary ? cookie.slice(5) : cookie;
    if (!verifier || !/^[-\w]{43}$/.test(verifier)) return finish("failed");
    const member = await currentUser(req.cookies);
    const previous = sessionKey(req.cookies);
    const { state, nonce } = challenge(verifier, previous, Boolean(member));
    const params = req.nextUrl.searchParams;
    if (params.get("state") !== state) return finish("failed");
    if (params.get("error") === "access_denied") return finish("cancelled");
    const code = params.get("code");
    if (!code || code.length > 4096 || params.has("error"))
      return finish("failed");
    const profile = await exchange(config, code, verifier, nonce);
    const value = token();
    const ok = await prisma.$transaction(
      async (tx) => {
        const userId = await resolveGoogle(tx, profile, member);
        if (!userId) return false;
        await mergeGuest(tx, userId, req.cookies);
        await tx.session.deleteMany({ where: { digest: previous } });
        await tx.session.create({
          data: {
            digest: digest(value),
            userId,
            expires: new Date(Date.now() + 604800000),
          },
        });
        return true;
      },
      { isolationLevel: "Serializable" },
    );
    if (!ok) return finish("conflict");
    const res = finish(member ? "linked" : "success");
    res.cookies.delete("cart_id");
    res.cookies.delete("cart_Id");
    res.cookies.set("mora_session", value, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure,
      ...(temporary ? {} : { maxAge: 604800 }),
    });
    return res;
  } catch {
    return finish("failed");
  }
}
