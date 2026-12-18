import { prisma } from "./prisma";
import { digest, token, passwordDigest } from "./identity";
import { mkdir, writeFile } from "node:fs/promises";
import { mailConfig, sendAccountMail } from "./mail.mjs";

const config = mailConfig(process.env);
export function configured() {
  return config !== null;
}

export async function issue(email, kind) {
  if (!configured()) return;
  const now = Date.now(),
    window = 900000;
  const key = digest([kind, email, Math.floor(now / window)].join("|"));
  const attempts = await prisma.loginWindow.upsert({
    where: { key },
    create: { key, count: 1, expires: new Date(now + window) },
    update: { count: { increment: 1 } },
  });
  if (attempts.count > 3) return;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || (kind === "verify" && user.verifiedAt)) return;
  const value = token(),
    minutes = kind === "verify" ? 60 : 15;
  const data = {
    digest: digest(value),
    expires: new Date(now + minutes * 60000),
  };
  await prisma.accessLink.upsert({
    where: { userId_kind: { userId: user.id, kind } },
    create: { userId: user.id, kind, ...data },
    update: data,
  });
  const url = config.origin + "/account/access#" + kind + "=" + value;
  const subject =
    kind === "verify" ? "Verify your Mora email" : "Reset your Mora password";
  const text =
    subject +
    " within " +
    minutes +
    " minutes.\n\n" +
    url +
    "\n\nIf you did not request this, ignore this message.";
  if (config.mode === "local") {
    await mkdir(".env.mail", { recursive: true, mode: 0o700 });
    await writeFile(".env.mail/" + digest(email) + "-" + kind + ".txt", text, {
      mode: 0o600,
    });
    return;
  }
  await sendAccountMail(config, { email, subject, text });
}

export async function consume(kind, value, password, viewer) {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) return false;
  const key = digest(value);
  const link = await prisma.accessLink.findUnique({ where: { digest: key } });
  if (
    !link ||
    link.kind !== kind ||
    link.expires <= new Date() ||
    (kind === "verify" && viewer?.id !== link.userId)
  )
    return false;
  const passwordHash =
    kind === "reset" ? await passwordDigest(password) : undefined;
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.accessLink.deleteMany({
      where: { digest: key, kind, expires: { gt: new Date() } },
    });
    if (!claimed.count) return false;
    const userId = link.userId;
    await tx.user.update({
      where: { id: userId },
      data: { verifiedAt: new Date(), passwordHash },
    });
    if (kind === "reset") {
      await tx.session.deleteMany({ where: { userId } });
      await tx.accessLink.deleteMany({ where: { userId } });
    }
    return true;
  });
}
