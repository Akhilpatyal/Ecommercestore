import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = new URL(process.argv[2] || "https://mora.theakhilpatyal.in")
  .origin;
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 876, height: 732 } });
  const response = await page.request.get(origin + "/api/account?details=1");
  assert.equal(response.status(), 200);
  const account = await response.json();
  assert(
    Object.hasOwn(account, "googleEnabled"),
    "Account API predates Google support. Check deployment branch and rebuild.",
  );
  assert.equal(
    account.googleEnabled,
    true,
    "Check OAuth settings and APP_ORIGIN in the deployed environment.",
  );
  await page.goto(origin + "/account");
  const button = page.getByRole("button", { name: "Continue with Google" });
  await button.waitFor({ timeout: 12000 });
  assert(await button.isVisible());
  console.log("Google button visible", origin);
  const start = await page.request.post(origin + "/api/auth/google", {
    headers: { origin },
  });
  assert.equal(start.status(), 200);
  const { url } = await start.json();
  const target = new URL(url);
  assert.equal(target.origin, "https://accounts.google.com");
  assert.equal(
    target.searchParams.get("redirect_uri"),
    origin + "/api/auth/google/callback",
  );
  console.log("Correct Google authorization destination and callback");
} finally {
  await browser.close();
}
