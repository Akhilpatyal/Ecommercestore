import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export function googleConfig(env = process.env) {
  const {
    APP_ORIGIN: origin,
    GOOGLE_CLIENT_ID: id,
    GOOGLE_CLIENT_SECRET: secret,
  } = env;
  if (
    !id?.trim() ||
    !secret?.trim() ||
    !origin ||
    !URL.canParse(origin) ||
    new URL(origin).origin !== origin ||
    !(
      origin.startsWith("https://") ||
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
    )
  )
    return null;
  return { origin, id, secret, redirect: origin + "/api/auth/google/callback" };
}
const hash = (s) => createHash("sha256").update(s).digest("base64url");
export function challenge(verifier, session, link) {
  return {
    state: hash([verifier, session, link].join(".")),
    nonce: hash("nonce:" + verifier),
    code_challenge: hash(verifier),
  };
}
export function beginGoogle(config, session, link) {
  const verifier = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    client_id: config.id,
    redirect_uri: config.redirect,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
    code_challenge_method: "S256",
    ...challenge(verifier, session, link),
  });
  return {
    url: "https://accounts.google.com/o/oauth2/v2/auth?" + params,
    verifier,
  };
}
export async function verifyGoogle(idToken, config, nonce, keySet = keys) {
  const { payload: p } = await jwtVerify(idToken, keySet, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: config.id,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "iat", "sub", "nonce"],
    maxTokenAge: "10m",
    clockTolerance: 5,
  });
  if (
    p.nonce !== nonce ||
    p.email_verified !== true ||
    typeof p.sub !== "string" ||
    !p.sub ||
    p.sub.length > 255 ||
    typeof p.email !== "string" ||
    p.email.length > 254 ||
    !/^\S+@[^@\s]+\.[^@\s]+$/.test(p.email) ||
    (p.azp !== undefined && p.azp !== config.id)
  )
    throw Error("Invalid identity");
  return {
    subject: p.sub,
    email: p.email.toLowerCase(),
    name:
      (typeof p.name === "string" && p.name.trim().slice(0, 60)) || "Customer",
  };
}
export async function exchange(config, code, verifier, nonce) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: config.id,
      client_secret: config.secret,
      redirect_uri: config.redirect,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  if (!res.ok) throw Error("Google token exchange failed");
  return verifyGoogle((await res.json()).id_token, config, nonce);
}
export async function resolveGoogle(tx, profile, member) {
  const { subject, email, name } = profile;
  const existing = await tx.googleIdentity.findUnique({
    where: { subject },
    include: { user: true },
  });
  if (existing) {
    const user = existing.user;
    if (
      user.role !== "CUSTOMER" ||
      user.email !== email ||
      !user.verifiedAt ||
      (member && member.id !== user.id)
    )
      return null;
    return user.id;
  }
  if (member) {
    if (
      member.role !== "CUSTOMER" ||
      !member.verifiedAt ||
      member.email !== email
    )
      return null;
    await tx.googleIdentity.create({ data: { subject, userId: member.id } });
    return member.id;
  }
  if (await tx.user.findUnique({ where: { email } })) return null;
  const user = await tx.user.create({
    data: {
      email,
      name,
      role: "CUSTOMER",
      verifiedAt: new Date(),
      passwordHash: "disabled",
      googleIdentity: { create: { subject } },
    },
  });
  return user.id;
}
