import { prisma } from "./prisma";
import { digest } from "./identity";
export async function limited(req, scope, max) {
  const now = Date.now();
  const ip =
    process.env.TRUST_PROXY === "true"
      ? req.headers.get("x-real-ip") || "unknown"
      : "shared";
  const key = digest(scope + ":" + ip + ":" + Math.floor(now / 60000));
  const expires = new Date(now + 120000);
  const [row] =
    await prisma.$queryRaw`INSERT INTO "LoginWindow" ("key","count","expires") VALUES (${key},1,${expires}) ON CONFLICT ("key") DO UPDATE SET "count"="LoginWindow"."count"+1 RETURNING "count"`;
  return row.count > max;
}
