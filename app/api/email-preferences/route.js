import { currentUser, token } from "../../../lib/identity";
import { prisma } from "../../../lib/prisma";
import { validTopics } from "../../../lib/topics.mjs";
const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET(req) {
  const user = await currentUser(req.cookies);
  if (!user) return reply(null, 401);
  const row = await prisma.emailPreference.findUnique({
    where: { userId: user.id },
    select: { topics: true },
  });
  return reply({ topics: row?.topics ?? [] });
}
export async function POST(req) {
  if (
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN || req.nextUrl.origin) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply(null, 403);
  const user = await currentUser(req.cookies);
  if (!user) return reply(null, 401);
  const { topics } = (await req.json().catch(() => null)) || {};
  if (!validTopics(topics))
    return reply({ error: "Choose valid email preferences." }, 400);
  if (topics.length && !user.verifiedAt)
    return reply({ error: "Verify your email before subscribing." }, 403);
  const data = { topics, changedAt: new Date(), nextCheck: new Date() };
  await prisma.emailPreference.upsert({
    where: { userId: user.id },
    create: { ...data, userId: user.id, token: token() },
    update: data,
  });
  return reply({ topics });
}
