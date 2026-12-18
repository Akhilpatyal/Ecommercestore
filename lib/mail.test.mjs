import assert from "node:assert/strict";
import test from "node:test";
import { mailConfig, sendAccountMail } from "./mail.mjs";

const env = {
  MAIL_MODE: "resend",
  APP_ORIGIN: "https://shop.example.com",
  RESEND_API_KEY: "test-key",
  MAIL_FROM: "Mora <support@example.com>",
};

test("Resend routes verification and recovery through authenticated TLS", async () => {
  for (const kind of ["verify", "reset"]) {
    const config = mailConfig(env);
    const text = env.APP_ORIGIN + "/account/access#" + kind + "=test";
    const email = "customer@example.invalid";
    let message;
    await sendAccountMail(config, { email, subject: kind, text }, (options) => {
      assert.equal(options.host, "smtp.resend.com");
      assert.equal(options.port, 465);
      assert.equal(options.secure, true);
      assert.deepEqual(options.auth, { user: "resend", pass: "test-key" });
      return {
        sendMail: async (data) => {
          message = data;
        },
      };
    });
    assert.deepEqual(message, {
      from: env.MAIL_FROM,
      to: { address: email, name: "" },
      subject: kind,
      text,
    });
  }
});

test("missing credentials and unsafe origins disable delivery", () => {
  for (const change of [
    { RESEND_API_KEY: "" },
    { MAIL_FROM: "" },
    { APP_ORIGIN: "http://shop.example.com" },
    { APP_ORIGIN: "https://example.org/path" },
    { MAIL_MODE: "unknown" },
  ])
    assert.equal(mailConfig({ ...env, ...change }), null);
});

test("local mode cannot send to Resend even with a key present", async () => {
  const config = mailConfig({
    ...env,
    MAIL_MODE: "local",
    APP_ORIGIN: "http://127.0.0.1:3102",
  });
  assert.equal(config.mode, "local");
  await assert.rejects(sendAccountMail(config, {}), /disabled/);
  assert.equal(mailConfig({ ...env, MAIL_MODE: "local" }), null);
});

test("existing SMTP settings stay supported", () => {
  const config = mailConfig({
    ...env,
    MAIL_MODE: undefined,
    RESEND_API_KEY: undefined,
    SMTP_HOST: "smtp.example.com",
    SMTP_USER: "mailer",
    SMTP_PASSWORD: "test",
    SMTP_PORT: "587",
  });
  assert.equal(config.options.host, "smtp.example.com");
  assert.equal(config.options.requireTLS, true);
});

test("RESENDMAIL selects Resend without overriding explicit keys or local mode", () => {
  const alias = {
    ...env,
    MAIL_MODE: undefined,
    RESEND_API_KEY: undefined,
    RESENDMAIL: "test-alias",
  };
  assert.equal(mailConfig(alias).mode, "resend");
  assert.equal(mailConfig(alias).options.auth.pass, "test-alias");
  assert.equal(mailConfig({ ...alias, ...env }).options.auth.pass, "test-key");
  assert.equal(
    mailConfig({
      ...alias,
      MAIL_MODE: "local",
      APP_ORIGIN: "http://localhost:3102",
    }).mode,
    "local",
  );
  assert.equal(mailConfig({ ...alias, MAIL_FROM: undefined }), null);
});
