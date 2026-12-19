import "dotenv/config";
import { Client } from "pg";
import { randomUUID, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/ecommerce");
const db = new Client({ connectionString: url.href });
const base = "http://127.0.0.1:3117",
  uid = randomUUID(),
  token = randomUUID(),
  secret = randomUUID();
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.setDefaultTimeout(9000);
await db.connect();
let server;
const messages = async () =>
  (
    await db.query('SELECT id,topic FROM "CampaignMail" WHERE "userId"=$1', [
      uid,
    ])
  ).rows;
try {
  assert.equal(
    (
      await db.query(
        'SELECT 1 FROM "EmailPreference" WHERE cardinality(topics)>0 LIMIT 1',
      )
    ).rowCount,
    0,
    "Use an isolated local database",
  );
  assert.equal(
    (
      await db.query(
        `SELECT 1 FROM "Purchase" WHERE method='ONLINE' AND (status='AWAITING_PAYMENT' OR "refundPending">0) LIMIT 1`,
      )
    ).rowCount,
    0,
  );
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3117",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        APP_ORIGIN: base,
        ORDER_MAIL_SECRET: secret,
        MAIL_MODE: "local",
        MARKETING_EMAILS: "true",
        PAYMENTS_LIVE: "false",
        SHIPROCKET_CREATE: "false",
      },
    },
  );
  for (let i = 0; i < 40; i++) {
    if (
      await fetch(base + "/api/email-preferences")
        .then((r) => r.status === 401)
        .catch(() => false)
    )
      break;
    await wait(500);
  }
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
  const preferences = base + "/api/email-preferences";
  assert.equal(
    (
      await page.request.post(preferences, {
        headers: { origin: base },
        data: { topics: ["cart"] },
      })
    ).status(),
    403,
  );
  await db.query('UPDATE "User" SET "verifiedAt"=NOW() WHERE id=$1', [uid]);
  await page.goto(base + "/account#emails");
  const inputs = page.locator("#emails input");
  await inputs.first().waitFor();
  assert.equal(await inputs.count(), 5);
  for (const input of await inputs.all()) {
    assert.equal(await input.isChecked(), false);
    await input.check();
  }
  await page.getByText("Save email preferences").click();
  await page.getByText("Email preferences saved.").waitFor();
  const ids = [];
  for (const name of ["Tea", "Coffee"]) {
    ids.push(
      (
        await db.query(
          `INSERT INTO "Product"(name,category,sku,stock,"pricePaise","updatedAt",currency) VALUES ($1,$2,$3,4,4500,NOW(),'INR') RETURNING id`,
          [name, uid, randomUUID()],
        )
      ).rows[0].id,
    );
  }
  await db.query(
    `UPDATE "EmailPreference" SET "changedAt"=NOW()-interval '8 days' WHERE "userId"=$1`,
    [uid],
  );
  await db.query(`INSERT INTO "Cart"(id,"userId") VALUES ($1,$1)`, [uid]);
  await db.query(
    `INSERT INTO "CartItem"("cartId","productId","updatedAt") VALUES ($1,$2,NOW()-interval '5 hours')`,
    [uid, ids[0]],
  );
  await db.query(
    `INSERT INTO "Interest"("userId","productId","watchPrice","watchStock") VALUES ($1,$2,6000,true)`,
    [uid, ids[0]],
  );
  await db.query(
    `INSERT INTO "Purchase"(id,"userId",customer,phone,address,items,"totalPaise",status,"deliveredAt","paidAt") VALUES($1,$1,'Test','0000000000','Test address',$2,4500,'DELIVERED',NOW()-interval '4 days',NOW()-interval '5 days')`,
    [
      uid,
      JSON.stringify([
        { productId: ids[0], quantity: 1, pricePaise: 4500, name: "Tea" },
      ]),
    ],
  );
  const worker = base + "/api/internal/order-mail";
  const run = async () => {
    const r = await fetch(worker, {
      method: "POST",
      headers: { Authorization: "Bearer " + secret },
    });
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.equal(data.campaignFailed, 0);
    return data.campaignSent;
  };
  const reset = () =>
    db.query(
      `UPDATE "EmailPreference" SET "lastSent"=NULL,"nextCheck"=NOW()-interval '1 minute' WHERE "userId"=$1`,
      [uid],
    );
  assert.equal((await fetch(worker, { method: "POST" })).status, 403);
  assert.equal(
    (await Promise.all([run(), run()])).reduce((a, b) => a + b),
    1,
  );
  assert.equal(await run(), 0);
  for (let i = 0; i < 4; i++) {
    await reset();
    assert.equal(await run(), 1);
  }
  await reset();
  assert.equal(await run(), 0);
  const rows = await messages();
  assert.deepEqual(rows.map((r) => r.topic).sort(), [
    "cart",
    "picks",
    "price",
    "review",
    "stock",
  ]);
  const text = fs.readFileSync(
    ".env.mail/campaign-" + rows[0].id + ".txt",
    "utf8",
  );
  const unsubscribe = text.split("Unsubscribe: ")[1];
  assert.ok(unsubscribe.startsWith(base + "/api/unsubscribe?token="));
  assert.equal((await fetch(unsubscribe)).status, 200);
  assert.equal(
    (await (await page.request.get(preferences)).json()).topics.length,
    5,
  );
  assert.equal((await fetch(unsubscribe, { method: "POST" })).status, 200);
  assert.deepEqual(
    (await (await page.request.get(preferences)).json()).topics,
    [],
  );
  console.log(
    "PASS verified opt-in, five local mail types, overlapping workers, daily cap, deduplication, unsubscribe confirmation and one-click POST",
  );
} finally {
  server?.kill();
  await browser.close();
  for (const row of await messages())
    fs.rmSync(".env.mail/campaign-" + row.id + ".txt", { force: true });
  await db.query('DELETE FROM "Purchase" WHERE id=$1', [uid]);
  await db.query('DELETE FROM "User" WHERE id=$1', [uid]);
  await db.query('DELETE FROM "Product" WHERE category=$1', [uid]);
  await db.end();
}
