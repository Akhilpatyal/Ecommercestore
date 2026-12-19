"use client";
import { useState, useEffect } from "react";
async function send(data) {
  const r = await fetch("/api/circle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result?.error || "Please refresh and try again.");
}
async function overview() {
  const res = await fetch("/api/circle", { cache: "no-store" });
  if (!res.ok) throw Error("Circle is unavailable. Refresh to retry.");
  return res.json();
}
export function Circle({ verified }) {
  const [data, setData] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (verified)
      overview()
        .then(setData)
        .catch((e) => setMessage(e.message));
  }, [verified]);
  async function join(e) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await send({ action: "join", code: e.target.elements.code.value });
      setData(await overview());
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="circle">
      <h2>Mora Circle</h2>
      {!verified ? (
        <p>Verify your email to join Mora Circle.</p>
      ) : (
        data && (
          <>
            {data.code ? (
              <>
                <div className="circleCard">
                  <div>
                    <span>✳　MORA CIRCLE</span>
                    <h3>{data.tier}</h3>
                  </div>
                  <div>
                    <strong>{data.points.toLocaleString("en-IN")}</strong>{" "}
                    points
                  </div>
                  <p>
                    {data.next
                      ? "₹" +
                        (data.remaining / 100).toLocaleString("en-IN") +
                        " in eligible purchases to reach " +
                        data.next
                      : "You’ve reached our highest tier."}
                  </p>
                </div>
                <p>
                  Your invitation code　<strong>{data.code}</strong>
                </p>
                <button
                  className="add"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(data.code);
                      setMessage("Code copied.");
                    } catch {
                      setMessage("Select your invitation code to copy it.");
                    }
                  }}
                >
                  Copy code
                </button>
              </>
            ) : null}
            <p>
              Earn 1 point for every ₹50 paid on each delivered order after
              joining. Each point is worth ₹1 toward up to 20% of a future
              order. Choose points or a coupon.
            </p>
            {!data.redemption && (
              <p>
                <strong>Redemption is currently paused.</strong> You can still
                earn points.
              </p>
            )}
            <p>
              Join with an invitation before your first order. Both members earn
              25 points when your first qualifying order of ₹500 or more is
              delivered and paid.
            </p>
            <small>
              Refunds reduce eligible spending and can reverse points and
              referral bonuses. A negative balance is offset by future earnings.
            </small>
            {!data.code ? (
              <form onSubmit={join} className="commerce">
                <input
                  aria-label="Invitation code"
                  name="code"
                  placeholder="Invitation code (optional)"
                  maxLength={12}
                />
                <button disabled={busy} className="pill">
                  Join Mora Circle
                </button>
              </form>
            ) : (
              <details open>
                <summary>Points history · latest 50</summary>
                {!data.history.length && <p>Your rewards will appear here.</p>}
                {data.history.map((row, i) => (
                  <div className="circleLine" key={i}>
                    <span>
                      {row.kind}
                      <small>
                        {new Date(row.createdAt).toLocaleDateString("en-IN")}{" "}
                        {row.note}
                      </small>
                    </span>
                    <strong>
                      {row.points > 0 ? "+" : ""}
                      {row.points} pts
                    </strong>
                  </div>
                ))}
              </details>
            )}
          </>
        )
      )}
      <p role="status">{message}</p>
    </section>
  );
}
export function CircleAdmin({ active, count, entries }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function update(data) {
    setBusy(true);
    setError("");
    try {
      await send(data);
      window.location.reload();
    } catch (e) {
      setBusy(false);
      setError(e.message);
    }
  }
  return (
    <section className="circleAdmin">
      <h2>Mora Circle · {count} members</h2>
      <p>
        1 point = ₹1. Redemption is limited to 20% per order and cannot be
        combined with coupons.
      </p>
      <button
        className="add"
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              active
                ? "Pause point redemption?"
                : "Enable discounts using Circle points for all members?",
            )
          )
            update({ action: "toggle", active: !active });
        }}
      >
        {active ? "Pause redemption" : "Enable redemption"}
      </button>
      <h3>Adjust points</h3>
      <form
        className="commerce"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const values = Object.fromEntries(new FormData(form));
          if (
            !confirm(
              "Adjust " + values.code + " by " + values.points + " points?",
            )
          )
            return;
          form.dataset.requestId ||= crypto.randomUUID();
          update({
            ...values,
            points: Number(values.points),
            action: "adjust",
            requestId: form.dataset.requestId,
          });
        }}
      >
        <input
          name="code"
          aria-label="Member code"
          placeholder="Member code"
          required
          maxLength={12}
        />
        <input
          name="points"
          aria-label="Point adjustment"
          type="number"
          min="-1000"
          max="1000"
          placeholder="Points (+ or −)"
          required
        />
        <input
          name="note"
          aria-label="Adjustment reason"
          placeholder="Reason visible to member"
          minLength={3}
          maxLength={160}
          required
        />
        <button disabled={busy} className="pill">
          Record adjustment
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Latest point adjustments</summary>
        {entries.map((row) => (
          <p key={row.id}>
            {row.member.code} · {row.points} pts · {row.note} ·{" "}
            {new Date(row.createdAt).toISOString().slice(0, 10)}
          </p>
        ))}
      </details>
    </section>
  );
}
