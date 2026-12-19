import "dotenv/config";
import { Client } from "pg";
import { chromium } from "playwright-core";
import { randomUUID, createHash } from "node:crypto";
import { stages } from "./lib/stages.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const db = new Client({ connectionString: url.href });
await db.connect();
const base = "http://127.0.0.1:3102";
const b = await chromium.launch({ channel: "chrome" });
const buyer = await b.newPage({ viewport: { width: 375, height: 812 } }),
  admin = await b.newPage(),
  friend = await b.newPage();
const uid = randomUUID(),
  aid = randomUUID(),
  fid = randomUUID();
const post = async (p, path, data, status = 200) => {
  const r = await p.request.post(base + "/api/" + path, {
    headers: { origin: base },
    data,
  });
  const result = await r.text();
  assert.equal(r.status(), status, path + " " + result.slice(0, 100));
  return JSON.parse(result);
};
const summary = async (p) => (await p.request.get(base + "/api/circle")).json();
const original = (
  await db.query('SELECT redemption FROM "CircleSettings" WHERE id=1')
).rows[0].redemption;
let pid;
try {
  for (const [id, page, role] of [
    [uid, buyer, "CUSTOMER"],
    [fid, friend, "CUSTOMER"],
    [aid, admin, "ADMIN"],
  ]) {
    const token = randomUUID();
    await db.query(
      `INSERT INTO "User"(id,email,name,"passwordHash",role,"verifiedAt") VALUES ($1,$2,'Test','disabled',$3,NOW())`,
      [id, id + "@example.invalid", role],
    );
    await db.query(
      `INSERT INTO "Session"(digest,"userId",expires) VALUES ($1,$2,NOW()+interval '15 minutes')`,
      [createHash("sha256").update(token).digest("hex"), id],
    );
    await page
      .context()
      .addCookies([{ name: "mora_session", value: token, url: base }]);
    page.setDefaultTimeout(9000);
  }
  pid = (
    await db.query(
      `INSERT INTO "Product"(name,category,sku,stock,"pricePaise","updatedAt",currency) VALUES ('Tea','QA',$1,10,60000,NOW(),'INR') RETURNING id`,
      [uid],
    )
  ).rows[0].id;
  await post(friend, "circle", { action: "join" });
  const invitation = (await summary(friend)).code;
  await buyer.goto(base + "/account#circle");
  await buyer.fill("#circle input", invitation);
  await buyer.getByText("Join Mora Circle", { exact: true }).click();
  await buyer.locator(".circleCard").waitFor();
  await post(buyer, "circle", { action: "toggle", active: true }, 403);
  await post(admin, "circle", { action: "toggle", active: false });
  const add = async () => (await post(buyer, "cart", { productId: pid })).items;
  const checkout = async (items, points = 0) =>
    (
      await post(buyer, "cart", {
        items,
        points,
        expected: 60000 - points * 100,
        checkout: true,
        customer: "QA",
        phone: "0000000000",
        address: "Test address 110001",
      })
    ).order;
  const deliver = async (id) => {
    for (const status of stages.slice(1))
      await post(admin, "admin/orders", { id, status });
  };
  const pay = async (id) =>
    post(admin, "admin/orders", { id, status: "COD_COLLECTED" });
  const first = await checkout(await add());
  await deliver(first);
  assert.equal((await summary(buyer)).points, 0);
  await pay(first);
  assert.equal((await summary(buyer)).points, 37);
  assert.equal((await summary(friend)).points, 25);
  const items = await add();
  await post(buyer, "cart", { quote: true, items, points: 37 }, 409);
  await post(admin, "circle", { action: "toggle", active: true });
  await buyer.goto(base + "/products#bag");
  await buyer.getByText("Checkout →").click();
  await buyer.locator(".usePoints button").click();
  await buyer.getByText("Remove points").waitFor();
  assert.equal(await buyer.locator(".bagTotal span").textContent(), "₹563");
  const second = await checkout(items, 37);
  assert.equal((await summary(buyer)).points, 0);
  await post(buyer, "commerce", { id: second, action: "cancel" });
  assert.equal((await summary(buyer)).points, 37);
  const third = await checkout(await add(), 37);
  await deliver(third);
  await pay(third);
  assert.equal((await summary(buyer)).points, 11);
  const refund = (id, amount) =>
    post(admin, "commerce", {
      id,
      action: "refund",
      amount,
      reason: "Fixture refund",
      confirmed: "on",
    });
  await refund(first, "150");
  assert.equal((await summary(friend)).points, 0);
  assert.equal((await summary(buyer)).points, -17);
  await refund(third, "563");
  assert.equal((await summary(buyer)).points, 9);
  const adjustment = {
    action: "adjust",
    requestId: randomUUID(),
    code: (await summary(buyer)).code,
    points: 10,
    note: "Courtesy credit",
  };
  await post(admin, "circle", adjustment);
  await post(admin, "circle", adjustment, 409);
  assert.equal((await summary(buyer)).points, 19);
  await admin.goto(base + "/admin/commerce");
  await admin.locator(".circleAdmin").waitFor();
  console.log(
    "PASS referral, delivery, COD collection, pause, checkout discount, cancellation, partial and full refunds, admin adjustment and duplicate prevention",
  );
} finally {
  await b.close();
  await db.query('UPDATE "CircleSettings" SET redemption=$1 WHERE id=1', [
    original,
  ]);
  const ids = (
    await db.query('SELECT id FROM "Purchase" WHERE "userId"=$1', [uid])
  ).rows.map((r) => r.id);
  for (const row of (
    await db.query('SELECT id FROM "OrderMail" WHERE "orderId"=ANY($1)', [ids])
  ).rows)
    fs.rmSync(".env.mail/order-" + row.id + ".txt", { force: true });
  await db.query(
    'DELETE FROM "CommerceEvent" WHERE actor=$1 OR "orderId"=ANY($2)',
    [aid, ids],
  );
  await db.query('DELETE FROM "Purchase" WHERE "userId"=$1', [uid]);
  await db.query('DELETE FROM "User" WHERE id=ANY($1)', [[uid, aid, fid]]);
  await db.query('DELETE FROM "ProductChange" WHERE "productId"=$1', [pid]);
  await db.query('DELETE FROM "Product" WHERE id=$1', [pid]);
  await db.end();
}
