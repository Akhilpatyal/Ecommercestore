"use client";
import { useState, useEffect } from "react";
import { topics } from "../../lib/topics.mjs";

export default function EmailPreferences({ verified }) {
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/email-preferences", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw Error();
        const data = await res.json();
        if (active) setSelected(data.topics);
      })
      .catch(() => {
        if (active)
          setStatus("Could not load preferences. Refresh to try again.");
      });
    return () => {
      active = false;
    };
  }, []);
  async function save(next) {
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/email-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topics: next }),
      });
      if (!res.ok) throw Error();
      setSelected((await res.json()).topics);
      setStatus(
        next.length
          ? "Email preferences saved."
          : "Optional emails turned off.",
      );
    } catch {
      setStatus("Changes could not be saved. Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="emails">
      <h2>Email preferences</h2>
      <p>
        Choose what you’d like to hear about. We’ll send at most one optional
        email a day. Receipts and account emails are separate.
      </p>
      {!verified && <p>Verify your email to subscribe.</p>}
      {selected && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(selected);
          }}
        >
          {Object.entries(topics).map(([id, label]) => (
            <label key={id}>
              <input
                type="checkbox"
                disabled={busy || !verified}
                checked={selected.includes(id)}
                onChange={(e) => {
                  setStatus("");
                  setSelected(
                    e.target.checked
                      ? [...selected, id]
                      : selected.filter((t) => t !== id),
                  );
                }}
              />{" "}
              {label}
            </label>
          ))}
          <div>
            <button className="pill" disabled={!verified || busy}>
              Save email preferences
            </button>
            <button
              type="button"
              className="add"
              disabled={busy}
              onClick={() => save([])}
            >
              Unsubscribe from all
            </button>
          </div>
        </form>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
