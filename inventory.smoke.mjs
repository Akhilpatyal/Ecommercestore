import { chromium } from "playwright-core";
import { Client } from "pg";
import "dotenv/config";
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";

const base = "http://127.0.0.1:3102",
  url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const db = new Client({ connectionString: url.href });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const uid = randomUUID(),
  secret = randomUUID(),
  sku = "QA-" + uid;
const headers = { origin: base };
const carts = [];
await db.connect();
try {
  await db.query(
    `INSERT INTO "User"(id,name,email,"passwordHash",role,"verifiedAt") VALUES ($1,'QA',$2,'disabled','CATALOG',NOW())`,
    [uid, uid + "@example.invalid"],
  );
  await db.query(
    `INSERT INTO "Session"(digest,"userId",expires) VALUES ($1,$2,NOW()+interval '10 minutes')`,
    [createHash("sha256").update(secret).digest("hex"), uid],
  );
  const write = (data) =>
    page.request.post(base + "/api/admin/products", { headers, data });
  assert.equal((await write({})).status(), 403);
  await page
    .context()
    .addCookies([{ name: "mora_session", value: secret, url: base }]);
  await page.goto(base + "/admin", { waitUntil: "networkidle" });
  await page.getByText("Add product", { exact: true }).click();
  const form = page.locator("dialog[open]");
  for (const [k, v] of Object.entries({
    sku,
    name: "Cocoa",
    category: "Test",
    price: "18.50",
    stock: "1",
    variantName: "100 g",
    variantGroup: uid,
    description: "Test product",
  }))
    await form.locator("[name=" + k + "]").fill(v);
  await form.locator("[name=published]").check();
  await form.getByText("Save product").click();
  await form.waitFor({ state: "hidden" });
  const item = (await db.query('SELECT id FROM "Product" WHERE sku=$1', [sku]))
    .rows[0];
  assert.ok(item);
  const fields = {
    sku,
    name: "Cocoa",
    category: "Test",
    price: "18.50",
    stock: "1",
    lowStockAt: "2",
    variantGroup: uid,
    variantName: "100 g",
    published: true,
    inStock: true,
    reason: "Recount",
  };
  const other = await write({
    ...fields,
    sku: sku + "-B",
    variantName: "200 g",
    price: "32.00",
  });
  assert.equal(other.status(), 200);
  assert.equal((await write(fields)).status(), 409);
  const id = item.id;
  await page.goto(base + "/admin?low=1&q=" + uid, { waitUntil: "networkidle" });
  await page.getByText("Edit", { exact: true }).first().click();
  await page.locator("dialog[open] [name=reason]").fill("Price correction");
  await page.locator("dialog[open] [name=price]").fill("34.50");
  await page.locator("dialog[open] .pill").click();
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 });
    await page.goto(base + "/products/" + id, { waitUntil: "networkidle" });
    assert.equal(await page.locator(".variants a").count(), 2);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    if ([375, 1440].includes(width))
      await page.screenshot({
        path: "verification/detail-" + width + ".png",
        fullPage: true,
      });
  }
  await page.getByLabel("Zoom product").click();
  await page.getByLabel("Close preview").click();
  await page.getByText("Buy now", { exact: true }).click();
  await page.getByText("Place order", { exact: false }).waitFor();
  const cart = (await page.context().cookies()).find(
    (c) => c.name === "cart_id",
  );
  assert.equal(cart, undefined);
  const checkout = async () => {
    const client = await browser.newContext();
    const added = await client.request.post(base + "/api/cart", {
      data: { productId: id },
    });
    assert.equal(added.status(), 200);
    carts.push(
      (await client.cookies()).find((c) => c.name === "cart_id").value,
    );
    const { items } = await added.json();
    return () =>
      client.request.post(base + "/api/cart", {
        data: {
          checkout: true,
          customer: uid,
          phone: "0000000000",
          address: "Test address only",
          items,
        },
      });
  };
  const buyers = await Promise.all([checkout(), checkout()]);
  const statuses = (await Promise.all(buyers.map((f) => f())))
    .map((r) => r.status())
    .sort();
  assert.deepEqual(statuses, [200, 409]);
  assert.equal((await write({ ...fields, id, revision: 0 })).status(), 409);
  assert.equal(
    (
      await write({ ...fields, id, revision: 1, published: false, stock: "0" })
    ).status(),
    200,
  );
  const rows = (
    await db.query(
      'SELECT "stockDelta" FROM "ProductChange" WHERE "productId"=$1 ORDER BY id',
      [id],
    )
  ).rows;
  assert.deepEqual(
    rows.map((r) => r.stockDelta),
    [1, -1, 0],
  );
  console.log(
    "PASS role guard, create, edit, variants, zoom, buy now, last-unit race, stale revision, archive and stock ledger",
  );
} finally {
  await browser.close();
  await db.query('DELETE FROM "Cart" WHERE "userId"=$1', [uid]);
  await db.query('DELETE FROM "Purchase" WHERE customer=$1', [uid]);
  await db.query('DELETE FROM "Cart" WHERE id=ANY($1::text[])', [carts]);
  await db.query(
    'DELETE FROM "ProductChange" WHERE "productId" IN (SELECT id FROM "Product" WHERE sku=ANY($1::text[]))',
    [[sku, sku + "-B"]],
  );
  await db.query('DELETE FROM "Product" WHERE sku=ANY($1::text[])', [
    [sku, sku + "-B"],
  ]);
  await db.query('DELETE FROM "User" WHERE id=$1', [uid]);
  await db.end();
}
