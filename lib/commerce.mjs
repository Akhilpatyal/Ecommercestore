import { createHmac, timingSafeEqual } from "node:crypto";
export class Invalid extends Error {}
export function check(value, msg = "Invalid request") {
  if (!value) throw new Invalid(msg);
}
export function discount(c, subtotal, now = new Date()) {
  check(
    c?.active &&
      c.starts <= now &&
      now < c.ends &&
      c.used < c.limit &&
      subtotal >= c.minimum,
    "Coupon unavailable or minimum not met.",
  );
  const saving = c.percent ? Math.floor((subtotal * c.value) / 100) : c.value;
  check(
    saving > 0 && saving < subtotal,
    "Coupon cannot be applied to this total.",
  );
  return saving;
}
export function paise(input) {
  check(
    typeof input === "string" && /^\d{1,7}(\.\d{1,2})?$/.test(input),
    "Use a rupee amount with up to two decimals.",
  );
  return Math.round(Number(input) * 100);
}
export function refundAmount(order, value) {
  const amount = paise(value);
  check(
    order.paidAt &&
      !order.refundPending &&
      amount > 0 &&
      amount <= order.totalPaise - order.refunded,
    "Check captured funds and pending refunds.",
  );
  return amount;
}
export function signature(body, header, secret) {
  if (!secret || !header || !/^[a-f0-9]{64}$/i.test(header)) return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(body).digest(),
    Buffer.from(header, "hex"),
  );
}
export function ready(env = process.env) {
  return Boolean(
    env.RAZORPAY_KEY_ID &&
    env.RAZORPAY_KEY_SECRET &&
    env.RAZORPAY_WEBHOOK_SECRET &&
    (env.RAZORPAY_KEY_ID.startsWith("rzp_test_") ||
      env.PAYMENTS_LIVE === "true"),
  );
}
export async function razor(path, data, env = process.env, request = fetch) {
  check(ready(env), "Payment service unavailable");
  const res = await request("https://api.razorpay.com/v1/" + path, {
    method: data ? "POST" : "GET",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(
          env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET,
        ).toString("base64"),
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(10000),
    redirect: "error",
    cache: "no-store",
  });
  check(
    res.ok,
    "Provider did not confirm the request. Check status before retrying.",
  );
  return res.json();
}
export function verifyCapture(order, link, payment) {
  check(
    order.method === "ONLINE" &&
      order.linkId === link.id &&
      link.reference_id === order.id &&
      link.status === "paid" &&
      payment.status === "captured" &&
      payment.amount === order.totalPaise &&
      link.amount_paid === order.totalPaise &&
      payment.currency === "INR" &&
      link.currency === "INR" &&
      /^pay_\w+$/.test(payment.id),
    "Unconfirmed payment",
  );
}
export async function shipping(params, env = process.env, request = fetch) {
  check(env.SHIPROCKET_TOKEN, "Carrier is not configured.");
  const path = params.awb
    ? "track/awb/" + encodeURIComponent(params.awb)
    : "serviceability/?" +
      new URLSearchParams({
        pickup_postcode: env.PICKUP_PIN,
        delivery_postcode: params.pin,
        cod: params.cod ? "1" : "0",
        weight: env.PARCEL_WEIGHT_KG,
      });
  const r = await request(
    "https://apiv2.shiprocket.in/v1/external/courier/" + path,
    {
      headers: { Authorization: "Bearer " + env.SHIPROCKET_TOKEN },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    },
  );
  check(r.ok, "Carrier unavailable");
  const result = await r.json();
  if (params.awb)
    return {
      status:
        result.tracking_data?.shipment_track?.[0]?.current_status ||
        "No tracking update",
    };
  const rates = (result.data?.available_courier_companies || [])
    .filter((c) => Number.isFinite(Number(c.rate)))
    .sort((a, b) => a.rate - b.rate);
  return {
    options: rates
      .slice(0, 3)
      .map((c) => ({
        carrier: c.courier_name,
        estimate: c.etd,
        rate: Number(c.rate),
      })),
  };
}
