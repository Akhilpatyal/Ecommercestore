import assert from "node:assert/strict";
import { chromium } from "playwright-core";

// Only read public pages. Never import .env or run the local order fixtures here.
const target = new URL(process.argv[2] || "http://127.0.0.1:3102");
const { origin } = target;
assert(
  target.href === origin + "/" &&
    (target.protocol === "https:" ||
      (target.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(target.hostname))),
  "Provide a public HTTPS origin or local preview origin",
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const read = async (path) => {
    const r = await page.request.get(origin + path, { maxRedirects: 0 });
    assert.equal(r.status(), 200, path + " returned " + r.status());
    return r;
  };
  const { products } = await (await read("/api/products")).json();
  assert(products?.length, "No published products");
  const product = products[0];
  const path = "/products/" + product.id;
  const robots = await (await read("/robots.txt")).text();
  assert(
    robots.includes("Sitemap: " + origin + "/sitemap.xml"),
    "Incorrect robots sitemap origin",
  );
  const sitemap = await (await read("/sitemap.xml")).text();
  assert(
    sitemap.includes("<loc>" + origin + path + "</loc>"),
    "Sample product missing from sitemap",
  );
  console.log("Catalog, robots and sitemap OK");
  const errors = [];
  page.on("pageerror", () => errors.push("Uncaught page error"));
  page.on("response", (r) => {
    if (
      r.status() >= 400 &&
      ["stylesheet", "script", "font", "image"].includes(
        r.request().resourceType(),
      )
    )
      errors.push(r.status() + " " + new URL(r.url()).pathname);
  });
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    for (const route of ["/", "/products", path, "/account"]) {
      const r = await page.goto(origin + route);
      assert.equal(r.status(), 200, route);
      assert.equal(page.url(), origin + route);
      if (route === "/account") {
        await page
          .getByRole("button", { name: "Continue with Google" })
          .waitFor({ timeout: 12000 });
        await page.locator(".luxeForm input[type=password]").waitFor();
      } else {
        await page.locator(".shopbar").waitFor();
        assert.equal(
          await page
            .locator(".shopbar")
            .evaluate((el) => getComputedStyle(el).display),
          "flex",
          "Missing shop styles",
        );
      }
      if (route === "/") {
        const hero = page.locator(".hero picture img");
        await hero.waitFor();
        const src = await hero.evaluate(async (img) => {
          await img.decode();
          return img.currentSrc;
        });
        assert(
          src.includes(width <= 640 ? "pantry-phone" : "pantry-morning"),
          "Wrong hero artwork",
        );
        assert.equal(await page.locator(".phoneNav").isVisible(), width <= 760);
        await page
          .getByRole("button", { name: "Slide 2", exact: true })
          .click();
        assert.equal(
          await page.locator(".hero .pill").getAttribute("href"),
          path,
        );
      }
      if (route === path) {
        await page.getByText(product.name, { exact: true }).first().waitFor();
        assert.equal(
          await page.locator("link[rel=canonical]").getAttribute("href"),
          origin + path,
        );
      }
      await page.evaluate(() => document.fonts.ready.then(() => true));
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        route + " overflows at " + width,
      );
      assert.deepEqual(errors, [], route + " failed to load");
      console.log(width, route, "OK");
    }
  }
} finally {
  await browser.close();
}
