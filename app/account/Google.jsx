"use client";
import { useState } from "react";
export default function Google({ link = false }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  async function open() {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/auth/google" + (link ? "?link=1" : ""), {
        method: "POST",
      });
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
    <div style={{ margin: "14px 0" }}>
      <button
        type="button"
        onClick={open}
        disabled={busy}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          width: "100%",
          minHeight: 44,
          border: "1px solid #747775",
          borderRadius: 22,
          background: "white",
          color: "#1f1f1f",
          padding: "10px 14px",
          fontSize: 14,
          fontWeight: 500,
        }}
      >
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
