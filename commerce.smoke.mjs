import { chromium } from "playwright-core";
import { Client } from "pg";
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import "dotenv/config";
import fs from "node:fs";
const db = new Client({ connectionString: process.env.DATABASE_URL });
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const base = "http://127.0.0.1:3102";
const uid = randomUUID(),
  staff = randomUUID(),
  code = "QA" + uid.slice(0, 8).toUpperCase();
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage(),
  admin = await browser.newPage();
page.setDefaultTimeout(7000);
admin.setDefaultTimeout(7000);
await db.connect();
let pid;
try {
  for (const [id, role, client] of [
    [uid, "CUSTOMER", page],
    [staff, "ADMIN", admin],
  ]) {
    const token = randomUUID();
    await db.query(
      `INSERT INTO "User"(id,email,name,"passwordHash",role,"verifiedAt") VALUES ($1,$2,'Test','disabled',$3,NOW())`,
      [id, id + "@example.invalid", role],
    );
    await db.query(
      `INSERT INTO "Session"(digest,"userId",expires) VALUES ($1,$2,NOW()+interval '10 minutes')`,
      [createHash("sha256").update(token).digest("hex"), id],
    );
    await client
      .context()
      .addCookies([{ name: "mora_session", value: token, url: base }]);
  }
  pid = (
    await db.query(
      `INSERT INTO "Product"(name,category,sku,stock,"pricePaise","updatedAt",currency) VALUES ('Test item','QA',$1,3,10000,NOW(),'INR') RETURNING id`,
      [uid],
    )
  ).rows[0].id;
  const send = async (client, data, path = "commerce", status = 200) => {
    const r = await client.request.post(base + "/api/" + path, {
      headers: { origin: base },
      data,
    });
    const text = await r.text();
    assert.equal(
      r.status(),
      status,
      data.action + " " + path + " " + text.slice(0, 80),
    );
    return JSON.parse(text);
  };
  const coupon = {
    action: "coupon",
    type: "percent",
    code,
    value: "10",
    minimum: "50",
    limit: "1",
    starts: "2020-01-01",
    ends: "2035-12-31",
  };
  await send(page, coupon, "commerce", 409);
  await send(admin, coupon);
  const checkout = async () => {
    const { items } = await send(page, { productId: pid }, "cart");
    const quote = await send(
      page,
      { items, coupon: code, quote: true },
      "cart",
    );
    assert.equal(quote.totalPaise, 9000);
    const data = {
      items,
      checkout: true,
      coupon: code,
      customer: "QA",
      address: "Test address 110001",
      phone: "0000000000",
    };
    await send(page, { ...data, expected: 1 }, "cart", 409);
    return (await send(page, { ...data, expected: 9000 }, "cart")).order;
  };
  const first = await checkout();
  await send(page, { id: first, action: "cancel" });
  await send(page, { id: first, action: "cancel" }, "commerce", 409);
  const id = await checkout();
  await send(
    page,
    { action: "review", id, productId: pid, stars: 5, reason: "premature" },
    "commerce",
    409,
  );
  for (const status of [
    "CONFIRMED",
    "PROCESSING",
    "PACKED",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "COD_COLLECTED",
  ])
    await send(admin, { id, status }, "admin/orders");
  await send(page, {
    action: "review",
    id,
    productId: pid,
    stars: 5,
    reason: "Verified QA review",
  });
  const review = (
    await db.query('SELECT id FROM "Review" WHERE "userId"=$1', [uid])
  ).rows[0];
  await send(admin, { id: review.id, action: "moderate", status: "APPROVED" });
  await page.goto(base + "/products/" + pid, { waitUntil: "networkidle" });
  await page.getByText("Verified QA review", { exact: true }).waitFor();
  assert.ok(await page.locator("script[type='application/ld+json']").count());
  const sitemap = await page.request.get(base + "/sitemap.xml");
  assert.ok((await sitemap.text()).includes("/products/" + pid));
  assert.equal(
    (await page.request.get(base)).headers()["x-content-type-options"],
    "nosniff",
  );
  await send(page, { action: "request", id, reason: "QA return" });
  for (const action of ["RETURN_APPROVED", "RETURN_RECEIVED", "RESTOCKED"])
    await send(admin, { id, action });
  await send(admin, { id, action: "RESTOCKED" }, "commerce", 409);
  const refund = {
    action: "refund",
    id,
    reason: "Test refund",
    confirmed: "on",
  };
  await send(admin, { ...refund, amount: "50" });
  await send(admin, { ...refund, amount: "41" }, "commerce", 409);
  await send(admin, { ...refund, amount: "40" });
  assert.equal(
    (await db.query('SELECT stock FROM "Product" WHERE id=$1', [pid])).rows[0]
      .stock,
    3,
  );
  await admin.goto(base + "/admin/commerce", { waitUntil: "networkidle" });
  await admin.getByText("Store performance").waitFor();
  await admin.getByText(code, { exact: true }).waitFor();
  await admin.getByText("Export daily CSV").waitFor();
  console.log(
    "PASS roles, coupon quote, tamper rejection, cancellation, verified review, moderation, SEO, headers, inspection, stock restoration, partial and full COD refunds, analytics",
  );
} finally {
  await browser.close();
  const jobs = await db.query(
    'SELECT m.id FROM "OrderMail" m JOIN "Purchase" p ON m."orderId"=p.id WHERE p."userId"=$1',
    [uid],
  );
  for (const m of jobs.rows)
    fs.rmSync(".env.mail/order-" + m.id + ".txt", { force: true });
  await db.query(
    'DELETE FROM "CommerceEvent" WHERE actor=ANY($1::text[]) OR "orderId" IN (SELECT id FROM "Purchase" WHERE "userId"=$2)',
    [[uid, staff], uid],
  );
  await db.query('DELETE FROM "Review" WHERE "userId"=$1', [uid]);
  await db.query('DELETE FROM "Coupon" WHERE code=$1', [code]);
  await db.query('DELETE FROM "Purchase" WHERE "userId"=$1', [uid]);
  await db.query('DELETE FROM "User" WHERE id=ANY($1::text[])', [[uid, staff]]);
  await db.query('DELETE FROM "ProductChange" WHERE "productId"=$1', [pid]);
  await db.query('DELETE FROM "Product" WHERE sku=$1', [uid]);
  await db.end();
}
