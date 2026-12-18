import { TOTP } from "otpauth";
import { createHash } from "node:crypto";
const hash = (value) => createHash("sha256").update(value).digest("hex");

export function needsCode(user, env = process.env) {
  const loopback = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(
    env.APP_ORIGIN || "",
  );
  return (
    ["ADMIN", "CATALOG"].includes(user.role) &&
    (!loopback || env.STAFF_TOTP_KEYS !== undefined)
  );
}
function keyFor(user, env) {
  try {
    const keys = JSON.parse(env.STAFF_TOTP_KEYS || "{}");
    const secret = keys[user.id];
    return typeof secret === "string" && /^[A-Z2-7]{32,128}$/.test(secret)
      ? secret
      : null;
  } catch {
    return null;
  }
}
export function proofKey(user, session, env = process.env) {
  const secret = keyFor(user, env);
  return secret
    ? hash(["staff", user.id, user.role, session, secret].join("|"))
    : null;
}
export function verifyStaff(user, code, env = process.env, now = Date.now()) {
  const secret = keyFor(user, env);
  if (!secret || typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const delta = new TOTP({ secret, period: 30, digits: 6 }).validate({
    token: code,
    timestamp: now,
    window: 1,
  });
  return delta === null
    ? null
    : hash("used|" + user.id + "|" + (Math.floor(now / 30000) + delta));
}
