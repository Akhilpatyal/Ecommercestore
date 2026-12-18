import { chromium } from "playwright-core";
import { Client } from "pg";
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
const base = "http://127.0.0.1:3102";
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const db = new Client({ connectionString: url.href });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(7000);
page.on("pageerror", (e) => console.error(e.message.slice(0, 150)));
const sku = randomUUID(),
  email = sku + "@example.invalid",
  password = randomUUID();
let testCart, receiptFile;
const messagePath = (kind) =>
  ".env.mail/" +
  createHash("sha256").update(email).digest("hex") +
  "-" +
  kind +
  ".txt";
async function accessLink(kind) {
  for (let n = 0; n < 60; n++) {
    if (fs.existsSync(messagePath(kind))) {
      const link = fs.readFileSync(messagePath(kind), "utf8").split("\n")[2];
      if (link?.startsWith(base + "/account/access#")) return link;
    }
    await page.waitForTimeout(100);
  }
  throw Error(
    "Missing local message. Set MAIL_MODE=local and APP_ORIGIN=" + base,
  );
}
await db.connect();
fs.mkdirSync("verification", { recursive: true });
try {
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base, { waitUntil: "networkidle" });
    await page.locator(".hero").waitFor();
    await page.screenshot({
      path: "verification/home-" + width + ".png",
      fullPage: true,
    });
    console.log(
      width,
      await page.evaluate(() => document.documentElement.scrollWidth),
    );
  }
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + "/products", { waitUntil: "networkidle" });
    await page.locator(".resulthead").waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.screenshot({
      path: "verification/results-" + width + ".png",
      fullPage: true,
    });
    if (width === 375) {
      await page.click(".mobileFilter");
      await page.fill("dialog [name=max]", "40");
      await page.click("dialog .pill");
      await page.locator(".chips a").first().waitFor();
      assert.ok((await page.locator("article").count()) > 0);
      await page.locator(".chips a").first().click();
      await page.waitForURL((u) => !u.searchParams.has("max"));
    }
  }
  console.log("Listing viewport and mobile filter checks passed");
  await page.goto(base, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 375, height: 840 });
  await page.getByLabel("Slide 2").click();
  await page.getByLabel("Account", { exact: true }).click();
  await page.getByRole("button",{name:"Create Account",exact:true}).click();
  await page.fill("[name=name]", "Mora QA");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.click("button.pill");
  await page.locator("#orders").waitFor();
  console.log("Registered");
  const verify = await accessLink("verify");
  await page.goto(verify);
  await page.getByText("Confirm email", { exact: true }).click();
  await page.getByText("Email verified.").waitFor();
  await page.goto(base + "/account");
  await page.getByText("Email verified", { exact: true }).waitFor();
  await page.fill("textarea", "Test address 110001");
  await page.getByText("Save address").click();
  await page.getByText("Remove", { exact: true }).waitFor();
  await page.goto(base + "/admin");
  await page.waitForTimeout(800);
  assert.equal(await page.locator("table").count(), 0);
  const {
    rows: [{ id }],
  } = await db.query(
    `INSERT INTO "Product" (name,category,sku,currency,stock,"pricePaise","updatedAt") VALUES ('Sample','Test',$1,'INR',1,3333,NOW()) RETURNING id`,
    [sku],
  );
  await page.goto(base + "/products/" + id, { waitUntil: "networkidle" });
  await page.click(".wish");
  await page.locator(".wish[aria-pressed=true]").waitFor();
  await page.getByRole("button", { name: /Add to bag/ }).click();
  await page.getByText("Checkout →").click();
  await page.fill("[name=phone]", "0000000000");
  await page.selectOption("dialog select", { index: 1 });
  await page.getByText("Place order", { exact: false }).click();
  await page.getByText("Order placed").waitFor();
  const receiptQuery =
    'SELECT m.id,m."sentAt",p."receiptEmail" FROM "OrderMail" m JOIN "Purchase" p ON m."orderId"=p.id WHERE p."receiptEmail"=$1';
  let receipts;
  for (let i = 0; i < 50; i++) {
    receipts = (await db.query(receiptQuery, [email])).rows;
    if (receipts[0]?.sentAt) break;
    await page.waitForTimeout(100);
  }
  assert.equal(receipts.length, 1);
  assert.ok(receipts[0].sentAt);
  receiptFile = ".env.mail/order-" + receipts[0].id + ".txt";
  const receipt = fs.readFileSync(receiptFile, "utf8");
  assert.match(receipt, /Due on delivery: .33\.33/);
  assert.doesNotMatch(receipt, /110001|0000000000/);
  console.log("Local order confirmation passed");
  await page.goto(base + "/account");
  await page.locator("#orders details").waitFor();
  console.log("Order, address, wishlist and customer access passed");
  await db.query('UPDATE "Product" SET stock=5 WHERE sku=$1', [sku]);
  const bag = async () =>
    (await (await page.request.get(base + "/api/cart")).json()).items;
  const add = async () => {
    assert.equal(
      (
        await page.request.post(base + "/api/cart", { data: { productId: id } })
      ).status(),
      200,
    );
  };
  await add();
  testCart = (await page.context().cookies()).find((c) => c.name === "cart_id");
  await page.getByText("Sign out").click();
  await page.waitForURL(base + "/");
  assert.equal((await bag()).length, 0);
  await add();
  testCart = (await page.context().cookies()).find((c) => c.name === "cart_id");
  await page.goto(base + "/account");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.click("button.pill");
  await page.locator("#orders details").waitFor();
  assert.equal((await bag())[0].quantity, 2);
  const anonymous = await browser.newContext();
  await anonymous.addCookies([testCart]);
  assert.equal(
    (await (await anonymous.request.get(base + "/api/cart")).json()).items
      .length,
    0,
  );
  const orderId = (
    await db.query('SELECT id FROM "Purchase" WHERE "receiptEmail"=$1', [email])
  ).rows[0].id;
  const move = async (status, trackingUrl) =>
    (
      await page.request.post(base + "/api/admin/orders", {
        headers: { origin: base },
        data: { id: orderId, status, trackingUrl },
      })
    ).status();
  assert.equal(await move("CONFIRMED"), 403);
  await db.query('UPDATE "User" SET role=$1 WHERE email=$2', [
    "CATALOG",
    email,
  ]);
  await page.goto(base + "/admin");
  await page.locator("table").waitFor();
  assert.equal(await page.getByText(/Order value/).count(), 0);
  await db.query('UPDATE "User" SET role=$1 WHERE email=$2', ["ADMIN", email]);
  await page.reload();
  await page.getByText(/Order value/).waitFor();
  await page.goto(base + "/admin/orders?q=" + orderId, {
    waitUntil: "networkidle",
  });
  await page.locator("summary").click();
  assert.equal(await move("DELIVERED"), 409);
  for (const status of ["CONFIRMED", "PROCESSING", "PACKED"])
    assert.equal(await move(status), 200);
  assert.equal(await move("SHIPPED", "http://example.invalid"), 400);
  assert.equal(await move("SHIPPED", "https://example.invalid/parcel"), 200);
  assert.equal(await move("COD_COLLECTED"), 409);
  for (const status of ["OUT_FOR_DELIVERY", "DELIVERED", "COD_COLLECTED"])
    assert.equal(await move(status), 200);
  assert.equal(await move("COD_COLLECTED"), 409);
  await page.goto(base + "/account", { waitUntil: "networkidle" });
  await page.locator("summary").click();
  await page.getByText("Track shipment", { exact: false }).waitFor();
  const messages = (await db.query(receiptQuery, [email])).rows;
  assert.equal(messages.length, 3);
  assert.ok(messages.every((m) => m.sentAt));
  console.log(
    "Login, cart merge, isolation, admin, shipment, COD payment and duplicate checks passed",
  );
  const customer = await browser.newContext();
  const client = await customer.newPage();
  client.setDefaultTimeout(6000);
  await client.goto(base + "/account/access");
  await client.fill("[name=email]", email);
  await client.getByText("Send reset link").click();
  await client.getByText(/If an account matches/).waitFor();
  const reset = await accessLink("reset");
  const nextPassword = randomUUID();
  await client.goto(reset);
  await client.fill("[name=password]", nextPassword);
  await client.getByText("Update password").click();
  await client.getByText(/Password updated/).waitFor();
  assert.equal(
    (await (await page.request.get(base + "/api/account")).json()).user,
    null,
  );
  // Open the used link as a new document, avoiding a hash-only navigation.
  const replay = await customer.newPage();
  await replay.goto(reset);
  await replay.fill("[name=password]", randomUUID());
  await replay.getByText("Update password").click();
  await replay.getByText(/invalid or expired/).waitFor();
  await replay.close();
  await client.goto(base + "/account");
  await client.fill("[name=email]", email);
  await client.fill("[name=password]", nextPassword);
  await client.click("button.pill");
  await client.locator("#orders").waitFor();
  console.log(
    "Verification, reset, revocation, replay rejection and new login passed",
  );
} catch (e) {
  console.log("Smoke check failed");
  throw e;
} finally {
  const cart =
    testCart ||
    (await page.context().cookies()).find((c) => c.name === "cart_id");
  await browser.close();
  const mailRows = await db.query(
    'SELECT m.id FROM "OrderMail" m JOIN "Purchase" p ON m."orderId"=p.id WHERE p."receiptEmail"=$1',
    [email],
  );
  for (const m of mailRows.rows)
    fs.rmSync(".env.mail/order-" + m.id + ".txt", { force: true });
  await db.query(
    'DELETE FROM "Purchase" WHERE "userId" IN (SELECT id FROM "User" WHERE email=$1)',
    [email],
  );
  await db.query('DELETE FROM "User" WHERE email=$1', [email]);
  if (cart) await db.query('DELETE FROM "Cart" WHERE id=$1', [cart.value]);
  await db.query(
    'DELETE FROM "ProductChange" WHERE "productId" IN (SELECT id FROM "Product" WHERE sku=$1)',
    [sku],
  );
  await db.query('DELETE FROM "Product" WHERE sku=$1', [sku]);
  for (const kind of ["verify", "reset"])
    fs.rmSync(messagePath(kind), { force: true });
  if (receiptFile) fs.rmSync(receiptFile, { force: true });
  await db.end();
}
