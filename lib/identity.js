import { needsCode, proofKey } from "./staff.mjs";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { prisma } from "./prisma";

const derive = promisify(scrypt);
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export const sessionKey = (cookies) =>
  digest(cookies.get("mora_session")?.value || "");
export async function currentUser(cookies) {
  if (!cookies.has("mora_session")) return null;
  const row = await prisma.session.findFirst({
    where: { digest: sessionKey(cookies), expires: { gt: new Date() } },
    select: {
      user: {
        select: {
          id: true,
          email: true,
          verifiedAt: true,
          name: true,
          role: true,
          saved: true,
          addresses: true,
        },
      },
    },
  });
  if (row?.user && needsCode(row.user)) {
    const key = proofKey(row.user, sessionKey(cookies));
    if (
      !key ||
      !(await prisma.loginWindow.findFirst({
        where: { key, expires: { gt: new Date() } },
      }))
    )
      return null;
  }
  return row?.user ?? null;
}
export async function passwordDigest(password, salt = token()) {
  const result = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864,
  });
  return salt + ":" + result.toString("hex");
}
export async function authenticate({ email, password, name, action }) {
  const now = Date.now();
  const window = 900000;
  const key = digest(email + "|" + Math.floor(now / window));
  const attempts = await prisma.loginWindow.upsert({
    where: { key },
    create: { key, count: 1, expires: new Date(now + window) },
    update: { count: { increment: 1 } },
  });
  if (attempts.count > 10) return null;
  const existing = await prisma.user.findUnique({ where: { email } });
  const [salt, hash] = existing?.passwordHash.split(":") ?? [token(), null];
  const passwordHash = await passwordDigest(password, salt);
  if (action === "register") {
    if (existing) return null;
    return prisma.user.create({
      data: { name, email, passwordHash },
    });
  }
  return hash &&
    timingSafeEqual(
      Buffer.from(passwordHash),
      Buffer.from(existing.passwordHash),
    )
    ? existing
    : null;
}
