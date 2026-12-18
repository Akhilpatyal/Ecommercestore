import sharp from "sharp";
if (process.env.TEST_CLOUDINARY !== "yes")
  throw Error("Set TEST_CLOUDINARY=yes only for a live disposable upload.");
let uploaded;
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
  const path = base + "/api/admin/photos";
  const sample = {
    name: "sample.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 180, height: 180, channels: 3, background: "#285541" },
    })
      .png()
      .toBuffer(),
  };
  assert.equal(
    (
      await page.request.post(path, { headers, multipart: { photo: sample } })
    ).status(),
    403,
  );
  const write = (data) =>
    page.request.post(base + "/api/admin/products", { headers, data });
  assert.equal((await write({})).status(), 403);
  await page
    .context()
    .addCookies([{ name: "mora_session", value: secret, url: base }]);
  assert.equal(
    (
      await page.request.post(path, {
        headers,
        multipart: { photo: { ...sample, buffer: Buffer.from("bad input") } },
      })
    ).status(),
    400,
  );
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

  const pick = form.locator("input[type=file]");
  await pick.setInputFiles([sample, sample]);
  await form.locator(".photoRow img").nth(1).waitFor();
  await form.getByText("Make cover").click();
  await form.getByText("Remove").last().click();
  assert.equal(await form.locator(".photoRow").count(), 1);
  await page.setViewportSize({ width: 375, height: 810 });
  assert(await form.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await form.getByText("Replace").click();
  await pick.setInputFiles(sample);
  const pending = page.waitForResponse((r) => r.url() === path, {
    timeout: 40000,
  });
  await form.getByText("Save product").click();
  const r = await pending;
  assert.equal(r.status(), 200, "Cloudinary upload failed, HTTP " + r.status());
  uploaded = (await r.json()).url;
  await form.waitFor({ state: "hidden" });
  const {
    rows: [record],
  } = await db.query('SELECT id, images FROM "Product" WHERE sku=$1', [sku]);
  assert.deepEqual(record.images, [uploaded]);
  await page.goto(base + "/products/" + record.id);
  const img = page.locator(".photos button.art img");
  await img.waitFor();
  await img.evaluate((el) => el.decode());
  assert((await img.getAttribute("src")).includes("q_auto,f_auto"));
  console.log(
    "PASS permission, malformed image, preview, cover, replace, mobile, live upload, DB URL and CDN delivery",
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

  if (uploaded) {
    const m = new URL(uploaded).pathname.match(
      /\/(mora\/products\/[0-9a-f-]{36})\.webp$/,
    );
    assert(m);
    const public_id = m[1],
      timestamp = Math.floor(Date.now() / 1000);
    const {
      CLOUDINARY_CLOUD_NAME: cloud,
      CLOUDINARY_API_SECRET: secret,
      CLOUDINARY_API_KEY: api_key,
    } = process.env;
    const signature = createHash("sha256")
      .update(
        "invalidate=true&public_id=" +
          public_id +
          "&timestamp=" +
          timestamp +
          secret,
      )
      .digest("hex");
    const res = await fetch(
      "https://api.cloudinary.com/v1_1/" + cloud + "/image/destroy",
      {
        method: "POST",
        body: new URLSearchParams({
          invalidate: "true",
          public_id,
          api_key,
          timestamp,
          signature,
        }),
      },
    );
    assert.equal((await res.json()).result, "ok");
    console.log("Temporary Cloudinary asset removed");
  }
}
