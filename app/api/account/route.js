import { googleConfig } from "../../../lib/google.mjs";
import { needsCode, proofKey, verifyStaff } from "../../../lib/staff.mjs";
import { limited } from "../../../lib/limits";
import { mergeGuest } from "../../../lib/bags";
import { after } from "next/server";
import { issue, consume, configured } from "../../../lib/access";
function deliver(email, kind) {
  after(async () => {
    try {
      await issue(email, kind);
    } catch {
      console.error("Account email delivery failed");
    }
  });
}
import { NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";
import {
  authenticate,
  currentUser,
  digest,
  sessionKey,
  token,
} from "../../../lib/identity";

const reply = (data, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const invalid = () =>
  reply({ error: "Check your details and try again." }, 400);

export async function GET(req) {
  const user = await currentUser(req.cookies);
  if (!user || !req.nextUrl.searchParams.has("details"))
    return reply({
      googleEnabled: Boolean(googleConfig()),
      user: user
        ? {
            verifiedEmail: Boolean(user.verifiedAt),
            name: user.name,
            saved: user.saved,
            addresses: user.addresses,
          }
        : null,
    });
  const [orders, saved] = await Promise.all([
    prisma.purchase.findMany({
      where: { userId: user.id },
      include: {
        history: {
          select: { status: true, createdAt: true },
          orderBy: { id: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.product.findMany({
      where: { id: { in: user.saved }, published: true },
      select: { id: true, name: true, variantName: true },
    }),
  ]);
  const googleEnabled = Boolean(googleConfig()) && user.role === "CUSTOMER";
  const googleLinked =
    googleEnabled &&
    Boolean(
      await prisma.googleIdentity.findUnique({
        where: { userId: user.id },
        select: { userId: true },
      }),
    );
  return reply({ user, orders, saved, googleEnabled, googleLinked });
}

export async function POST(req) {
  if (
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN ||
        req.nextUrl.protocol + "//" + req.headers.get("host")) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({ error: "Invalid request origin." }, 403);
  if (await limited(req, "account", 90))
    return reply({ error: "Try again shortly." }, 429);
  const body = await req.json().catch(() => null);
  if (!body) return invalid();
  const { action, password, productId } = body;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const previous = sessionKey(req.cookies);
  if (action === "forgot" || action === "resend") {
    if (!configured())
      return reply({ error: "Email delivery is not configured." }, 503);
    if (action === "resend") {
      const user = await currentUser(req.cookies);
      if (!user) return reply({ error: "Sign in first." }, 401);
      deliver(user.email, "verify");
    } else {
      const email =
        typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)
        return invalid();
      deliver(email, "reset");
    }
    return reply({ ok: true });
  }
  if (action === "verify" || action === "reset") {
    if (
      action === "reset" &&
      (typeof password !== "string" ||
        password.length < 12 ||
        password.length > 128)
    )
      return invalid();
    const ok = await consume(
      action,
      body.token,
      password,
      await currentUser(req.cookies),
    );
    return ok
      ? reply({ ok: true })
      : reply(
          {
            error:
              "This link is invalid or expired. For verification, sign in to the same account first.",
          },
          400,
        );
  }
  if (action === "logout") {
    await prisma.session.deleteMany({ where: { digest: previous } });
    const res = reply({ ok: true });
    for (const key of ["mora_session", "cart_id", "cart_Id"])
      res.cookies.delete(key);
    return res;
  }
  if (action === "login" || action === "register") {
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128 ||
      (action === "register" && (!name || name.length > 60))
    )
      return invalid();
    const user = await authenticate({ email, password, name, action }).catch(
      (e) => {
        if (e.code === "P2002") return null;
        throw e;
      },
    );
    if (!user)
      return reply(
        {
          error:
            "Unable to sign in or register. Check your details or try again in 15 minutes.",
        },
        401,
      );
    if (action === "register" && configured()) deliver(email, "verify");
    const value = token();
    if (needsCode(user)) {
      const key = verifyStaff(user, body.staffCode);
      if (!key)
        return reply(
          {
            error: "Enter your staff authenticator code.",
            staffRequired: true,
          },
          401,
        );
      const consumed = await prisma.loginWindow.createMany({
        data: [{ key, count: 1, expires: new Date(Date.now() + 120000) }],
        skipDuplicates: true,
      });
      if (!consumed.count)
        return reply({ error: "Use the next authenticator code." }, 401);
    }
    await prisma.$transaction(
      async (tx) => {
        if (needsCode(user))
          await tx.loginWindow.create({
            data: {
              key: proofKey(user, digest(value)),
              count: 1,
              expires: new Date(Date.now() + 28800000),
            },
          });
        await mergeGuest(tx, user.id, req.cookies);
        await Promise.all([
          tx.session.deleteMany({
            where: {
              OR: [{ digest: previous }, { expires: { lt: new Date() } }],
            },
          }),
          tx.loginWindow.deleteMany({ where: { expires: { lt: new Date() } } }),
          tx.session.create({
            data: {
              digest: digest(value),
              userId: user.id,
              expires: new Date(Date.now() + 604800000),
            },
          }),
        ]);
      },
      { isolationLevel: "Serializable" },
    );
    const res = reply({ ok: true });
    res.cookies.delete("cart_id");
    res.cookies.delete("cart_Id");
    res.cookies.set("mora_session", value, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure:
        process.env.APP_ORIGIN?.startsWith("https://") ||
        req.nextUrl.protocol === "https:",
      ...(body.remember === false ? {} : { maxAge: 604800 }),
    });
    return res;
  }
  const user = await currentUser(req.cookies);
  if (!user) return reply({ error: "Please sign in." }, 401);
  const where = { id: user.id };
  if (
    action === "save" &&
    Number.isSafeInteger(productId) &&
    productId > 0 &&
    productId <= 2147483647
  ) {
    const saved = user.saved.filter((id) => id !== productId);
    if (!user.saved.includes(productId)) {
      if (
        saved.length >= 100 ||
        !(await prisma.product.findFirst({
          where: { id: productId, published: true },
        }))
      )
        return invalid();
      saved.push(productId);
    }
    await prisma.user.update({ where, data: { saved } });
    return reply({ saved });
  }
  if (action === "profile" && name && name.length <= 60)
    await prisma.user.update({ where, data: { name } });
  else if (
    action === "address" &&
    typeof body.address === "string" &&
    body.address.trim().length >= 10 &&
    body.address.length <= 500 &&
    user.addresses.length < 10
  )
    await prisma.user.update({
      where,
      data: {
        addresses: [...new Set([...user.addresses, body.address.trim()])],
      },
    });
  else if (action === "removeAddress")
    await prisma.user.update({
      where,
      data: { addresses: user.addresses.filter((a) => a !== body.address) },
    });
  else return invalid();
  return reply({ ok: true });
}
