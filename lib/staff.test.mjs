import test from "node:test";
import assert from "node:assert/strict";
import { TOTP, Secret } from "otpauth";
import { needsCode, verifyStaff, proofKey } from "./staff.mjs";
test("staff sign-in requires an enrolled authenticator outside local preview", () => {
  const user = { role: "ADMIN", id: "test" };
  const secret = new Secret({ size: 20 }).base32;
  const env = {
    APP_ORIGIN: "https://example.org",
    STAFF_TOTP_KEYS: JSON.stringify({ test: secret }),
  };
  assert.ok(needsCode(user, env));
  assert.equal(needsCode({ ...user, role: "CUSTOMER" }, env), false);
  assert.equal(verifyStaff(user, "123456", {}), null);
  const now = Date.now();
  const code = new TOTP({ secret }).generate({ timestamp: now });
  const marker = verifyStaff(user, code, env, now);
  assert.ok(marker);
  assert.equal(verifyStaff(user, code, env, now + 30000), marker);
  assert.notEqual(proofKey(user, "first", env), proofKey(user, "second", env));
});
