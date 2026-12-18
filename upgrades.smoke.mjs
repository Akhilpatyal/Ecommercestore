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

  const pdf = base + "/api/orders/receipt?id=" + first;
  assert.equal((await admin.request.get(pdf)).status(), 404);
  const result = await page.request.get(pdf);
  assert.equal(result.status(), 200);
  assert.equal((await result.body()).subarray(0, 4).toString(), "%PDF");
  assert.equal(
    (await send(page, { action: "view", id: pid }, "interests")).views.length,
    0,
  );
  await send(page, { action: "sync", enabled: true }, "interests");
  assert.equal(
    (await send(page, { action: "view", id: pid }, "interests")).views[0].id,
    pid,
  );
  await send(page, { action: "watch", id: pid }, "interests");
  assert.equal(
    (await send(page, { action: "sync", enabled: false }, "interests")).views
      .length,
    0,
  );
  const csvUrl = base + "/api/admin/catalog";
  assert.equal((await page.request.get(csvUrl)).status(), 403);
  const template = await (await admin.request.get(csvUrl + "?template")).text();
  const rev = (
    await db.query('SELECT revision FROM "Product" WHERE id=$1', [pid])
  ).rows[0].revision;
  const csv =
    template.trimEnd() +
    "\n" +
    uid +
    ",Test item,QA,,90,2,1,true,true,,,,," +
    rev;
  const post = (commit) =>
    admin.request.post(csvUrl + (commit ? "?commit=yes" : ""), {
      data: csv,
      headers: { origin: base, "Content-Type": "text/csv" },
    });
  const preview = await post(false);
  assert.equal(preview.status(), 200, await preview.text());
  assert.equal((await post(true)).status(), 200);
  assert.equal((await post(true)).status(), 409);
  assert.equal(
    (await (await page.request.get(base + "/api/interests")).json()).alerts[0]
      .price,
    9000,
  );
  console.log("PDF, CSV, alerts, history passed");
  await page.goto(base + "/products", { waitUntil: "networkidle" });
  const checks = page.locator(".compareChoice input");
  await checks.first().check();
  await checks.nth(1).check();
  await page.locator(".comparebar button").first().click();
  await page.locator(".compareSheet tbody").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".lookup input").fill("cofee");
  await page.locator("#matches a").first().waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForURL(/products\/\d+/);
  console.log("Comparison and typo search passed");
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
