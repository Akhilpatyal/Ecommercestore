import { randomBytes, randomUUID } from "node:crypto";
import { currentUser } from "../../../lib/identity";
import { limited } from "../../../lib/limits";
import { prisma } from "../../../lib/prisma";
import { check, Invalid } from "../../../lib/commerce.mjs";
import { balance, enabled, tierFor } from "../../../lib/circle.mjs";
const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET(req) {
  const user = await currentUser(req.cookies);
  if (!user?.verifiedAt || user.role !== "CUSTOMER") return reply(null, 403);
  const member = await prisma.circleMember.findUnique({
    where: { userId: user.id },
  });
  const redemption = await enabled(prisma);
  if (!member) return reply({ redemption });
  const [{ points, spend }, history] = await Promise.all([
    balance(prisma, user.id),
    prisma.circleEntry.findMany({
      where: { memberId: user.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { kind: true, points: true, createdAt: true, note: true },
    }),
  ]);
  return reply({
    code: member.code,
    points,
    spend,
    redemption,
    history,
    ...tierFor(spend),
  });
}
export async function POST(req) {
  if (
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN || req.nextUrl.origin) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply(null, 403);
  if (await limited(req, "circle", 40))
    return reply({ error: "Try again later." }, 429);
  const user = await currentUser(req.cookies);
  if (!user?.verifiedAt)
    return reply({ error: "Verify your account first." }, 403);
  const body = await req.json().catch(() => null);
  if (
    !body ||
    (body.action === "join" ? user.role !== "CUSTOMER" : user.role !== "ADMIN")
  )
    return reply({ error: "Access denied." }, 403);
  const code = String(body.code ?? "")
    .toUpperCase()
    .trim();
  try {
    await prisma.$transaction(
      async (tx) => {
        const member = code
          ? await tx.circleMember.findUnique({ where: { code } })
          : null;
        if (body.action === "join") {
          if (code) {
            check(
              member && member.userId !== user.id,
              "Check the invitation code.",
            );
            check(
              !(await tx.purchase.count({ where: { userId: user.id } })),
              "Invitations are for first-time shoppers. Join without a code.",
            );
          }
          await tx.circleMember.create({
            data: {
              userId: user.id,
              code: randomBytes(6).toString("hex").toUpperCase(),
              sponsorId: member?.userId,
            },
          });
          return;
        }
        if (body.action === "toggle") {
          check(typeof body.active === "boolean");
          await tx.circleSettings.update({
            where: { id: 1 },
            data: { redemption: body.active },
          });
          await tx.commerceEvent.create({
            data: {
              id: randomUUID(),
              actor: user.id,
              kind: body.active ? "circle_enabled" : "circle_paused",
            },
          });
          return;
        }
        check(body.action === "adjust" && member, "Check the member code.");
        const { points, requestId } = body;
        const note = String(body.note ?? "").trim();
        check(
          Number.isInteger(points) &&
            points !== 0 &&
            Math.abs(points) <= 1000 &&
            note.length >= 3 &&
            note.length <= 160 &&
            /^[a-f0-9-]{36}$/.test(requestId),
          "Enter a reason and a whole adjustment of up to 1,000 points.",
        );
        await tx.circleEntry.create({
          data: {
            id: "manual:" + requestId,
            memberId: member.userId,
            kind: "Adjustment",
            actor: user.id,
            points,
            note,
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
    return reply({ ok: true });
  } catch (e) {
    return reply(
      {
        error:
          e instanceof Invalid
            ? e.message
            : "Could not save. Refresh and check the history before retrying.",
      },
      409,
    );
  }
}
