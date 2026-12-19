import test from "node:test";
import assert from "node:assert/strict";
import { hour, cartEvent, watchEvents, runCampaigns } from "./campaigns.mjs";
import { validTopics } from "./topics.mjs";
import { sendAccountMail } from "./mail.mjs";
const product = {
  id: 1,
  name: "Tea",
  pricePaise: 5000,
  currency: "INR",
  published: true,
  inStock: true,
  stock: 1,
};
test("subscriptions accept only distinct known categories", () => {
  for (const bad of [null, "price", ["stock", "stock"], ["__proto__"], [true]])
    assert.equal(validTopics(bad), false);
  assert.ok(validTopics([]));
  assert.ok(validTopics(["review", "stock"]));
});
test("cart requires a recent, unchanged and purchasable bag after opt-in", () => {
  const now = new Date(),
    since = new Date(+now - 5 * hour);
  const row = { product, quantity: 1, updatedAt: new Date(+now - 4 * hour) };
  assert.equal(cartEvent([row], since, now).topic, "cart");
  for (const rows of [
    [],
    [{ ...row, updatedAt: now }],
    [{ ...row, quantity: 2 }],
    [{ ...row, updatedAt: new Date(+now - 80 * hour) }],
  ])
    assert.equal(cartEvent(rows, since, now), null);
  assert.equal(cartEvent([row], now, now), null);
});
test("only watched, available items trigger opted-in alert types", () => {
  const row = { watchPrice: 5500, watchStock: true, product };
  assert.deepEqual(
    watchEvents(["price"], [row]).map((e) => e.topic),
    ["price"],
  );
  assert.equal(watchEvents(["stock"], [row])[0].topic, "stock");
  assert.equal(
    watchEvents(["price"], [{ ...row, watchPrice: 4500 }]).length,
    0,
  );
  assert.equal(
    watchEvents(
      ["price", "stock"],
      [{ ...row, product: { ...product, published: false } }],
    ).length,
    0,
  );
});
test("Resend campaign headers and disabled delivery", async () => {
  let payload;
  const unsubscribe = "https://example.invalid/api/unsubscribe?token=test";
  await sendAccountMail(
    { options: {}, mode: "resend" },
    { email: "test@example.invalid", eventId: "id", unsubscribe },
    () => ({
      sendMail: async (m) => {
        payload = m;
      },
    }),
  );
  assert.equal(payload.headers["Resend-Idempotency-Key"], "campaign/id");
  assert.equal(payload.headers["List-Unsubscribe"], "<" + unsubscribe + ">");
  assert.equal(
    payload.headers["List-Unsubscribe-Post"],
    "List-Unsubscribe=One-Click",
  );
  assert.equal((await runCampaigns(null, {}, false)).campaignChecked, 0);
});
test("failed sends are counted and a revoked subscription stops dispatch", async () => {
  const now = new Date();
  let consent = true;
  const db = {
    emailPreference: {
      findMany: async () => [
        { userId: "test", topics: ["stock"], changedAt: now },
      ],
      updateMany: async () => ({ count: 1 }),
      findFirst: async () =>
        consent
          ? { token: "test", user: { email: "test@example.invalid" } }
          : null,
    },
    interest: { findMany: async () => [{ watchStock: true, product }] },
    campaignMail: {
      findMany: async () => [],
      upsert: async () => ({ id: "id", attempts: 0 }),
      updateMany: async () => ({ count: 1 }),
    },
  };
  let calls = 0;
  const run = () =>
    runCampaigns(
      db,
      { mode: "local", origin: "http://localhost:3102" },
      true,
      async () => {
        calls++;
        throw Error("fixture");
      },
    );
  assert.equal((await run()).campaignFailed, 1);
  consent = false;
  assert.equal((await run()).campaignFailed, 0);
  assert.equal(calls, 1);
});
