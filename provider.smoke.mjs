import "dotenv/config";
import { Client } from "pg";
import { spawn } from "node:child_process";
import { randomUUID, createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { parcel, bookShipment } from "./lib/carrier.mjs";
const origin = "http://127.0.0.1:3114";
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const secret = randomUUID(),
  id = randomUUID(),
  ref = randomUUID(),
  paymentId = "pay_" + id.replaceAll("-", "");
const db = new Client({ connectionString: url.href });
await db.connect();
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3114",
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      MAIL_MODE: "local",
      APP_ORIGIN: origin,
      RAZORPAY_KEY_ID: "rzp_test_fixture",
      RAZORPAY_KEY_SECRET: "fixture",
      RAZORPAY_WEBHOOK_SECRET: secret,
    },
  },
);
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("test server unavailable")),
      20000,
    );
    server.stdout.on("data", (d) => {
      if (d.toString().includes("Ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.on("exit", () => {
      clearTimeout(timer);
      reject(Error("server exited"));
    });
  });
  await db.query(
    `INSERT INTO "Purchase"(id,customer,phone,address,items,"totalPaise",method,status,"linkId") VALUES ($1,'QA','0000000000','Fixture','[]',12000,'ONLINE','AWAITING_PAYMENT',$2)`,
    [id, ref],
  );
  const post = async (data, key = secret) => {
    const body = JSON.stringify(data);
    return (
      await fetch(origin + "/api/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": createHmac("sha256", key)
            .update(body)
            .digest("hex"),
        },
        body,
      })
    ).status;
  };
  const payment = {
    event: "payment_link.paid",
    payload: {
      payment_link: {
        entity: {
          id: ref,
          reference_id: id,
          amount_paid: 12000,
          status: "paid",
          currency: "INR",
        },
      },
      payment: {
        entity: {
          id: paymentId,
          currency: "INR",
          amount: 12000,
          status: "captured",
        },
      },
    },
  };
  assert.equal(await post(payment, "invalid"), 403);
  payment.payload.payment.entity.amount = 12;
  assert.equal(await post(payment), 409);
  payment.payload.payment.entity.amount = 12000;
  assert.equal(await post(payment), 200);
  assert.equal(await post(payment), 200);
  await db.query(
    'UPDATE "Purchase" SET "refundPending"=3500,"refundRef"=$2 WHERE id=$1',
    [id, ref],
  );
  const refund = {
    event: "refund.processed",
    payload: {
      refund: {
        entity: {
          id: randomUUID(),
          status: "processed",
          payment_id: paymentId,
          receipt: ref,
          currency: "INR",
          amount: 3500,
        },
      },
    },
  };
  assert.equal(await post(refund), 200);
  assert.equal(await post(refund), 200);
  const order = (await db.query('SELECT * FROM "Purchase" WHERE id=$1', [id]))
    .rows[0];
  assert.equal(order.refunded, 3500);
  assert.equal(order.status, "PLACED");
  assert.equal(
    (await db.query('SELECT * FROM "CommerceEvent" WHERE "orderId"=$1', [id]))
      .rowCount,
    2,
  );
  const settings = {
    SHIPROCKET_CREATE: "true",
    SHIPROCKET_PICKUP: "Test",
    SHIPROCKET_TOKEN: "fixture",
  };
  const data = parcel(
    {
      ...order,
      items: [{ productId: 1, name: "QA", quantity: 1, pricePaise: 12000 }],
    },
    {
      city: "Delhi",
      state: "Delhi",
      pin: "110001",
      weight: 1,
      length: 12,
      height: 10,
      breadth: 11,
    },
    settings,
  );
  assert.equal(data.payment_method, "Prepaid");
  assert.equal(
    await bookShipment(data, settings, async (url, opt) => {
      assert.equal(
        url,
        "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc",
      );
      assert.equal(JSON.parse(opt.body).order_items[0].selling_price, 120);
      return Response.json({ shipment_id: 123 });
    }),
    "123",
  );
  console.log(
    "PASS local signed payment/refund webhooks, bad signatures, mismatched amount, duplicate events, mocked Shiprocket submission",
  );
} finally {
  server.kill();
  await db.query('DELETE FROM "CommerceEvent" WHERE "orderId"=$1', [id]);
  await db.query('DELETE FROM "Purchase" WHERE id=$1', [id]);
  await db.end();
}
