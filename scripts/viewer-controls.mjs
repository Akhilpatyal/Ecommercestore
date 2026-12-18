import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const width of [1280, 375]) {
    const p = await browser.newPage({ viewport: { width, height: 860 } });
    p.setDefaultTimeout(10000);
    await p.goto("http://127.0.0.1:3102/products/1", {
      waitUntil: "networkidle",
    });
    await p.locator(".viewSwitch button").last().click();
    const control = (name) => p.getByRole("button", { name, exact: true });
    await control("Full screen").click();
    const box = await p.locator(".viewer.expanded").boundingBox();
    assert.equal(box.width, width);
    assert.equal(box.height, 860);
    const canvas = p.locator(".modelCanvas canvas");
    await control("Spin").click();
    const a = await canvas.screenshot();
    await p.waitForTimeout(400);
    const b = await canvas.screenshot();
    assert(!a.equals(b));
    await control("Pause").click();
    await p.screenshot({ path: "verification/expanded-" + width + ".png" });
    await p.keyboard.press("Escape");
    await control("Full screen").waitFor();
    console.log("Passed rotation, expand and escape", width);
    await p.close();
  }
} finally {
  await browser.close();
}
