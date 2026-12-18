"use client";
import { useState } from "react";
export default function Google({ link = false, remember = true }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function open() {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch(
        "/api/auth/google" +
          (link ? "?link=1" : remember ? "" : "?temporary=1"),
        { method: "POST" },
      );
      if (!res.ok) throw Error();
      const { url } = await res.json();
      if (new URL(url).origin !== "https://accounts.google.com") throw Error();
      location.assign(url);
    } catch {
      setBusy(false);
      setError(true);
    }
  }
  return (
    <div className="googleAction">
      <button
        type="button"
        className={link ? "add" : undefined}
        onClick={open}
        disabled={busy}
      >
        <svg aria-hidden="true" viewBox="0 0 48 48">
          <path
            fill="#4285F4"
            d="M45.12 24.5c0-1.57-.14-3.09-.4-4.54H24v8.6h11.84a10.15 10.15 0 0 1-4.4 6.64v5.57h7.18c4.2-3.87 6.5-9.57 6.5-16.27Z"
          />
          <path
            fill="#34A853"
            d="M24 46c5.94 0 10.92-1.97 14.56-5.3l-7.18-5.57c-2 1.34-4.52 2.13-7.38 2.13-5.73 0-10.59-3.87-12.32-9.08H4.26v5.75A22 22 0 0 0 24 46Z"
          />
          <path
            fill="#FBBC05"
            d="M11.68 28.18a13.2 13.2 0 0 1 0-8.36v-5.75H4.26A22 22 0 0 0 2 24c0 3.58.86 6.97 2.26 9.93Z"
          />
          <path
            fill="#EA4335"
            d="M24 10.74c3.23 0 6.12 1.11 8.4 3.28l6.31-6.31A21.24 21.24 0 0 0 24 2 22 22 0 0 0 4.26 14.07l7.42 5.75A13 13 0 0 1 24 10.74Z"
          />
        </svg>
        {busy
          ? "Opening Google…"
          : link
            ? "Connect Google"
            : "Continue with Google"}
      </button>
      {error && (
        <p role="alert">Could not open Google. Refresh and try again.</p>
      )}
    </div>
  );
}
