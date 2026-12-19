import { syncCircle } from "./circle.mjs";
import { prisma } from "./prisma";
import { check, verifyCapture, razor } from "./commerce.mjs";
import { mailConfig } from "./mail.mjs";
import { queueOrderMail } from "./order-mail.mjs";

export async function stockBack(tx, o, reason) {
  for (const item of o.items) {
    const product = await tx.product.update({
      where: { id: item.productId },
      data: { stock: { increment: item.quantity }, revision: { increment: 1 } },
    });
    await tx.productChange.create({
      data: {
        productId: item.productId,
        orderId: o.id,
        reason,
        stockDelta: item.quantity,
        balance: product.stock,
        pricePaise: product.pricePaise,
        changes: {},
      },
    });
  }
}
export async function transition(tx, o, status, actor, data = {}) {
  const result = await tx.purchase.updateMany({
    where: { id: o.id, status: o.status, paidAt: o.paidAt, linkId: o.linkId },
    data: { status, ...data },
  });
  check(result.count, "Order changed. Refresh and retry.");
  await tx.orderStep.create({
    data: { orderId: o.id, status, actorId: actor },
  });
  if (status === "CANCELLED") {
    await stockBack(tx, o, "Cancelled");
    await syncCircle(tx, o.id);
    if (o.coupon)
      await tx.coupon.update({
        where: { code: o.coupon },
        data: { used: { decrement: 1 } },
      });
  }
}
export async function settle(link, payment) {
  const o = await prisma.purchase.findUnique({ where: { linkId: link.id } });
  if (!o) return false;
  if (!o.paidAt) check(o.status === "AWAITING_PAYMENT");
  verifyCapture(o, link, payment);
  if (o.paidAt) return o.paymentId === payment.id;
  await prisma.$transaction(async (tx) => {
    await transition(tx, o, "PLACED", "razorpay", {
      paidAt: new Date(),
      paymentId: payment.id,
      payUrl: null,
    });
    await tx.commerceEvent.create({
      data: {
        id: payment.id,
        orderId: o.id,
        actor: "razorpay",
        kind: "payment",
        amount: o.totalPaise,
      },
    });
    await queueOrderMail(tx, mailConfig(process.env), o, {
      kind: "payment",
      amountPaise: o.totalPaise,
      id: payment.id,
    });
  });
  return true;
}
export async function processRefund(o, refund) {
  if (!o || !o.refundPending || refund.receipt !== o.refundRef) return;
  check(
    refund.amount === o.refundPending &&
      refund.payment_id === o.paymentId &&
      refund.currency === "INR" &&
      refund.id,
    "Refund mismatch",
  );
  const success = refund.status === "processed";
  const finished = success || refund.status === "failed";
  await prisma.$transaction(async (tx) => {
    const changed = await tx.purchase.updateMany({
      where: {
        id: o.id,
        refundRef: refund.receipt,
        refundPending: refund.amount,
      },
      data: {
        refundId: refund.id,
        refundPending: finished ? 0 : refund.amount,
        refunded: { increment: success ? refund.amount : 0 },
      },
    });
    if (!changed.count || !finished) return;
    if (success) await syncCircle(tx, o.id);
    await tx.commerceEvent.create({
      data: {
        id: refund.id,
        orderId: o.id,
        actor: "provider",
        kind: success ? "refund" : "refund_failed",
        amount: refund.amount,
      },
    });
    if (success)
      await queueOrderMail(tx, mailConfig(process.env), o, {
        kind: "refund",
        amountPaise: refund.amount,
        id: refund.id,
      });
  });
}
export async function refundRequest(o) {
  const result = await razor(
    "payments/" + encodeURIComponent(o.paymentId) + "/refund",
    { amount: o.refundPending, receipt: o.refundRef, speed: "normal" },
  );
  await processRefund(o, result);
}
export async function reconcile(o) {
  if (
    o.status === "AWAITING_PAYMENT" &&
    !o.linkId &&
    Date.now() - o.createdAt.getTime() >= 1800000
  ) {
    return prisma.$transaction((tx) =>
      transition(tx, o, "CANCELLED", "expiry"),
    );
  }
  if (o.linkId?.startsWith("creating-")) {
    const result = await razor(
      "payment_links?reference_id=" + encodeURIComponent(o.id),
    );
    const found = result.payment_links?.find((l) => l.reference_id === o.id);
    if (found) {
      check(found.short_url?.startsWith("https://"));
      await prisma.purchase.update({
        where: { id: o.id, linkId: o.linkId },
        data: { linkId: found.id, payUrl: found.short_url },
      });
    } else if (Date.now() - o.createdAt.getTime() > 60000)
      await prisma.purchase.update({
        where: { id: o.id, linkId: o.linkId },
        data: { linkId: null },
      });
    return;
  }
  if (o.refundPending) {
    if (o.refundId)
      return processRefund(
        o,
        await razor("refunds/" + encodeURIComponent(o.refundId)),
      );
    const result = await razor(
      "payments/" + encodeURIComponent(o.paymentId) + "/refunds",
    );
    const found = result.items?.find((r) => r.receipt === o.refundRef);
    if (found) return processRefund(o, found);
    return refundRequest(o);
  }
  if (o.status !== "AWAITING_PAYMENT" || !o.linkId) return;
  const link = await razor("payment_links/" + encodeURIComponent(o.linkId));
  check(link.reference_id === o.id);
  if (link.status === "paid") {
    const paymentId =
      link.payments?.find((p) => p.status === "captured" || p.status === "paid")
        ?.payment_id || link.payments?.[0]?.payment_id;
    check(paymentId, "Awaiting captured payment");
    return settle(
      link,
      await razor("payments/" + encodeURIComponent(paymentId)),
    );
  }
  if (["expired", "cancelled"].includes(link.status))
    await prisma.$transaction((tx) =>
      transition(tx, o, "CANCELLED", "razorpay"),
    );
}
