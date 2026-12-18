import { limited } from "../../../lib/limits";
import { parcel, bookShipment } from "../../../lib/carrier.mjs";
import { after } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../lib/prisma";
import { currentUser } from "../../../lib/identity";
import {
  check,
  Invalid,
  paise,
  razor,
  ready,
  shipping,
} from "../../../lib/commerce.mjs";
import {
  transition,
  stockBack,
  refundRequest,
  reconcile,
  processRefund,
} from "../../../lib/settle";
import { deliverDue } from "../../../lib/order-mail.mjs";
import { mailConfig } from "../../../lib/mail.mjs";

export async function POST(req) {
  const origin =
    process.env.APP_ORIGIN ||
    req.nextUrl.protocol + "//" + req.headers.get("host");
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  if (await limited(req, "commerce", 150))
    return Response.json({ error: "Try again shortly." }, { status: 429 });
  const user = await currentUser(req.cookies);
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  try {
    const body = await req.json();
    const { action, id } = body;
    const actor = user.id,
      admin = user.verifiedAt && user.role === "ADMIN";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const result = await prisma.$transaction(
      async (tx) => {
        const audit = (kind, orderId, amount = 0) =>
          tx.commerceEvent.create({
            data: { id: randomUUID(), actor, kind, orderId, amount },
          });
        if (action === "coupon" || action === "toggle") {
          check(admin);
          const code = String(body.code).trim().toUpperCase();
          check(/^[A-Z0-9_-]{3,24}$/.test(code), "Use a 3–24 character code");
          if (action === "toggle")
            await tx.coupon.update({
              where: { code },
              data: { active: body.active === true },
            });
          else {
            const percent = body.type === "percent",
              value = percent ? Number(body.value) : paise(body.value),
              limit = Number(body.limit),
              minimum = paise(body.minimum);
            const starts = new Date(body.starts + "T00:00:00+05:30"),
              ends = new Date(body.ends + "T23:59:59+05:30");
            check(
              starts < ends &&
                Number.isInteger(limit) &&
                limit > 0 &&
                limit <= 1000000 &&
                Number.isInteger(value) &&
                value > 0 &&
                (!percent || value < 100),
              "Check limits, dates and discount",
            );
            await tx.coupon.create({
              data: { code, percent, value, limit, minimum, starts, ends },
            });
          }
          await audit(action + ":" + code);
          return {};
        }
        if (action === "moderate" || action === "report") {
          check(action === "report" ? user.verifiedAt : admin);
          const status = action === "report" ? "REPORTED" : body.status;
          check(["APPROVED", "REJECTED", "REPORTED"].includes(status));
          const r = await tx.review.update({
            where: {
              id: Number(id),
              ...(action === "report" ? { status: "APPROVED" } : {}),
            },
            data: { status },
          });
          const rating = await tx.review.aggregate({
            where: { productId: r.productId, status: "APPROVED" },
            _avg: { stars: true },
          });
          await tx.product.update({
            where: { id: r.productId },
            data: { rating: rating._avg.stars },
          });
          await audit("review:" + r.id + ":" + status);
          return {};
        }
        check(typeof id === "string");
        const o = await tx.purchase.findUnique({ where: { id } });
        check(o && (o.userId === actor || admin), "Order unavailable");
        if (action === "review") {
          const productId = Number(body.productId),
            stars = Number(body.stars);
          check(
            o.userId === actor &&
              o.deliveredAt &&
              user.verifiedAt &&
              o.items.some((i) => i.productId === productId) &&
              Number.isInteger(stars) &&
              stars >= 1 &&
              stars <= 5 &&
              reason.length >= 3 &&
              reason.length <= 1500,
            "Verified delivery and a written review required.",
          );
          await tx.review.create({
            data: {
              userId: actor,
              orderId: id,
              productId,
              stars,
              body: reason,
            },
          });
          return {};
        }
        if (action === "pay") {
          check(
            o.linkId || Date.now() - o.createdAt.getTime() < 1800000,
            "Payment window expired. Cancel this order and try again.",
          );
          check(
            o.userId === actor &&
              o.status === "AWAITING_PAYMENT" &&
              ready() &&
              !o.paidAt,
          );
          if (o.payUrl) return { url: o.payUrl };
          check(!o.linkId, "Payment link pending. Refresh order status.");
          await tx.purchase.update({
            where: { id, linkId: null, status: "AWAITING_PAYMENT" },
            data: { linkId: "creating-" + id },
          });
          return { create: o };
        }
        if (action === "sync") {
          check(!o.refundPending || admin);
          check(o.method === "ONLINE");
          return { sync: o };
        }
        if (action === "track") {
          check(o.awb);
          return { awb: o.awb };
        }
        if (action === "cancel") {
          check(
            ["PLACED", "AWAITING_PAYMENT"].includes(o.status) && !o.paidAt,
            "Request staff cancellation for paid or processing orders.",
          );
          if (o.linkId) return { cancel: o };
          await transition(tx, o, "CANCELLED", actor);
          return {};
        }
        if (action === "request" || action === "cancelRequest") {
          const cancellation = action === "cancelRequest";
          check(
            cancellation
              ? ["PLACED", "CONFIRMED", "PROCESSING", "PACKED"].includes(
                  o.status,
                )
              : o.status === "DELIVERED",
          );
          check(
            reason.length >= 3 && reason.length <= 500,
            "Provide a reason.",
          );
          await transition(
            tx,
            o,
            cancellation ? "CANCEL_REQUESTED" : "RETURN_REQUESTED",
            actor,
            { reason },
          );
          return {};
        }
        check(admin, "Admin access required");
        if (action === "shiprocket") {
          check(
            o.status === "PACKED" && body.confirmed === "on",
            "Confirm packed order",
          );
          const data = parcel(o, body);
          await tx.commerceEvent.create({
            data: {
              id: "shipping-" + id,
              orderId: id,
              actor,
              kind: "booking_pending",
            },
          });
          return { booking: data };
        }
        if (action === "restore") {
          check(o.status === "CANCEL_REQUESTED");
          const steps = await tx.orderStep.findMany({
            where: { orderId: id },
            orderBy: { id: "desc" },
            take: 2,
          });
          const status = steps[1]?.status || "PLACED";
          await tx.purchase.update({ where: { id }, data: { status } });
          await audit("cancel_declined", id);
          return {};
        }
        if (action === "refund") {
          const amount = paise(body.amount);
          check(
            o.paidAt &&
              amount > 0 &&
              !o.refundPending &&
              amount <= o.totalPaise - o.refunded,
            "Refund exceeds captured funds or is pending",
          );
          check(
            reason.length >= 3 && reason.length <= 250,
            "Provide a refund reason",
          );
          if (o.method === "COD")
            check(body.confirmed === "on", "Confirm the offline refund first");
          else check(o.paymentId && ready());
          const updated = await tx.purchase.update({
            where: { id },
            data: {
              refundPending: amount,
              refundRef: randomUUID(),
              refundId: null,
            },
          });
          await audit("refund_requested:" + reason, id, amount);
          return { refund: updated };
        }
        const allowed = {
          CANCEL_REQUESTED: ["CANCELLED"],
          RETURN_REQUESTED: ["RETURN_APPROVED", "RETURN_REJECTED"],
          RETURN_APPROVED: ["RETURN_RECEIVED"],
          RETURN_RECEIVED: ["RESTOCKED", "INSPECTED"],
        };
        check(allowed[o.status]?.includes(action), "Invalid status change");
        await transition(tx, o, action, actor);
        if (action === "RESTOCKED") await stockBack(tx, o, "Inspected return");
        return {};
      },
      { isolationLevel: "Serializable" },
    );
    if (result.booking) {
      const shipment = await bookShipment(result.booking);
      await prisma.commerceEvent.update({
        where: { id: "shipping-" + id },
        data: { kind: "shipment:" + shipment },
      });
      return Response.json({ status: "Shiprocket shipment " + shipment });
    }
    if (result.create) {
      const o = result.create;
      const link = await razor("payment_links", {
        reference_id: o.id,
        amount: o.totalPaise,
        currency: "INR",
        accept_partial: false,
        expire_by: Math.floor(Date.now() / 1000) + 1800,
        description: "Mora order " + o.id,
        notify: { sms: false, email: false },
      });
      check(link.short_url?.startsWith("https://") && link.id);
      await prisma.purchase.update({
        where: { id: o.id, linkId: "creating-" + o.id },
        data: { linkId: link.id, payUrl: link.short_url },
      });
      return Response.json({ url: link.short_url });
    }
    if (result.cancel) {
      const o = result.cancel;
      check(!o.linkId.startsWith("creating-"), "Refresh payment status first");
      await razor(
        "payment_links/" + encodeURIComponent(o.linkId) + "/cancel",
        {},
      );
      await reconcile(o);
    }
    if (result.sync) {
      const o = result.sync;
      await reconcile(o);
    }
    if (result.awb) return Response.json(await shipping({ awb: result.awb }));
    if (result.refund) {
      const o = result.refund;
      if (o.method === "COD")
        await processRefund(o, {
          id: "cod-" + o.refundRef,
          receipt: o.refundRef,
          status: "processed",
          currency: "INR",
          amount: o.refundPending,
          payment_id: null,
        });
      else await refundRequest(o);
    }
    after(() => deliverDue(prisma, mailConfig(process.env)));
    return Response.json({ ok: true, url: result.url });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Invalid
            ? e.message
            : e.code === "P2002"
              ? "Already recorded."
              : "Check the current status before retrying.",
      },
      { status: 409 },
    );
  }
}
