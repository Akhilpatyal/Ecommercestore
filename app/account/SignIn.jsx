"use client";
import { useState } from "react";
import Link from "next/link";
import Google from "./Google";
import "@fontsource/lato/latin-400.css";
import "@fontsource/lato/latin-700.css";
import "./signin.css";

function SymbolIcon({ kind }) {
  const paths = {
    email: (
      <>
        <rect x="2" y="4" width="20" height="16" rx="2.5" />
        <path d="m3 6 8 6.5q1 .8 2 0L21 6" />
      </>
    ),
    password: (
      <>
        <rect x="4" y="10" width="16" height="12" rx="2" />
        <path d="M7 10V6a5 5 0 0 1 10 0v4M12 15v3" />
        <circle cx="12" cy="15" r=".7" />
      </>
    ),
    eye: (
      <>
        <path d="M1 12Q12 -2 23 12Q12 26 1 12Z" />
        <circle cx="12" cy="12" r="3.3" />
      </>
    ),
    hide: (
      <>
        <path d="M2 2l20 20M9 6Q16 3 23 12l-4 4M5 8l-4 4Q8 21 15 18" />
      </>
    ),
    arrow: <path d="M2 12h19m-7-7 7 7-7 7" />,
    name: (
      <>
        <circle cx="12" cy="7" r="4.5" />
        <path d="M4 22v-2a8 7 0 0 1 16 0v2" />
      </>
    ),
    check: <path d="m4 12 6 6L21 5" />,
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[kind]}
    </svg>
  );
}
export default function SignIn({
  googleEnabled,
  submit,
  busy,
  message,
  clear,
}) {
  const [register, setRegister] = useState(false),
    [reveal, setReveal] = useState(false),
    [remember, setRemember] = useState(true),
    [staff, setStaff] = useState(false);
  const mode = register ? "register" : staff ? "staff" : "login";
  function switchTo(create) {
    setRegister(create);
    setReveal(false);
    setStaff(false);
    clear();
  }
  async function send(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const result = await submit(register ? "register" : "login", {
      ...fields,
      remember,
    });
    if (result?.staffRequired) setStaff(true);
  }
  return (
    <main className="luxe">
      <div className="luxeScene">
        <div className="luxeArt" aria-hidden="true">
          <span className="luxeFrame" />
        </div>
        <Link className="luxeHome" aria-label="Mora home" href="/">
          mora<sup>✳</sup>
        </Link>
        <h1 className="luxeHeading">
          {register ? "Create your Mora account" : "Welcome Back to Mora"}
        </h1>
        <div className="luxeBenefits">
          <Link href="/products">Shop Exclusive Collections</Link>
          <a href="#access">Track Your Orders</a>
          <a href="#access">Manage Your Wishlist</a>
        </div>
        <section
          id="access"
          className="luxeAccess"
          data-mode={mode}
          aria-label="Account access"
        >
          <div className="luxeTabs" role="group" aria-label="Account options">
            <button
              type="button"
              disabled={busy}
              aria-pressed={!register}
              onClick={() => switchTo(false)}
            >
              Sign In
            </button>
            <button
              type="button"
              disabled={busy}
              aria-pressed={register}
              onClick={() => switchTo(true)}
            >
              Create Account
            </button>
          </div>
          {googleEnabled && !staff && (
            <>
              <Google remember={remember} />
              <div className="luxeDivider">
                or {register ? "sign up" : "sign in"} with email
              </div>
            </>
          )}
          <form key={String(register)} onSubmit={send} className="luxeForm">
            {register && (
              <div className="luxeField">
                <SymbolIcon kind="name" />
                <input
                  name="name"
                  placeholder="Full name"
                  aria-label="Full name"
                  autoComplete="name"
                  maxLength={60}
                  required
                />
              </div>
            )}
            <div className="luxeField">
              <SymbolIcon kind="email" />
              <input
                type="email"
                autoComplete="email"
                name="email"
                aria-label="Email address"
                placeholder="Email address"
                required
                maxLength={254}
              />
            </div>
            <div className="luxeField">
              <SymbolIcon kind="password" />
              <input
                type={reveal ? "text" : "password"}
                name="password"
                placeholder={
                  register ? "Password (12–128 characters)" : "Password"
                }
                aria-label="Password"
                autoComplete={register ? "new-password" : "current-password"}
                minLength={12}
                maxLength={128}
                required
              />
              <button
                type="button"
                aria-label={reveal ? "Hide password" : "Show password"}
                onClick={() => setReveal(!reveal)}
              >
                <SymbolIcon kind={reveal ? "hide" : "eye"} />
              </button>
            </div>
            {staff && (
              <div className="luxeField">
                <SymbolIcon kind="password" />
                <input
                  name="staffCode"
                  placeholder="Staff authenticator code"
                  aria-label="Authenticator code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  required
                />
              </div>
            )}
            <div className="luxeOptions">
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>
                  <SymbolIcon kind="check" />
                </span>
                Keep me signed in
              </label>
              {!register && (
                <Link href="/account/access">Forgot password?</Link>
              )}
            </div>
            <button disabled={busy} className="pill luxeSubmit">
              {busy ? "Please wait…" : register ? "Create Account" : "Sign In"}
              <SymbolIcon kind="arrow" />
            </button>
          </form>
        </section>
        {message && (
          <div className="luxeNotice" role="status">
            {message}
            <button onClick={clear} aria-label="Dismiss message">
              ×
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
