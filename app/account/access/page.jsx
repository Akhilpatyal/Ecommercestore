"use client";
import { useSyncExternalStore, useState, useEffect } from "react";
import Link from "next/link";
function subscribe(cb) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
export default function Access() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState("");
  useEffect(() => {
    function clearPreviousRequest() {
      setDone("");
      setError("");
    }
    window.addEventListener("hashchange", clearPreviousRequest);
    return () => window.removeEventListener("hashchange", clearPreviousRequest);
  }, []);
  const hash = useSyncExternalStore(
    subscribe,
    () => location.hash,
    () => null,
  );
  if (hash === null) return <main role="status">Loading…</main>;
  const params = new URLSearchParams(hash.slice(1));
  const action = params.has("verify")
    ? "verify"
    : params.has("reset")
      ? "reset"
      : "forgot";
  const link = { action, token: params.get(action) };
  const title = {
    forgot: "Reset your password",
    reset: "Choose a new password",
    verify: "Verify your email",
  }[action];
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, ...link }),
      });
      const result = await res.json();
      if (!res.ok) return setError(result.error);
      history.replaceState(null, "", "/account/access");
      setDone(
        {
          forgot:
            "If an account matches, a reset link will arrive shortly. It expires after 15 minutes.",
          reset: "Password updated. Sign in again on each device.",
          verify: "Email verified.",
        }[action],
      );
    } catch {
      setError("Could not complete this request. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="signin">
      <Link className="logo" href="/">
        mora
      </Link>
      <h1>{title}</h1>
      {done ? (
        <p role="status">{done}</p>
      ) : (
        <form onSubmit={submit}>
          {action === "forgot" && (
            <label>
              Account email
              <input name="email" type="email" autoComplete="email" required />
            </label>
          )}
          {action === "reset" && (
            <label>
              New password · 12–128 characters
              <input
                type="password"
                name="password"
                minLength={12}
                maxLength={128}
                required
                autoComplete="new-password"
              />
            </label>
          )}
          {action === "verify" && (
            <p>
              Use the browser where you signed in to Mora to confirm this
              address.
            </p>
          )}
          <button className="pill" disabled={busy}>
            {action === "forgot"
              ? "Send reset link"
              : action === "reset"
                ? "Update password"
                : "Confirm email"}
          </button>
          {error && <p role="alert">{error}</p>}
        </form>
      )}
      <p>
        <Link href="/account">Back to account →</Link>
      </p>
    </main>
  );
}
