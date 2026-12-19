"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function Action({
  action,
  id,
  label,
  fields = {},
  children,
  confirm = false,
}) {
  const [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  async function post(e) {
    e.preventDefault();
    if (confirm && !window.confirm(label + "?")) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/commerce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(new FormData(e.currentTarget)),
          ...fields,
          action,
          id,
        }),
      });
      const result = await res.json();
      if (!res.ok) return setMsg(result.error);
      if (result.url) {
        location.assign(result.url);
        return;
      }
      setMsg(result.status || "Saved");
      if (location.pathname === "/account") location.reload();
      else router.refresh();
    } catch {
      setMsg("Refresh to check status.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="commerce" onSubmit={post}>
      {children}
      <button className="add" disabled={busy}>
        {busy ? "Working…" : label}
      </button>
      {msg && <span role="status">{msg}</span>}
    </form>
  );
}
const returns = {
  CANCEL_REQUESTED: [
    ["CANCELLED", "Approve cancellation"],
    ["restore", "Decline cancellation"],
  ],
  RETURN_REQUESTED: [
    ["RETURN_APPROVED", "Approve return"],
    ["RETURN_REJECTED", "Decline return"],
  ],
  RETURN_APPROVED: [["RETURN_RECEIVED", "Record receipt"]],
  RETURN_RECEIVED: [
    ["RESTOCKED", "Inspected · restock all"],
    ["INSPECTED", "Inspected · keep out of stock"],
  ],
};
export function OrderTools({ order: o, admin = false }) {
  const canCancel = ["PLACED", "CONFIRMED", "PROCESSING", "PACKED"].includes(
    o.status,
  );
  const pending = o.status === "AWAITING_PAYMENT";
  const immediate = pending || (o.status === "PLACED" && !o.paidAt);
  const left = (o.totalPaise - o.refunded) / 100;
  return (
    <div className="orderTools">
      {o.discount > 0 && (
        <p>
          {o.coupon || "Mora Circle"} · saved ₹{o.discount / 100}
        </p>
      )}
      {!!o.refunded && <p>Refunded ₹{o.refunded / 100}</p>}
      {!!o.refundPending && <p>Refund pending · ₹{o.refundPending / 100}</p>}
      {o.reason && <p>{o.reason}</p>}
      {o.awb && <Action action="track" id={o.id} label={"Track " + o.awb} />}
      {pending && !admin && (
        <Action action="pay" id={o.id} label="Pay with Razorpay" />
      )}
      {(pending || !!o.refundPending) && o.method === "ONLINE" && (
        <Action action="sync" id={o.id} label="Refresh payment status" />
      )}
      {immediate && (
        <Action action="cancel" id={o.id} label="Cancel order" confirm />
      )}
      {!immediate && (canCancel || o.status === "DELIVERED") && (
        <Action
          action={canCancel ? "cancelRequest" : "request"}
          id={o.id}
          label={canCancel ? "Request cancellation" : "Request return"}
        >
          <input
            name="reason"
            aria-label="Request reason"
            placeholder="Reason for request"
            minLength={3}
            maxLength={500}
            required
          />
        </Action>
      )}
      {admin &&
        returns[o.status]?.map(([action, label]) => (
          <Action
            key={action}
            action={action}
            id={o.id}
            label={label}
            confirm
          />
        ))}
      {admin && o.paidAt && left > 0 && !o.refundPending && (
        <Action
          action="refund"
          id={o.id}
          label={o.method === "COD" ? "Record offline refund" : "Issue refund"}
          confirm
        >
          <input
            name="amount"
            type="number"
            aria-label="Refund rupees"
            min=".01"
            step=".01"
            max={left}
            defaultValue={left}
            required
          />
          <input
            name="reason"
            placeholder="Refund reason"
            aria-label="Refund reason"
            required
            minLength={3}
          />
          {o.method === "COD" && (
            <label>
              <input name="confirmed" type="checkbox" required /> Funds already
              returned to customer
            </label>
          )}
        </Action>
      )}
      {!admin &&
        o.deliveredAt &&
        o.items.map((item) => (
          <Action
            key={item.productId}
            action="review"
            id={o.id}
            fields={{ productId: item.productId }}
            label="Submit for moderation"
          >
            <label>
              Review {item.name}{" "}
              <select name="stars" defaultValue="5">
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} ★
                  </option>
                ))}
              </select>
            </label>
            <textarea
              name="reason"
              aria-label="Review"
              placeholder="Share your experience"
              required
              minLength={3}
              maxLength={1500}
            />
          </Action>
        ))}
    </div>
  );
}
export function Estimate({ pin }) {
  const [msg, setMsg] = useState("");
  return (
    <form
      className="commerce"
      onSubmit={async (e) => {
        e.preventDefault();
        setMsg("Checking…");
        try {
          const r = await fetch(
            "/api/shipping?pin=" + new FormData(e.currentTarget).get("pin"),
          );
          const data = await r.json();
          setMsg(
            data.error ||
              data.options
                .map(
                  (c) =>
                    c.carrier +
                    " · " +
                    (c.estimate || "Date pending") +
                    " · estimated ₹" +
                    c.rate,
                )
                .join(" / ") ||
              "No COD courier found.",
          );
        } catch {
          setMsg("Try again later.");
        }
      }}
    >
      <input
        name="pin"
        aria-label="Delivery PIN"
        pattern="[1-9][0-9]{5}"
        inputMode="numeric"
        defaultValue={pin}
        placeholder="Delivery PIN"
        required
      />
      <button className="add">Check delivery</button>
      <small role="status">{msg}</small>
    </form>
  );
}
