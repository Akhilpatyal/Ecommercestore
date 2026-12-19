"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
export default function Search({ initial, children }) {
  const [q, setQ] = useState(initial),
    [list, setList] = useState([]),
    [active, setActive] = useState(-1),
    [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (!open || !q.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch("/api/discover?q=" + encodeURIComponent(q), {
          signal: controller.signal,
        });
        if (r.ok) setList(await r.json());
      } catch {}
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, open]);
  const visible = !!(open && q.trim() && list.length);
  return (
    <form
      className="lookup"
      role="search"
      action="/products"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onSubmit={(e) => {
        if (visible && list[active]) {
          e.preventDefault();
          router.push("/products/" + list[active].id);
          setOpen(false);
        }
      }}
    >
      <input
        name="q"
        maxLength={80}
        role="combobox"
        aria-expanded={visible}
        aria-controls="matches"
        aria-autocomplete="list"
        autoComplete="off"
        aria-activedescendant={
          visible && active >= 0 ? "match" + active : undefined
        }
        value={q}
        placeholder="Try coffee under ₹500"
        aria-label="Search products"
        onFocus={() => {
          setOpen(true);
          setActive(-1);
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setList([]);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (visible && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            setActive((i) =>
              e.key === "ArrowDown"
                ? (i + 1) % list.length
                : i <= 0
                  ? list.length - 1
                  : i - 1,
            );
          }
        }}
      />
      <button aria-label="Search">{children}</button>
      <div id="matches" role="listbox" hidden={!visible}>
        {list.map((p, i) => (
          <Link
            tabIndex={-1}
            href={"/products/" + p.id}
            key={p.id}
            id={"match" + i}
            role="option"
            aria-selected={active === i}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpen(false)}
          >
            <span>
              {p.name} {p.variantName}
              <small>{p.sku}</small>
            </span>
            <strong>
              {p.currency === "INR" ? "₹" : p.currency + " "}
              {p.pricePaise / 100}
            </strong>
          </Link>
        ))}
      </div>
    </form>
  );
}
