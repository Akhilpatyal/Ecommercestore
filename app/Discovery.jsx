"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";

async function read(url, body) {
  const r = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await r.json();
  if (!r.ok) throw Error(data?.error || "Refresh and try again.");
  return data;
}
function stored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]")
      .filter(Number.isInteger)
      .slice(0, 8);
  } catch {
    return [];
  }
}
function write(key, ids) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {}
}
function fetchItems(ids) {
  return read("/api/discover?ids=" + ids.join(","));
}
const label = (p) => [p.name, p.variantName].filter(Boolean).join(" · ");
const price = (p) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: p.currency,
  }).format(p.pricePaise / 100);

export function useCompare() {
  const [ids, setIds] = useState([]);
  useEffect(() => {
    const update = () => setIds(stored("compare").slice(0, 4));
    const timer = setTimeout(update, 0);
    window.addEventListener("storage", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", update);
    };
  }, []);
  function update(next) {
    setIds(next);
    write("compare", next);
  }
  return {
    ids,
    clear: () => update([]),
    toggle: (id) =>
      update(
        ids.includes(id)
          ? ids.filter((i) => i !== id)
          : [...ids, id].slice(0, 4),
      ),
  };
}
export function CompareBar({ compare }) {
  const modal = useRef(null);
  const { ids, clear, toggle } = compare;
  const [rows, setRows] = useState(null),
    [error, setError] = useState("");
  async function open() {
    modal.current.showModal();
    setRows(null);
    setError("");
    try {
      setRows(await fetchItems(ids));
    } catch {
      setError("Could not load comparison. Try again.");
    }
  }
  if (!ids.length) return null;
  const fields = [
    ["Price", price],
    ["Brand", (p) => p.brand],
    ["Category", (p) => p.category],
    ["Rating", (p) => (p.rating ? p.rating + " / 5" : "Unrated")],
    [
      "Availability",
      (p) => (p.inStock && p.stock > 0 ? p.stock + " left" : "Unavailable"),
    ],
    ["SKU", (p) => p.sku],
    ["Details", (p) => p.description],
  ];
  return (
    <>
      <div className="comparebar">
        <button onClick={open}>Compare ({ids.length}/4)</button>
        <button aria-label="Clear comparison" onClick={clear}>
          ×
        </button>
      </div>
      <dialog
        className="compareSheet"
        ref={modal}
        aria-label="Product comparison"
      >
        <button
          className="close"
          aria-label="Close comparison"
          onClick={() => modal.current.close()}
        >
          ×
        </button>
        <h2>Compare products</h2>
        {!rows ? (
          <p role="status">{error || "Loading…"}</p>
        ) : (
          <>
            {rows.length < ids.length && (
              <p>
                Some selections are unavailable.{" "}
                <button onClick={clear}>Clear selection</button>
              </p>
            )}
            <div className="tablebox">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    {rows.map((p) => (
                      <th key={p.id}>
                        <Link
                          href={"/products/" + p.id}
                          onClick={() => modal.current.close()}
                        >
                          {label(p)} ↗
                        </Link>
                        <button
                          aria-label={"Remove " + label(p)}
                          onClick={() => {
                            toggle(p.id);
                            setRows(rows.filter((r) => r.id !== p.id));
                          }}
                        >
                          ×
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields.map(([name, get]) => (
                    <tr key={name}>
                      <th scope="row">{name}</th>
                      {rows.map((p) => (
                        <td key={p.id}>{get(p) || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
export function Watch({ product, account }) {
  const [saved, setSaved] = useState(false),
    [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    if (account)
      read("/api/interests")
        .then((d) => {
          if (live) setSaved(d.alerts.some((a) => a.id === product.id));
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [account, product.id]);
  if (product.currency !== "INR") return null;
  const text =
    product.inStock && product.stock
      ? "Watch for price drops"
      : "Watch for restock";
  if (!account)
    return (
      <Link className="textLink" href="/account">
        Sign in for product alerts
      </Link>
    );
  return (
    <div>
      <button
        className="textLink"
        onClick={async () => {
          try {
            await read("/api/interests", {
              action: saved ? "remove" : "watch",
              id: product.id,
            });
            setSaved(!saved);
            setMsg(saved ? "Alert removed" : "Check My account for updates.");
          } catch (e) {
            setMsg(e.message);
          }
        }}
      >
        {saved ? "Stop watching" : text}
      </button>
      <small role="status">{msg}</small>
    </div>
  );
}
export function History({ selected, account, home }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!account) return;
    let live = true;
    read("/api/interests")
      .then(async (result) => {
        if (!live) return;
        if (result.sync && selected)
          await read("/api/interests", { action: "view", id: selected });
        if (home && result.sync && live) setItems(result.views);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [selected, account, home]);
  if (!home || !items.length) return null;
  return (
    <section className="related">
      <h2>Viewed on your devices</h2>
      {items.map((p) => (
        <Link key={p.id} className="add" href={"/products/" + p.id}>
          {label(p)}
        </Link>
      ))}
    </section>
  );
}
export function Preferences() {
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    read("/api/interests")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  async function save(body) {
    try {
      setData(await read("/api/interests", body));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section id="alerts">
      <h2>Product alerts</h2>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          {!data.alerts.length && (
            <p>Watch a product to see price drops or restocks here.</p>
          )}
          {data.alerts.map((p) => (
            <div className="line" key={p.id}>
              <Link href={"/products/" + p.id}>{p.name}</Link>
              <strong>
                {p.watchStock && p.available
                  ? "Back in stock"
                  : p.price !== null && p.price < p.watchPrice
                    ? "Price dropped to ₹" + p.price / 100
                    : "Watching"}
              </strong>
              <button
                className="add"
                onClick={() => save({ action: "remove", id: p.id })}
              >
                Remove
              </button>
            </div>
          ))}
          <p>
            <label>
              <input
                type="checkbox"
                checked={data.sync}
                onChange={(e) =>
                  save({ action: "sync", enabled: e.target.checked })
                }
              />{" "}
              Sync recently viewed products across devices
            </label>
          </p>
          <small>
            Turning this off clears the last eight views from your account. Your
            browser keeps its own local history.
          </small>
        </>
      )}
    </section>
  );
}
