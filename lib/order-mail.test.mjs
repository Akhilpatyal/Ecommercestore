import test from "node:test";
import assert from "node:assert/strict";
import {
  validRecipient,
  orderMessage,
  queueOrderMail,
  deliverDue,
} from "./order-mail.mjs";
import { sendAccountMail } from "./mail.mjs";
const order = {
  id: "order-1",
  receiptEmail: "qa@example.invalid",
  items: [{ quantity: 2, name: "Tea", pricePaise: 3333 }],
  totalPaise: 6666,
  phone: "9999999999",
  address: "Private street",
};
test("COD confirmation uses snapshot and omits private details", () => {
  const { text } = orderMessage(order, { kind: "confirmation" });
  assert.match(text, /2 × Tea/);
  assert.match(text, /Due on delivery: ₹66.66/);
  assert.doesNotMatch(text, /Private|999999|Payment received/);
  assert.equal(
    validRecipient("bad@example.org\r\nBcc:someone@example.org"),
    false,
  );
});
test("shipping, payment and partial refund carry only event details", () => {
  assert.match(
    orderMessage(order, {
      kind: "shipped",
      trackingUrl: "https://example.com/track",
    }).text,
    /example.com\/track/,
  );
  assert.match(
    orderMessage(order, { kind: "payment", amountPaise: 6666 }).text,
    /Payment received: ₹66.66/,
  );
  assert.match(
    orderMessage(order, { kind: "refund", amountPaise: 500 }).text,
    /Refund issued: ₹5.00/,
  );
  assert.throws(() =>
    orderMessage(order, { kind: "refund", amountPaise: 6667 }),
  );
  assert.throws(() =>
    orderMessage(order, {
      kind: "shipped",
      trackingUrl: "javascript:alert(1)",
    }),
  );
});
test("stable event ID and provider header", async () => {
  const config = { mode: "resend", options: {} };
  let row;
  const tx = {
    orderMail: {
      upsert: async (arg) => {
        row = arg;
      },
    },
  };
  await queueOrderMail(tx, config, order, {
    kind: "refund",
    amountPaise: 55,
    id: "ref-1",
  });
  assert.equal(row.where.eventKey, "order-1:refund:ref-1");
  await sendAccountMail(
    config,
    { ...orderMessage(order, row.create.event), eventId: "123" },
    () => ({
      sendMail: async (m) =>
        assert.equal(m.headers["Resend-Idempotency-Key"], "order/123"),
    }),
  );
});
test("competing workers claim one message", async () => {
  let attempts = 0,
    sent = 0;
  const db = {
    orderMail: {
      findMany: async () => [
        { id: "one", order, attempts: 0, event: { kind: "confirmation" } },
      ],
      updateMany: async () => ({ count: attempts++ ? 0 : 1 }),
      update: async () => {},
    },
  };
  const run = () =>
    deliverDue(db, { mode: "local" }, async () => {
      sent++;
    });
  await Promise.all([run(), run()]);
  assert.equal(sent, 1);
});

test("worker reports failed sends separately and continues the batch", async (t) => {
  t.mock.method(console, "error", () => {});
  const completed = [];
  const db = {
    orderMail: {
      findMany: async () =>
        ["retry", "ok"].map((id) => ({
          id,
          order,
          attempts: 0,
          event: { kind: "confirmation" },
        })),
      updateMany: async () => ({ count: 1 }),
      update: async ({ where }) => completed.push(where.id),
    },
  };
  const result = await deliverDue(
    db,
    { mode: "local" },
    async (_config, message) => {
      if (message.eventId === "retry") throw Error("temporary failure");
    },
  );
  assert.deepEqual(result, { sent: 1, mailFailed: 1 });
  assert.deepEqual(completed, ["ok"]);
  assert.deepEqual(await deliverDue(db, null), { sent: 0, mailFailed: 0 });
});
