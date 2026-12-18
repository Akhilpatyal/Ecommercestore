"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
export default function Editor({ product: p, history = [] }) {
  const dialog = useRef(null),
    router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const body = {
      ...Object.fromEntries(form),
      id: p?.id,
      revision: p?.revision,
      published: form.has("published"),
      inStock: form.has("inStock"),
    };
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (!res.ok) return setError(result.error);
      dialog.current.close();
      router.refresh();
    } catch {
      setError("Save failed. Reload to check the latest stock.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className={p ? "add" : "pill"}
        onClick={() => {
          setError("");
          dialog.current.querySelector("form").reset();
          dialog.current.showModal();
        }}
      >
        {p ? "Edit" : "Add product"}
      </button>
      <dialog ref={dialog} className="editor" aria-label="Product editor">
        <button
          className="close"
          aria-label="Close editor"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>
        <h2>{p ? "Edit product" : "New product"}</h2>
        <form onSubmit={submit}>
          {Object.entries({
            name: "Name",
            sku: "SKU",
            category: "Category",
            brand: "Brand",
            variantGroup: "Variant group",
            variantName: "Variant label",
          }).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                defaultValue={p?.[key] || ""}
                required={["name", "sku", "category"].includes(key)}
                maxLength={100}
                readOnly={!!p && key === "sku"}
              />
            </label>
          ))}
          <label>
            Price (₹)
            <input
              required
              type="number"
              min=".01"
              max="21474836.47"
              step=".01"
              name="price"
              defaultValue={p ? p.pricePaise / 100 : ""}
            />
          </label>
          <label>
            Stock on hand
            <input
              required
              type="number"
              min="0"
              max="9999999"
              name="stock"
              defaultValue={p?.stock ?? 0}
            />
          </label>
          <label>
            Low stock alert at
            <input
              type="number"
              name="lowStockAt"
              defaultValue={p?.lowStockAt ?? 5}
              min="0"
              max="9999999"
              required
            />
          </label>
          <div>
            <label>
              <input
                type="checkbox"
                name="published"
                defaultChecked={p?.published ?? false}
              />{" "}
              Published
            </label>
            <label>
              <input
                type="checkbox"
                name="inStock"
                defaultChecked={p?.inStock ?? true}
              />{" "}
              Allow sale
            </label>
          </div>
          <label className="wide">
            Description and specifications
            <textarea
              name="description"
              maxLength={2000}
              defaultValue={p?.description}
            />
          </label>
          <label className="wide">
            Product photos · up to six HTTPS URLs, one per line
            <textarea name="images" defaultValue={p?.images.join("\n")} />
          </label>
          <label className="wide">
            Reason for change
            <input
              required
              name="reason"
              maxLength={250}
              defaultValue={p ? "" : "Opening inventory"}
            />
          </label>
          {error && (
            <p role="alert" className="wide">
              {error}
            </p>
          )}
          <button className="pill wide" disabled={busy}>
            Save product
          </button>
        </form>
        {!!history.length && (
          <details>
            <summary>Recent stock and price history</summary>
            {history.map((h) => (
              <p key={h.id}>
                {h.createdAt.toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                })}{" "}
                · {h.reason} · change {h.stockDelta} · balance {h.balance} · ₹
                {h.pricePaise / 100}
              </p>
            ))}
          </details>
        )}
      </dialog>
    </>
  );
}
