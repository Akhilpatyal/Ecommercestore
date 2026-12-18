import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const origins = process.argv.slice(2);
  for (const origin of origins.length ? origins : ["http://localhost:3000"]) {
    for (const width of [1920, 375]) {
      const page = await browser.newPage({ viewport: { width, height: 1080 } });
      const bad = [];
      page.on("response", (r) => {
        if (
          ["stylesheet", "script"].includes(r.request().resourceType()) &&
          r.status() >= 400
        )
          bad.push(r.url());
      });
      await page.goto(origin, { waitUntil: "networkidle" });
      const info = await page.evaluate(() => ({
        css: document.styleSheets.length,
        header: getComputedStyle(document.querySelector(".shopbar")).display,
        font: getComputedStyle(document.body).fontFamily,
        overflow: document.documentElement.scrollWidth > innerWidth,
      }));
      console.log(origin, width, info, bad);
      assert.deepEqual(bad, []);
      assert.ok(info.css > 0);
      assert.equal(info.header, "flex");
      assert.equal(info.overflow, false);
      await page.screenshot({
        path: "verification/home-" + width + ".jpg",
        quality: 80,
      });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
