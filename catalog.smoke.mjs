import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import "dotenv/config";

const require = createRequire(import.meta.url);
const {Client} = require("pg");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname,"127.0.0.1");
assert.equal(url.pathname,"/ecommerce");
const base = "http://127.0.0.1:3102";
const db = new Client({connectionString:url.href});
const sku = randomUUID();
let cookie = "";
async function cart(body, status) {
  const res = await fetch(base+"/api/cart", {method:"POST",headers:{"content-type":"application/json",cookie},body:JSON.stringify(body)});
  cookie ||= res.headers.get("set-cookie")?.split(";")[0] || "";
  assert.equal(res.status,status);
  return res.json();
}
await db.connect();
try {
  const {rows:[{id}]} = await db.query(`INSERT INTO "Product" (name,category,brand,sku,currency,stock,"pricePaise","updatedAt") VALUES ('Sample','Test',$1,$1,'INR',1,3333,NOW()) RETURNING id`,[sku]);
  const query = "?q="+sku+"&brand="+sku+"&max=33.33&available=1";
  const search = async () => (await fetch(base+"/api/products"+query)).json();
  assert.equal((await search()).products[0].id,id);
  assert.ok((await (await fetch(base+"/products"+query)).text()).includes('href="/products/'+id+'"'));
  assert.ok((await (await fetch(base+"/products/"+id)).text()).includes("Sample | Mora"));
  const {items} = await cart({productId:id},200);
  await db.query('UPDATE "Product" SET published=false WHERE sku=$1',[sku]);
  assert.equal((await search()).total,0);
  await cart({productId:id},409);
  await cart({checkout:true,customer:sku,phone:"0000000000",address:"Test only address",items},409);
  assert.equal((await db.query('SELECT stock FROM "Product" WHERE sku=$1',[sku])).rows[0].stock,1);
  await cart({productId:id,delta:-1},200);
  console.log("PASS search, HTML, metadata, archive, cart, checkout rollback and removal");
} finally {
  await db.query('DELETE FROM "Purchase" WHERE customer=$1',[sku]);
  if(cookie) await db.query('DELETE FROM "Cart" WHERE id=$1',[cookie.split("=")[1]]);
  await db.query('DELETE FROM "Product" WHERE sku=$1',[sku]);
  await db.end();
}