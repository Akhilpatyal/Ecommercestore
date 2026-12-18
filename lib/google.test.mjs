import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT, generateKeyPair } from "jose";
import {
  challenge,
  beginGoogle,
  googleConfig,
  verifyGoogle,
  resolveGoogle,
} from "./google.mjs";
const config = googleConfig({
  APP_ORIGIN: "http://127.0.0.1:3102",
  GOOGLE_CLIENT_ID: "test",
  GOOGLE_CLIENT_SECRET: "private-value",
});
test("Google is opt-in, with session and purpose bound challenges", () => {
  assert.equal(googleConfig({}), null);
  const { url, verifier } = beginGoogle(config, "first", false);
  const u = new URL(url);
  assert.equal(u.origin, "https://accounts.google.com");
  assert.equal(
    u.searchParams.get("redirect_uri"),
    config.origin + "/api/auth/google/callback",
  );
  assert(!url.includes(config.secret) && !url.includes(verifier));
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.notEqual(
    challenge(verifier, "second", false).state,
    u.searchParams.get("state"),
  );
  assert.notEqual(
    challenge(verifier, "first", true).state,
    u.searchParams.get("state"),
  );
});
test("Google verifies signature, audience, issuer, nonce, expiration and email", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const sign = (extra) =>
    new SignJWT({
      nonce: "correct",
      email: "Customer@example.com",
      email_verified: true,
      sub: "123",
      aud: config.id,
      iss: "https://accounts.google.com",
      exp: Math.floor(Date.now() / 1000) + 120,
      ...extra,
    })
      .setIssuedAt()
      .setProtectedHeader({ alg: "RS256" })
      .sign(privateKey);
  const verify = async (extra, key = publicKey) =>
    verifyGoogle(await sign(extra), config, "correct", key);
  assert.equal((await verify({})).email, "customer@example.com");
  for (const claims of [
    { email_verified: false },
    { nonce: "other" },
    { iss: "other" },
    { aud: "other" },
    { azp: "other" },
    { exp: 1 },
  ])
    await assert.rejects(verify(claims));
  await assert.rejects(verify({}, (await generateKeyPair("RS256")).publicKey));
});
test("Account linking needs explicit verified customer ownership and excludes staff", async () => {
  const profile = { subject: "123", email: "a@example.com", name: "Test" };
  const member = {
    id: "abc",
    verifiedAt: new Date(),
    role: "CUSTOMER",
    email: profile.email,
  };
  let saved = null;
  const tx = {
    googleIdentity: {
      findUnique: async () => saved,
      create: async () => {
        saved = { user: member };
      },
    },
    user: { findUnique: async () => member },
  };
  assert.equal(await resolveGoogle(tx, profile, null), null);
  for (const changes of [
    { verifiedAt: null },
    { role: "ADMIN" },
    { email: "b@example.com" },
  ])
    assert.equal(
      await resolveGoogle(tx, profile, { ...member, ...changes }),
      null,
    );
  assert.equal(await resolveGoogle(tx, profile, member), member.id);
  assert.equal(await resolveGoogle(tx, profile, null), member.id);
  member.role = "CATALOG";
  assert.equal(await resolveGoogle(tx, profile, null), null);
});
