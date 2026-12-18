import { signature, ready } from "../../../lib/commerce.mjs";
import { settle, processRefund, reconcile } from "../../../lib/settle";
import { prisma } from "../../../lib/prisma";
import { after } from "next/server";
import { deliverDue } from "../../../lib/order-mail.mjs";
import { mailConfig } from "../../../lib/mail.mjs";
export async function POST(req) {
  const raw = Buffer.from(await req.arrayBuffer());
  if (
    !ready() ||
    !signature(
      raw,
      req.headers.get("x-razorpay-signature"),
      process.env.RAZORPAY_WEBHOOK_SECRET,
    )
  )
    return new Response(null, { status: 403 });
  try {
    const { event, payload } = JSON.parse(raw.toString());
    const link = payload.payment_link?.entity;
    if (event === "payment_link.paid") {
      if (!(await settle(link, payload.payment.entity)))
        return new Response(null, { status: 409 });
    } else if (
      ["payment_link.expired", "payment_link.cancelled"].includes(event)
    ) {
      const order = await prisma.purchase.findUnique({
        where: { linkId: link.id },
      });
      if (order) await reconcile(order);
    } else if (["refund.processed", "refund.failed"].includes(event)) {
      const r = payload.refund.entity;
      await processRefund(
        await prisma.purchase.findUnique({
          where: { paymentId: r.payment_id },
        }),
        r,
      );
    }
    after(() => deliverDue(prisma, mailConfig(process.env)));
    return Response.json({ ok: true });
  } catch {
    return new Response(null, { status: 409 });
  }
}
