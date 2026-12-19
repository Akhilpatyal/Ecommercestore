import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:3102";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(10000);
  const products = (await (await p.request.get(base + "/api/products")).json())
    .products;
  const coffee = products.find((x) => x.name.toLowerCase() === "coffee");
  assert.ok(coffee && coffee.inStock);
  const api = async (message, focus, recent) => {
    const res = await p.request.post(base + "/api/concierge", {
      headers: { origin: base },
      data: { message, focus, recent },
    });
    assert.equal(res.status(), 200);
    return res.json();
  };
  const result = await api("Best coffee under ₹500");
  assert.ok(result.products.some((x) => x.id === coffee.id));
  const cheaper = await api("Cheaper alternatives", coffee.id);
  assert.ok(cheaper.products.length);
  assert.ok(
    cheaper.products.every(
      (x) => x.pricePaise < coffee.pricePaise && x.id !== coffee.id,
    ),
  );
  const personal = await api("Picks for me", null, [coffee.id]);
  assert.ok(
    personal.products.length &&
      personal.products.every((x) => x.id !== coffee.id),
  );
  assert.equal((await api("under ₹1")).products.length, 0);
  assert.equal((await api("Reviews", coffee.id)).focus, coffee.id);
  await p.goto(base + "/", { waitUntil: "networkidle" });
  const open = () => p.locator(".askMora").click();
  await open();
  const field = p.getByLabel("Ask Mora", { exact: true });
  await field.fill("Best coffee under ₹500");
  await field.press("Enter");
  await p.locator(".chatProduct").first().waitFor();
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector(".concierge").scrollWidth <=
        document.querySelector(".concierge").clientWidth,
    ),
  );
  if (base.startsWith("http:"))
    await p.screenshot({ path: "verification/concierge-phone.jpg" });
  await p.getByText("Cheaper alternatives", { exact: true }).click();
  await p.locator(".chatTurn").nth(1).waitFor();
  await p.keyboard.press("Escape");
  await p.reload({ waitUntil: "networkidle" });
  await open();
  assert.equal(await p.locator(".chatTurn").count(), 2);
  await p.getByRole("button", { name: "Clear", exact: true }).click();
  assert.equal(await p.locator(".chatTurn").count(), 0);
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 1366, height: 860 });
  await p.goto(
    base + "/products?q=" + encodeURIComponent("coffee under ₹500"),
    { waitUntil: "networkidle" },
  );
  assert.equal(await p.locator(".grid article").count(), 1);
  await open();
  await p.getByText("Under ₹500", { exact: true }).click();
  await p.locator(".chatProduct").first().waitFor();
  if (base.startsWith("http:"))
    await p.screenshot({ path: "verification/concierge-wide.jpg" });
  console.log(
    "PASS live catalog limits, alternative, personalization, review response, mobile conversation, tab history, clear and desktop natural search",
  );
} finally {
  await b.close();
}
