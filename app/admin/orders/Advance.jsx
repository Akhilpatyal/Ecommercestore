"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { nextStage } from "../../../lib/stages.mjs";
export default function Advance({ id, status, paid, amount }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  const next = nextStage(status) || "COD_COLLECTED";
  if (paid && status === "DELIVERED") return null;
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const trackingUrl = new FormData(e.currentTarget).get("trackingUrl");
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status: next,
          trackingUrl,
          awb: new FormData(e.currentTarget).get("awb"),
        }),
      });
      if (!res.ok) setError((await res.json()).error);
      else router.refresh();
    } catch {
      setError("Refresh to check the latest order status.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      {next === "SHIPPED" && (
        <input
          type="url"
          name="trackingUrl"
          aria-label="Tracking URL"
          placeholder="HTTPS tracking URL (optional)"
        />
      )}
      {next === "COD_COLLECTED" && (
        <label>
          <input type="checkbox" required /> I confirmed collection of ₹
          {amount / 100} in full
        </label>
      )}
      {next === "SHIPPED" && (
        <input
          name="awb"
          aria-label="Shiprocket AWB"
          placeholder="Shiprocket AWB (optional)"
        />
      )}
      <button className="add" disabled={busy}>
        Record {next.replaceAll("_", " ").toLowerCase()}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
