import test from "node:test";
import assert from "node:assert/strict";
import {catalogQuery} from "./catalog.mjs";
const parse = text => catalogQuery(new URLSearchParams(text)).query;

test("published only, bounded, stable pagination",()=>{
  assert.deepEqual(parse("page=2&sort=desc"),{where:{published:true},skip:12,take:12,orderBy:[{pricePaise:"desc"},{id:"asc"}]});
});
test("literal category, SKU and name search",()=>{
  const {where}=parse("q=A_B%25");
  assert.deepEqual(where.OR.map(field=>Object.keys(field)[0]),["name","category","sku"]);
  assert.equal(where.OR[0].name.contains,"A\\_B\\%");
});
test("combine filters and convert INR to paise",()=>{
  assert.deepEqual(parse("min=0&max=33.33&available=1&rating=4&brand=M&category=Tea").where,
    {published:true,pricePaise:{gte:0,lte:3333},inStock:true,stock:{gt:0},currency:"INR",rating:{gte:4},brand:"M",category:"Tea"});
});
test("malformed parameters cannot override defaults",()=>{
  assert.deepEqual(parse("page=-1&min=-20&max=Infinity&rating=9&sort=stock&published=false"),parse(""));
});