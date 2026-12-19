import { runCampaigns } from "../../../../lib/campaigns.mjs";
import { reconcile } from "../../../../lib/settle";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "../../../../lib/prisma";
import { mailConfig } from "../../../../lib/mail.mjs";
import { deliverDue } from "../../../../lib/order-mail.mjs";

export async function GET(request) {
  if (request.method !== "GET") return new Response(null, { status: 405 });
  return run(request, process.env.CRON_SECRET);
}

export async function POST(request) {
  return run(request, process.env.ORDER_MAIL_SECRET);
}

async function run(request, secret) {
  const auth = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    secret.length < 32 ||
    auth.length !== expected.length ||
    !timingSafeEqual(auth, expected)
  )
    return new Response(null, { status: 403 });
  const pending = await prisma.purchase.findMany({
    where: {
      method: "ONLINE",
      OR: [
        {
          status: "AWAITING_PAYMENT",
          createdAt: { lt: new Date(Date.now() - 1800000) },
        },
        { refundPending: { gt: 0 } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 10,
  });
  const checks = await Promise.allSettled(pending.map(reconcile));
  const config = mailConfig(process.env);
  const orders = await deliverDue(prisma, config);
  const campaigns = await runCampaigns(
    prisma,
    config,
    process.env.MARKETING_EMAILS === "true",
  );
  return Response.json({
    checked: pending.length,
    failed: checks.filter((c) => c.status === "rejected").length,
    ...orders,
    ...campaigns,
  });
}
