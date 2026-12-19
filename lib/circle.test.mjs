import test from "node:test";
import assert from "node:assert/strict";
import {
  earned,
  restored,
  tierFor,
  rewardSaving,
  limitFor,
} from "./circle.mjs";
test("Circle thresholds use net paise and whole points", () => {
  assert.deepEqual([4999, 5000, 9999, 10000].map(earned), [0, 1, 1, 2]);
  assert.deepEqual(
    [0, 499999, 500000, 1500000, 3000000].map((n) => tierFor(n).tier),
    ["Member", "Member", "Gold", "Platinum", "Black"],
  );
  assert.equal(limitFor(-2, 5000), 0);
  assert.equal(limitFor(1000, 49999), 99);
});
test("Redemption requires verified access, a sufficient balance and no coupon", async () => {
  const tx = {
    circleSettings: { findUnique: async () => ({ redemption: true }) },
    circleEntry: { aggregate: async () => ({ _sum: { points: 42 } }) },
  };
  const owner = { verifiedAt: new Date(), role: "CUSTOMER", id: "u" };
  assert.equal(await rewardSaving(tx, owner, 40, 20000, ""), 4000);
  for (const points of [-1, 0.1, 41, "40"])
    await assert.rejects(rewardSaving(tx, owner, points, 20000, ""));
  await assert.rejects(rewardSaving(tx, null, 20, 20000, ""));
  await assert.rejects(rewardSaving(tx, owner, 20, 20000, "SAVE"));
  await assert.rejects(rewardSaving(tx, owner, 43, 50000, ""));
});
test("Refund restoration uses cumulative amounts, including the last point", () => {
  assert.equal(restored(17, 1000, 3000, false), 5);
  assert.equal(restored(17, 2000, 3000, false), 11);
  assert.equal(restored(17, 3000, 3000, false), 17);
  assert.equal(restored(17, 0, 3000, true), 17);
});
