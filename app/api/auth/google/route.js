import { NextResponse } from "next/server";
import { googleConfig, beginGoogle } from "../../../../lib/google.mjs";
import { currentUser, sessionKey } from "../../../../lib/identity";
import { limited } from "../../../../lib/limits";

export async function POST(req) {
  const config = googleConfig();
  if (!config || req.headers.get("origin") !== config.origin)
    return new Response("Google sign-in unavailable", { status: 403 });
  if (await limited(req, "google", 60))
    return new Response("Please retry in a minute.", { status: 429 });
  const member = await currentUser(req.cookies);
  const link = req.nextUrl.searchParams.get("link") === "1";
  if (
    link !== Boolean(member) ||
    (member && (member.role !== "CUSTOMER" || !member.verifiedAt))
  )
    return new Response(null, { status: 403 });
  const { url, verifier } = beginGoogle(config, sessionKey(req.cookies), link);
  const response = NextResponse.json({ url });
  response.headers.set("Cache-Control", "private, no-store");
  response.cookies.set(
    "mora_google",
    (req.nextUrl.searchParams.get("temporary") === "1" ? "temp." : "") +
      verifier,
    {
      path: "/api/auth/google/callback",
      httpOnly: true,
      secure: config.origin.startsWith("https:"),
      sameSite: "lax",
      maxAge: 600,
    },
  );
  return response;
}
