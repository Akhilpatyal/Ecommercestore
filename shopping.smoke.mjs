import "dotenv/config";
import { Client } from "pg";
import { randomUUID, createHash } from "node:crypto";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const db = new Client({ connectionString: url.href });
const base = "http://127.0.0.1:3102",
  uid = randomUUID(),
  token = randomUUID(),
  oid = randomUUID();
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({
  viewport: { width: 375, height: 820 },
  reducedMotion: "reduce",
});
const guest = await browser.newPage();
page.setDefaultTimeout(10000);
const bag = async () =>
  (await (await page.request.get(base + "/api/cart")).json()).items;
await db.connect();
try {
  await db.query(
    `INSERT INTO "User"(id,email,name,"passwordHash") VALUES ($1,$2,'Test','disabled')`,
    [uid, uid + "@example.invalid"],
  );
  await db.query(
    `INSERT INTO "Session"(digest,"userId",expires) VALUES ($1,$2,NOW()+interval '10 minutes')`,
    [createHash("sha256").update(token).digest("hex"), uid],
  );
  await page
    .context()
    .addCookies([{ name: "mora_session", value: token, url: base }]);
  const ids = [];
  for (const name of ["Morning tea", "Evening coffee"]) {
    ids.push(
      (
        await db.query(
          `INSERT INTO "Product"(name,category,sku,stock,"pricePaise","updatedAt",currency) VALUES ($1,$2,$3,4,4500,NOW(),'INR') RETURNING id`,
          [name, uid, randomUUID()],
        )
      ).rows[0].id,
    );
  }
  const lines = ids.map((productId) => ({
    productId,
    quantity: 1,
    pricePaise: 4000,
    name: "Previous tea",
  }));
  await db.query(
    `INSERT INTO "Purchase"(id,"userId",customer,phone,address,items,"totalPaise") VALUES($1,$2,'Test','0000000000','Test address',$3,8000)`,
    [oid, uid, JSON.stringify(lines)],
  );
  const reorder = { action: "reorder", orderId: oid };
  assert.equal(
    (await guest.request.post(base + "/api/cart", { data: reorder })).status(),
    409,
  );
  await page.goto(base + "/account");
  await page.click("#orders summary");
  await page.getByText("Buy again", { exact: true }).click();
  await page.locator(".orderPanel[open] .row").first().waitFor();
  assert.deepEqual(
    (await bag()).map((r) => r.pricePaise),
    [4500, 4500],
  );
  await page.locator(".later").first().click();
  await page.getByText("View wishlist →").waitFor();
  assert.equal((await bag()).length, 1);
  await page.goto(base + "/account#saved");
  await page.getByText("Copy wishlist link").click();
  const link = await page.getByLabel("Wishlist link").inputValue();
  assert.equal(link, base + "/wishlist?items=" + ids[0]);
  await guest.goto(link);
  await guest.locator(".quickButton").click();
  await guest.locator(".quickBody").waitFor();
  assert(!(await guest.content()).includes(uid + "@example.invalid"));
  await page.locator(".wishEntry button").first().click();
  await page.locator(".orderPanel[open]").waitFor();
  assert.equal((await bag()).length, 2);
  await page.getByText("Checkout →").click();
  await page.fill("[name=phone]", "0000000000");
  await page.getByText("Back to bag").click();
  await page.getByText("Checkout →").click();
  assert.equal(await page.inputValue("[name=phone]"), "0000000000");
  await page.goto(base + "/products/" + ids[0]);
  await page.locator(".bundleLines input").last().check();
  await page.locator(".bundleLines button").click();
  await page.locator(".orderPanel[open]").waitFor();
  assert.deepEqual(
    (await bag()).map((r) => r.quantity),
    [2, 2],
  );
  await db.query('UPDATE "Product" SET stock=2 WHERE id=$1', [ids[1]]);
  assert.equal(
    (await page.request.post(base + "/api/cart", { data: reorder })).status(),
    409,
  );
  assert.deepEqual(
    (await bag()).map((r) => r.quantity),
    [2, 2],
  );
  console.log(
    "PASS price refresh, account-only reorder, save, share, quick view, checkout draft, bundle and stock rollback",
  );
} finally {
  await browser.close();
  await db.query('DELETE FROM "Purchase" WHERE id=$1', [oid]);
  await db.query('DELETE FROM "User" WHERE id=$1', [uid]);
  await db.query('DELETE FROM "Product" WHERE category=$1', [uid]);
  await db.end();
}
