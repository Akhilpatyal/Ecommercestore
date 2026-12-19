import { syncCircle } from "../../../../lib/circle.mjs";
import { after } from "next/server";
import { currentUser } from "../../../../lib/identity";
import { prisma } from "../../../../lib/prisma";
import { mailConfig } from "../../../../lib/mail.mjs";
import { queueOrderMail, deliverDue } from "../../../../lib/order-mail.mjs";
import { nextStage } from "../../../../lib/stages.mjs";

const error = (message, status = 400) =>
  Response.json({ error: message }, { status });
export async function POST(req) {
  const origin =
    process.env.APP_ORIGIN ||
    req.nextUrl.protocol + "//" + req.headers.get("host");
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error("Invalid request", 403);
  const actor = await currentUser(req.cookies);
  if (!actor?.verifiedAt || actor.role !== "ADMIN")
    return error("Access denied", 403);
  const { id, status, trackingUrl, awb } =
    (await req.json().catch(() => null)) || {};
  if (typeof id !== "string" || typeof status !== "string")
    return error("Invalid request");
  if (
    trackingUrl &&
    (status !== "SHIPPED" ||
      typeof trackingUrl !== "string" ||
      trackingUrl.length > 1200 ||
      !URL.canParse(trackingUrl) ||
      new URL(trackingUrl).protocol !== "https:" ||
      new URL(trackingUrl).username ||
      new URL(trackingUrl).password)
  )
    return error("Use an HTTPS tracking link");
  if (
    awb &&
    (status !== "SHIPPED" || typeof awb !== "string" || !/^\w{5,40}$/.test(awb))
  )
    return error("Invalid AWB");
  const config = mailConfig(process.env);
  try {
    const response = await prisma.$transaction(async (tx) => {
      const order = await tx.purchase.findUnique({ where: { id } });
      if (!order) return error("Order not found", 404);
      const payment = status === "COD_COLLECTED";
      if (
        payment
          ? order.status !== "DELIVERED" ||
            order.paidAt ||
            order.method !== "COD"
          : nextStage(order.status) !== status
      )
        return error(
          "Invalid transition. Refresh to see the latest order.",
          409,
        );
      const updated = await tx.purchase.updateMany({
        where: { id, status: order.status, paidAt: order.paidAt },
        data: payment
          ? { paidAt: new Date() }
          : {
              status,
              trackingUrl: trackingUrl || undefined,
              awb: awb || undefined,
              deliveredAt: status === "DELIVERED" ? new Date() : undefined,
            },
      });
      if (!updated.count) return error("Order changed", 409);
      await tx.orderStep.create({
        data: { actorId: actor.id, orderId: id, status },
      });
      if (payment || status === "DELIVERED") await syncCircle(tx, id);
      if (payment)
        await queueOrderMail(tx, config, order, {
          kind: "payment",
          id: "cod",
          amountPaise: order.totalPaise,
        });
      if (status === "SHIPPED")
        await queueOrderMail(tx, config, order, {
          kind: "shipped",
          id: "shipment",
          trackingUrl: trackingUrl || null,
        });
      return Response.json({ ok: true });
    });
    if (config && response.ok)
      after(async () => {
        try {
          await deliverDue(prisma, config);
        } catch {
          console.error("Order mail processing failed");
        }
      });
    return response;
  } catch (e) {
    return error(
      "Could not record this change.",
      e.code === "P2002" ? 409 : 500,
    );
  }
}
