import test from "node:test";
import assert from "node:assert/strict";
import { planAdditions } from "./shopping.mjs";
const products = [1, 2].map((id) => ({
  id,
  pricePaise: id * 100,
  currency: "INR",
  inStock: true,
  stock: 3,
  name: "Item " + id,
}));
const lines = products.map((p) => ({
  productId: p.id,
  quantity: 2,
  pricePaise: p.pricePaise,
}));
const tx = {
  product: { findMany: async () => products },
  purchase: {
    findFirst: async ({ where }) =>
      where.id === "order" && where.userId === "buyer"
        ? { items: lines }
        : null,
  },
};
const bundle = { action: "bundle", lines };
const reorder = { action: "reorder", orderId: "order" };
test("bundles add a single unit, ignoring client quantity", async () => {
  assert.deepEqual(await planAdditions(tx, null, bundle, []), [
    { productId: 1, quantity: 1 },
    { productId: 2, quantity: 1 },
  ]);
});
test("reject duplicates, changed prices and excess combined stock", async () => {
  for (const bad of [
    [lines[0], lines[0]],
    [lines[0], { ...lines[1], pricePaise: 1 }],
  ]) {
    await assert.rejects(
      planAdditions(tx, null, { ...bundle, lines: bad }, []),
    );
  }
  await assert.rejects(
    planAdditions(tx, null, bundle, [
      { product: products[1], productId: 2, quantity: 3 },
    ]),
    /stock/,
  );
});
test("only the buyer can restore an order, using the original quantities", async () => {
  for (const user of [null, { id: "other" }])
    await assert.rejects(planAdditions(tx, user, reorder, []), /unavailable/);
  const result = await planAdditions(tx, { id: "buyer" }, reorder, [
    { product: products[0], productId: 1, quantity: 1 },
  ]);
  assert.deepEqual(
    result.map((r) => r.quantity),
    [3, 2],
  );
});
