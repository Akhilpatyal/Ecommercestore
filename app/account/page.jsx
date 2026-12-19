"use client";
import { useState, useEffect } from "react";
import { BagAction, ShareList } from "./Shopping";
import EmailPreferences from "./EmailPreferences";
import { Circle } from "../Circle";
import SignIn from "./SignIn";
import Google from "./Google";
import { OrderTools } from "../Commerce";
import { Preferences } from "../Discovery";
import Link from "next/link";

async function load() {
  const res = await fetch("/api/account?details=1", { cache: "no-store" });
  if (!res.ok) throw Error();
  return res.json();
}
export default function Account() {
  const [data, setData] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    load()
      .then((result) => {
        setData(result);
        const status = new URLSearchParams(location.search).get("google");
        if (status) {
          const messages = new Map([
            ["failed", "Google sign-in expired or failed. Try again."],
            ["cancelled", "Google sign-in cancelled."],
            [
              "conflict",
              "Use your verified Mora account and connect Google with the same email. Staff must use staff sign-in.",
            ],
            ["linked", "Google connected."],
            ["success", "Welcome to Mora"],
          ]);
          setMessage(messages.get(status) || "");
          window.history.replaceState(
            window.history.state,
            "",
            "/account" + location.hash,
          );
        }
      })
      .catch(() => setMessage("Could not load account. Reload to retry."));
  }, []);
  async function submit(action, fields = {}) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, action }),
      });
      const result = await res.json();
      if (!res.ok) {
        setMessage(result.error);
        return result;
      }
      if (action === "resend")
        return setMessage(
          "Check your inbox for a verification link. Requests are limited to three per 15 minutes.",
        );
      if (action === "logout") {
        try {
          sessionStorage.removeItem("mora-concierge-v1");
        } catch {}
        location.replace("/");
        return;
      }
      setData(await load());
      setMessage(
        ["login", "register"].includes(action)
          ? "Welcome to Mora"
          : "Changes saved",
      );
    } catch {
      setMessage("Could not update account. Please reload.");
    } finally {
      setBusy(false);
    }
  }
  const form = (action) => (e) => {
    e.preventDefault();
    submit(action, Object.fromEntries(new FormData(e.currentTarget)));
    if (action === "address") e.currentTarget.reset();
  };
  const user = data?.user;
  if (!data)
    return (
      <main className="luxe" style={{ color: "white" }} role="status">
        {message || "Loading…"}
      </main>
    );
  if (!user)
    return (
      <SignIn
        busy={busy}
        googleEnabled={data.googleEnabled}
        submit={submit}
        message={message}
        clear={() => setMessage("")}
      />
    );
  return (
    <>
      <header>
        <Link href="/" className="logo">
          mora<span>✳</span>
        </Link>
        <Link href="/products">Continue shopping →</Link>
      </header>
      <div className="notice" role="status">
        {message}
      </div>
      <main className="workspace">
        <aside>
          <h1>{user.name}</h1>
          <p>{user.email}</p>
          {user.verifiedAt ? (
            <span>Email verified</span>
          ) : (
            <button
              type="button"
              className="add"
              disabled={busy}
              onClick={() => submit("resend")}
            >
              Send verification link
            </button>
          )}
          {data.googleEnabled &&
            user.verifiedAt &&
            (data.googleLinked ? (
              <span>Google connected</span>
            ) : (
              <Google link />
            ))}
          <a href="#orders">Orders</a>
          {user.role === "CUSTOMER" && <a href="#circle">Mora Circle</a>}
          <a href="#saved">Wishlist</a>
          <a href="#alerts">Product alerts</a>
          <a href="#emails">Email preferences</a>
          <a href="#addresses">Addresses</a>
          <a href="#profile">Profile</a>
          {user.verifiedAt && ["ADMIN", "CATALOG"].includes(user.role) && (
            <Link href="/admin">Store operations</Link>
          )}
          <button
            disabled={busy}
            className="add"
            onClick={() => submit("logout")}
          >
            Sign out
          </button>
        </aside>
        <div>
          <section id="orders">
            <h2>My orders</h2>
            {!data.orders.length && (
              <p>Orders placed while signed in will appear here.</p>
            )}
            {data.orders.map((o) => (
              <details key={o.id}>
                <summary>
                  {new Date(o.createdAt).toLocaleDateString("en-IN")} · ₹
                  {o.totalPaise / 100} ·{" "}
                  {o.paidAt
                    ? "Paid"
                    : o.method === "ONLINE"
                      ? "Online"
                      : "Cash on delivery"}{" "}
                  · {o.status.replaceAll("_", " ")}
                </summary>
                <p>{o.id}</p>
                <a className="textLink" href={"/api/orders/receipt?id=" + o.id}>
                  Download order PDF ↓
                </a>
                {o.trackingUrl && (
                  <a href={o.trackingUrl} rel="noreferrer" target="_blank">
                    Track shipment ↗
                  </a>
                )}
                <ol>
                  {o.history.map((step) => (
                    <li key={step.status}>
                      {step.status.replaceAll("_", " ")} ·{" "}
                      {new Date(step.createdAt).toLocaleString("en-IN")}
                    </li>
                  ))}
                </ol>
                {o.items.map((i) => (
                  <p key={i.productId}>
                    {i.quantity} × {i.name}
                  </p>
                ))}
                <p>{o.address}</p>
                <BagAction orderId={o.id} />
                <OrderTools order={o} />
              </details>
            ))}
          </section>
          {user.role === "CUSTOMER" && (
            <Circle verified={Boolean(user.verifiedAt)} />
          )}
          <Preferences />
          <EmailPreferences verified={Boolean(user.verifiedAt)} />
          <section id="saved">
            <h2>Wishlist</h2>
            <ShareList
              key={data.saved.map((p) => p.id).join(",")}
              products={data.saved}
            />
            {!data.saved.length && (
              <Link href="/products">Explore products to save →</Link>
            )}
            {data.saved.map((p) => (
              <div className="line wishEntry" key={p.id}>
                <Link href={"/products/" + p.id}>
                  {p.name} {p.variantName}
                </Link>
                <BagAction productId={p.id} />
                <button
                  disabled={busy}
                  className="add"
                  onClick={() => submit("save", { productId: p.id })}
                >
                  Remove
                </button>
              </div>
            ))}
          </section>
          <section id="addresses">
            <h2>Delivery addresses</h2>
            {user.addresses.map((a) => (
              <div key={a} className="line">
                <p>{a}</p>
                <button
                  disabled={busy}
                  className="add"
                  onClick={() => submit("removeAddress", { address: a })}
                >
                  Remove
                </button>
              </div>
            ))}
            <form onSubmit={form("address")}>
              <textarea
                aria-label="New delivery address"
                placeholder="Street, city and PIN code"
                name="address"
                required
                minLength={10}
                maxLength={500}
              />
              <button className="add" disabled={busy}>
                Save address
              </button>
            </form>
          </section>
          <section id="profile">
            <h2>Profile</h2>
            <form onSubmit={form("profile")} className="inlineform">
              <input
                name="name"
                aria-label="Full name"
                defaultValue={user.name}
                required
                maxLength={60}
              />
              <button disabled={busy} className="add">
                Update name
              </button>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}
