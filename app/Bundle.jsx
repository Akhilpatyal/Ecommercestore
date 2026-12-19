import { useState } from "react";
const format = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export default function Bundle({ catalog, busy, add, error }) {
  const base = catalog.products[0];
  const [extras, setExtras] = useState([]);
  if (!base.inStock || base.stock < 1 || base.currency !== "INR") return null;
  const choices = [
    ...new Map(
      [...catalog.together, ...catalog.related]
        .filter(
          (p) =>
            p.currency === "INR" &&
            p.inStock !== false &&
            p.stock !== 0 &&
            p.id !== base.id,
        )
        .map((p) => [p.id, p]),
    ).values(),
  ].slice(0, 3);
  if (!choices.length) return null;
  const picked = [base, ...choices.filter((p) => extras.includes(p.id))];
  const total = picked.reduce((sum, p) => sum + p.pricePaise, 0);
  return (
    <section className="brewSet">
      <div>
        <h2>Build a bundle</h2>
        <p>
          Choose what goes with {base.name}. Each selection adds one item at its
          current price.
        </p>
      </div>
      <div className="bundleLines">
        {[base, ...choices].map((p) => (
          <label key={p.id}>
            <input
              type="checkbox"
              disabled={p.id === base.id || busy}
              checked={picked.includes(p)}
              onChange={(e) =>
                setExtras(
                  e.target.checked
                    ? [...extras, p.id]
                    : extras.filter((id) => id !== p.id),
                )
              }
            />
            <span>
              {p.name} {p.variantName}
            </span>
            <strong>{format.format(p.pricePaise / 100)}</strong>
          </label>
        ))}
        <button
          className="pill"
          disabled={busy || picked.length < 2}
          onClick={() =>
            add({
              action: "bundle",
              lines: picked.map((p) => ({
                productId: p.id,
                pricePaise: p.pricePaise,
              })),
            })
          }
        >
          {picked.length < 2
            ? "Select another item"
            : "Add " + picked.length + " items · " + format.format(total / 100)}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}
