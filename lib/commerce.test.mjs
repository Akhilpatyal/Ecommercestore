import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  discount,
  signature,
  verifyCapture,
  razor,
  shipping,
  ready,
  refundAmount,
} from "./commerce.mjs";
test("discount windows, redemption caps and integer paise", () => {
  const c = {
    active: true,
    starts: new Date(0),
    ends: new Date("2099-01-01"),
    limit: 1,
    used: 0,
    minimum: 500,
    value: 12,
    percent: true,
  };
  assert.equal(discount(c, 999), 119);
  assert.equal(discount({ ...c, percent: false }, 999), 12);
  for (const delta of [
    { used: 1 },
    { minimum: 2000 },
    { active: false },
    { ends: new Date(0) },
  ])
    assert.throws(() => discount({ ...c, ...delta }, 999));
});
test("webhook signature is over original bytes", () => {
  const signed = createHmac("sha256", "key").update("raw").digest("hex");
  assert.ok(signature("raw", signed, "key"));
  assert.ok(!signature("raw ", signed, "key"));
  assert.ok(!signature("raw", null, "key"));
});
test("capture must match payment link and exact currency and amount", () => {
  const order = {
    id: "test",
    method: "ONLINE",
    linkId: "plink_1",
    totalPaise: 700,
  };
  const link = {
    id: "plink_1",
    reference_id: "test",
    status: "paid",
    amount_paid: 700,
    currency: "INR",
  };
  const payment = {
    status: "captured",
    amount: 700,
    currency: "INR",
    id: "pay_1",
  };
  verifyCapture(order, link, payment);
  for (const change of [
    { status: "authorized" },
    { amount: 701 },
    { currency: "USD" },
  ])
    assert.throws(() => verifyCapture(order, link, { ...payment, ...change }));
  assert.throws(() =>
    verifyCapture(order, { ...link, reference_id: "other" }, payment),
  );
  assert.throws(() =>
    refundAmount({ ...order, paidAt: true, refunded: 300 }, "4.01"),
  );
});
test("provider requests use fixed hosts and guarded live credentials", async () => {
  const env = {
    RAZORPAY_KEY_ID: "rzp_test_unit",
    RAZORPAY_KEY_SECRET: "fake",
    RAZORPAY_WEBHOOK_SECRET: "fake",
  };
  assert.equal(ready({ ...env, RAZORPAY_KEY_ID: "rzp_live_unit" }), false);
  await razor("payment_links", { amount: 700 }, env, async (url, opt) => {
    assert.equal(url, "https://api.razorpay.com/v1/payment_links");
    assert.equal(JSON.parse(opt.body).amount, 700);
    return Response.json({});
  });
  const result = await shipping(
    { pin: "110001", cod: true },
    { SHIPROCKET_TOKEN: "test", PICKUP_PIN: "110002", PARCEL_WEIGHT_KG: "1" },
    async (url) => {
      assert.equal(
        new URL(url).searchParams.get("delivery_postcode"),
        "110001",
      );
      return Response.json({
        data: { available_courier_companies: [{ rate: 75 }, { rate: 51 }] },
      });
    },
  );
  assert.equal(result.options[0].rate, 51);
});
