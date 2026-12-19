"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function BagAction({ orderId, productId }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function add() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          orderId ? { action: "reorder", orderId } : { productId },
        ),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || "Could not update your bag.");
      router.push("/products#bag");
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="add" disabled={busy} onClick={add}>
        {busy ? "Adding…" : orderId ? "Buy again" : "Add to bag"}
      </button>
      {orderId && (
        <p>Review current prices in your bag before placing a new order.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function ShareList({ products }) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  if (!products.length) return null;
  async function share() {
    const link =
      location.origin +
      "/wishlist?items=" +
      products.map((p) => p.id).join(",");
    setUrl(link);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="shareList">
      <p>
        Anyone with the link can see these products. Later changes stay private.
      </p>
      <button onClick={share} className="add">
        Copy wishlist link
      </button>
      {url && (
        <p role="status">
          {copied ? "Link copied." : "Select the link to copy it."}{" "}
          <input
            aria-label="Wishlist link"
            readOnly
            onFocus={(e) => e.target.select()}
            value={url}
          />
        </p>
      )}
    </div>
  );
}
