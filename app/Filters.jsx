import Link from "next/link";
import { useRef, useState } from "react";

function url(filters, remove) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (
      key !== remove &&
      (value || ((key === "min" || key === "max") && value === 0))
    )
      params.set(key, value === true ? "1" : value);
  }
  return "/products?" + params + "#shop";
}
function Fields({ catalog }) {
  const { categories, brands, filters: f, ceiling } = catalog;
  const [max, setMax] = useState(f.max);
  return (
    <form action="/products#shop" className="refine">
      <input type="hidden" name="q" value={f.q} />
      <input type="hidden" name="sort" value={f.sort} />
      <div className="line">
        <h2>Filters</h2>
        <Link href="/products">Reset</Link>
      </div>
      <label>
        Category
        <select name="category" defaultValue={f.category}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {!!brands.length && (
        <label>
          Brand
          <select name="brand" defaultValue={f.brand}>
            <option value="">All brands</option>
            {brands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      )}
      <fieldset>
        <legend>Price in rupees</legend>
        <input
          type="range"
          aria-label="Maximum price"
          min="0"
          max={ceiling}
          value={max === "" ? ceiling : max}
          onChange={(e) => setMax(e.target.value)}
        />
        <div className="line">
          <input
            type="number"
            name="min"
            min="0"
            max={max === "" ? 21474836.47 : max}
            step=".01"
            aria-label="Minimum rupees"
            placeholder="Min"
            defaultValue={f.min}
          />
          <input
            aria-label="Maximum rupees"
            type="number"
            name="max"
            min="0"
            max="21474836.47"
            step=".01"
            placeholder="Max"
            value={max}
            onChange={(e) => setMax(e.target.value)}
          />
        </div>
      </fieldset>
      <label>
        Rating
        <select name="rating" defaultValue={f.rating}>
          <option value="0">Any rating</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} ★ & up
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          name="available"
          type="checkbox"
          defaultChecked={f.available}
          value="1"
        />{" "}
        In stock only
      </label>
      <button className="pill">Apply filters</button>
    </form>
  );
}

export function Filters({ catalog }) {
  const { filters: f, total } = catalog;
  const drawer = useRef(null);
  const chips = {
    q: f.q,
    category: f.category,
    brand: f.brand,
    min: f.min !== "" && "From ₹" + f.min,
    max: f.max !== "" && "Up to ₹" + f.max,
    rating: f.rating && f.rating + " ★ & up",
    available: f.available && "In stock",
  };
  return (
    <>
      <div className="resulthead" id="shop">
        <h1>
          {f.q ? "Results for “" + f.q + "”" : f.category || "All products"}{" "}
          <small>({total})</small>
        </h1>
        <button
          className="add mobileFilter"
          onClick={() => drawer.current.showModal()}
        >
          Filters
        </button>
        <select
          aria-label="Sort products"
          defaultValue={f.sort}
          onChange={(e) => location.assign(url({ ...f, sort: e.target.value }))}
        >
          <option value="">Featured</option>
          <option value="new">Newest</option>
          <option value="asc">Price ↑</option>
          <option value="desc">Price ↓</option>
        </select>
      </div>
      <div className="chips">
        {Object.entries(chips)
          .filter(([, label]) => label)
          .map(([k, label]) => (
            <Link aria-label={"Remove " + label} key={k} href={url(f, k)}>
              {label} ×
            </Link>
          ))}
      </div>
      <aside className="sidebar">
        <Fields catalog={catalog} />
      </aside>
      <dialog ref={drawer} className="drawer" aria-label="Product filters">
        <button
          className="close"
          aria-label="Close filters"
          onClick={() => drawer.current.close()}
        >
          ×
        </button>
        <Fields catalog={catalog} />
      </dialog>
    </>
  );
}
export function Pagination({ catalog: { filters, page, pages } }) {
  if (pages <= 1 && page === 1) return null;
  function href(n) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value || (value === 0 && key !== "rating"))
        params.set(key, value === true ? "1" : value);
    }
    params.set("page", n);
    return "/products?" + params + "#shop";
  }
  return (
    <nav className="pagination" aria-label="Catalog pages">
      {page > 1 && (
        <Link href={href(Math.max(1, Math.min(page - 1, pages)))}>
          ← Previous
        </Link>
      )}
      {page <= pages && (
        <span>
          Page {page} of {pages}
        </span>
      )}
      {page < pages && <Link href={href(page + 1)}>Next →</Link>}
    </nav>
  );
}
