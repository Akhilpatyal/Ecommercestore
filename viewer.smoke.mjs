import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = process.env.VIEWER_ORIGIN || "http://127.0.0.1:3103";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const width of [1280, 375]) {
    const page = await browser.newPage({
      viewport: { width, height: 860 },
      hasTouch: width === 375,
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto(origin + "/products/1", { waitUntil: "networkidle" });
    assert.equal(await page.locator("canvas").count(), 0);
    await page.getByLabel("Zoom product").click();
    await page.getByLabel("Close preview").click();
    await page.locator(".viewSwitch button").last().click();
    await page.getByLabel("Reset view").waitFor();
    const canvas = page.locator(".modelCanvas canvas");
    const frame = () => canvas.screenshot();
    const initial = await frame();
    await page
      .locator(".photos")
      .screenshot({ path: "verification/pack-" + width + ".png" });
    const box = await canvas.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    if (width === 375) {
      const session = await page.context().newCDPSession(page);
      for (const [type, touchPoints] of [
        ["touchStart", [{ x, y }]],
        ["touchMove", [{ x: x + 100, y }]],
        ["touchEnd", []],
      ])
        await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + box.height * 0.55, y, { steps: 6 });
      await page.mouse.up();
    }
    assert.ok(!(await frame()).equals(initial));
    await page
      .locator(".photos")
      .screenshot({ path: "verification/pack-turn-" + width + ".png" });
    await page.getByLabel("Reset view").click();
    const reset = await frame();
    await page.getByLabel("Zoom in", { exact: true }).click();
    assert.ok(!(await frame()).equals(reset));
    await page.locator(".modelCanvas").press("Home");
    await page.locator(".modelCanvas").press("ArrowRight");
    assert.ok(!(await frame()).equals(reset));
    await page.locator(".viewSwitch button").first().click();
    await page.getByLabel("Zoom product").waitFor();
    assert.equal(await page.locator("canvas").count(), 0);
    console.log(
      "PASS",
      width,
      "photo zoom, drag, reset, zoom, keyboard and photo return",
    );
    await page.close();
  }
  const page = await browser.newPage();
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(origin + "/products/2", { waitUntil: "networkidle" });
  await page.locator(".viewSwitch button").last().click();
  await page.getByText("Show photos", { exact: true }).click({ timeout: 6000 });
  await page.getByLabel("Zoom product").waitFor();
  console.log("PASS unavailable WebGL fallback");
} finally {
  await browser.close();
}
