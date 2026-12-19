"use client";
import { photoUrl } from "../lib/photo-url.mjs";
import { useCompare, CompareBar, Watch, History } from "./Discovery";
import { Estimate, Action } from "./Commerce";
import Image, { getImageProps } from "next/image";
import "./pantry.css";
import Concierge from "./Concierge";
import Bundle from "./Bundle";
import dynamic from "next/dynamic";
import "./model.css";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Filters, Pagination } from "./Filters";
import { ShopBar, Icon, Footer } from "./ShopBar";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Add from "./products/[id]/AddToCartButton";
const styles = {
  coffee: ["#bf502c", "#f9ddae", "Bold & rich"],
  tea: ["#255949", "#f7e8ba", "Light & aromatic"],
  cocoa: ["#592f39", "#ffbaa0", "Deep & chocolatey"],
  matcha: ["#aec46c", "#223e29", "Fresh & grassy"],
};
const money = (n, currency = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: n % 100 ? 2 : 0,
  }).format(n / 100);
function Pack({ name }) {
  const [backgroundColor, color, note] = styles[name.toLowerCase()] || [
    "#e0a14b",
    "#412419",
    "Pantry collection",
  ];
  return (
    <div className="pack" style={{ backgroundColor, color }} aria-hidden="true">
      <strong>mora</strong>
      <span>{name.toLowerCase()}</span>
      <small>{note}</small>
      <svg viewBox="0 0 200 90" fill="none" stroke="currentColor">
        <circle cx="123" cy="36" r="23" />
        {Array.from({ length: 16 }, (_, i) => (
          <path
            key={i}
            d={`M-5 ${18 + i * 5} Q50 ${18 + i * 3} 105 ${61 + i * 4} T220 ${40 + i * 4} M90 ${51 + i * 4} Q140 ${30 + i * 5} 210 ${24 + i * 3}`}
          />
        ))}
      </svg>
    </div>
  );
}
function ProductPhoto({ product, index = 0, size = 1200 }) {
  const [broken, setBroken] = useState(false);
  if (broken || !product.images?.[index]) return <Pack name={product.name} />;
  return (
    <Image
      unoptimized
      width={680}
      height={680}
      alt={product.name + " · " + (index + 1)}
      src={photoUrl(product.images[index], size)}
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}
const ModelView = dynamic(() => import("./ModelView"), {
  ssr: false,
  loading: () => (
    <div className="modelStage" role="status">
      Loading 3D view…
    </div>
  ),
});
const defaultPalette = ["#e0a14b", "#412419", "Pantry collection"];
function Gallery({ product }) {
  const [index, setIndex] = useState(0);
  const [model, setModel] = useState(false);
  const zoom = useRef(null);
  return (
    <div className="photos">
      <div className="viewSwitch" role="group" aria-label="Product view">
        <button aria-pressed={!model} onClick={() => setModel(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="9" cy="10" r="2" />
            <path d="m4 18 5-4 3 2 5-6 4 5" />
          </svg>
          Photos
        </button>
        <button aria-pressed={model} onClick={() => setModel(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10" />
          </svg>
          {product.modelUrl ? "3D view" : "3D pack"}
        </button>
      </div>
      {model ? (
        <ModelView
          product={product}
          palette={styles[product.name.toLowerCase()] || defaultPalette}
          onPhoto={() => setModel(false)}
        />
      ) : (
        <>
          <button
            className="art"
            aria-label="Zoom product"
            onClick={() => zoom.current.showModal()}
          >
            <ProductPhoto key={index} product={product} index={index} />
            <span>Zoom ↗</span>
          </button>
          {product.images.length > 1 && (
            <div className="thumbs">
              {product.images.map((src, i) => (
                <button
                  key={i}
                  aria-pressed={i === index}
                  onClick={() => setIndex(i)}
                >
                  <ProductPhoto product={product} index={i} size={160} />
                </button>
              ))}
            </div>
          )}
          <dialog className="zoom" ref={zoom} aria-label="Product preview">
            <button
              className="close"
              aria-label="Close preview"
              onClick={() => zoom.current.close()}
            >
              ×
            </button>
            <div className="art">
              <ProductPhoto
                size={2000}
                key={index}
                product={product}
                index={index}
              />
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}

function Hero({ products }) {
  const [slide, setSlide] = useState(0);
  if (!products.length) return null;
  const featured = products.slice(0, 3);
  const product = featured[slide - 1];
  const mobile = getImageProps({
    src: "/pantry-phone.png",
    alt: "",
    width: 1122,
    height: 1402,
    sizes: "92vw",
  }).props;
  return (
    <section className="hero" aria-label="Pantry highlights">
      {product ? (
        <div className="spotlight" key={product.id}>
          <ProductPhoto product={product} />
        </div>
      ) : (
        <picture>
          <source
            media="(max-width: 640px)"
            srcSet={mobile.srcSet}
            sizes={mobile.sizes}
          />
          <Image
            alt=""
            src="/pantry-morning.png"
            width={2172}
            height={724}
            sizes="(max-width:1520px) 92vw, 1400px"
            loading="eager"
            fetchPriority="high"
          />
        </picture>
      )}
      <div className="copy" key={slide} aria-live="polite">
        <b>✳　 THE MORA PANTRY</b>
        {product ? (
          <h1 className="featured">{product.name}</h1>
        ) : (
          <h1>
            Slow mornings,
            <br />
            <i>better brews.</i>
          </h1>
        )}
        <Link
          className="pill"
          href={product ? "/products/" + product.id : "/products"}
        >
          {product ? "View product" : "Shop collection"}　→
        </Link>
      </div>
      {featured.length > 0 && (
        <div className="dots">
          {[null, ...featured].map((p, i) => (
            <button
              key={p?.id ?? "intro"}
              aria-label={"Slide " + (i + 1)}
              aria-pressed={slide === i}
              onClick={() => setSlide(i)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
async function request(path, data) {
  const res = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  if (!res.headers.get("content-type")?.includes("json"))
    throw Error("Store unavailable. Please reload.");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Please try again.");
  return result;
}
export default function Store({ selected, catalog }) {
  const router = useRouter();
  const compare = useCompare();
  const [points, setPoints] = useState(0);
  const [quote, setQuote] = useState(null),
    [coupon, setCoupon] = useState(""),
    [online, setOnline] = useState(false),
    [method, setMethod] = useState("COD");
  const [emailEnabled, setEmailEnabled] = useState(false);
  const visible = catalog.products;
  const [items, setItems] = useState([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [step, setStep] = useState("bag"),
    [order, setOrder] = useState("");
  const dialog = useRef(null);
  const [preview, setPreview] = useState(null);
  const [draft, setDraft] = useState({});
  const [savedLater, setSavedLater] = useState("");
  const [bundleError, setBundleError] = useState("");
  const home = usePathname() === "/";
  const [account, setAccount] = useState(null),
    [pin, setPin] = useState(""),
    [recent, setRecent] = useState([]);
  async function save(productId) {
    if (!account) {
      router.push("/account");
      return;
    }
    try {
      const { saved } = await request("account", { action: "save", productId });
      setAccount({ ...account, saved });
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    let live = true;
    request("account")
      .then(({ user }) => {
        if (live) setAccount(user);
      })
      .catch(() => {
        if (live) setError("Account unavailable.");
      });
    request("cart")
      .then((bag) => {
        try {
          const ids = JSON.parse(localStorage.getItem("recent") || "[]");
          if (selected)
            localStorage.setItem(
              "recent",
              JSON.stringify(
                [selected, ...ids.filter((i) => i !== selected)].slice(0, 6),
              ),
            );
          if (live) {
            setPin(localStorage.getItem("pin") || "");
            setRecent(ids);
          }
        } catch {}

        if (live) {
          setOnline(bag.online);
          setPoints(bag.circlePoints || 0);
          setEmailEnabled(bag.emailEnabled);
          setItems(bag.items);
          if (location.hash === "#bag" && dialog.current) {
            history.replaceState(
              history.state,
              "",
              location.pathname + location.search,
            );
            open("bag");
          }
          setBusy(false);
        }
      })
      .catch(() => {
        if (live) setError("Store unavailable. Please reload.");
      });
    return () => {
      live = false;
    };
  }, [selected]);
  function open(next) {
    setStep(next);
    if (!dialog.current.open) dialog.current.showModal();
    dialog.current.scrollTop = 0;
  }
  async function change(data, checkout = false) {
    setBusy(true);
    setError("");
    setBundleError("");
    setSavedLater("");
    try {
      const result = await request("cart", data);
      if (result.saved) {
        setAccount((current) => current && { ...current, saved: result.saved });
        setSavedLater("Product saved to your wishlist.");
      }
      setQuote(null);
      setCoupon("");
      setItems(result.items);
      if (result.order) {
        setDraft({});
        setPoints((n) => Math.max(0, n - (data.points || 0)));
        setOrder(result.order);
        setMethod(result.online ? "ONLINE" : "COD");
        open("done");
      } else open(checkout ? "checkout" : "bag");
      if (result.order) router.refresh();
    } catch (e) {
      if (data.action === "bundle") setBundleError(e.message);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const count = items.reduce((n, i) => n + i.quantity, 0);
  const total = items.reduce((n, i) => n + i.pricePaise * i.quantity, 0);
  const redeem = Math.min(points, Math.floor(total / 500));
  return (
    <div className="pantry">
      <ShopBar
        account={account}
        count={count}
        openBag={() => open("bag")}
        categories={catalog.categories}
        query={catalog.filters?.q}
        pin={pin}
        setPin={setPin}
      />
      <main className={!home && !selected && !catalog.shared ? "results" : ""}>
        {!selected ? (
          <>
            {catalog.shared ? (
              <div className="sharedTitle">
                <h1>Shared wishlist</h1>
                <p>
                  Prices and availability are current.{" "}
                  {catalog.missing > 0
                    ? "Some products are no longer listed."
                    : ""}
                </p>
              </div>
            ) : home ? (
              <>
                <Hero products={visible} />
                <div className="shelf" id="shop">
                  <h2>Pantry picks</h2>
                  <Link href="/products">View all →</Link>
                </div>
              </>
            ) : (
              <>
                <div className="crumb">
                  <Link href="/">Home</Link> / Products
                </div>
                <Filters
                  key={JSON.stringify(catalog.filters)}
                  catalog={catalog}
                />
              </>
            )}
          </>
        ) : (
          <div className="crumb">
            <Link href="/">Home</Link> /{" "}
            <Link href="/products">All products</Link> / {visible[0].name}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {catalog.corrected && (
          <p role="status">No exact matches. Showing similar products.</p>
        )}
        {!visible.length ? (
          <p role="status">
            No matching products. <Link href="/products">Clear filters →</Link>
          </p>
        ) : null}
        <div className={selected ? "detail" : "grid"}>
          {visible.map((p) => (
            <article key={p.id}>
              <button
                className="wish"
                aria-label={"Save " + p.name}
                aria-pressed={!!account?.saved.includes(p.id)}
                onClick={() => save(p.id)}
              >
                <Icon name="heart" filled={account?.saved.includes(p.id)} />
              </button>
              {selected ? (
                <Gallery key={p.id} product={p} size={640} />
              ) : (
                <Link
                  className="art"
                  href={"/products/" + p.id}
                  aria-label={p.name}
                >
                  <ProductPhoto product={p} />
                </Link>
              )}
              {!selected && (
                <button
                  className="quickButton"
                  aria-label={"Quick view " + p.name}
                  onClick={() => {
                    setPreview(p);
                    setError("");
                    open("quick");
                  }}
                >
                  Quick view
                </button>
              )}
              <div className="productInfo">
                <div className="meta">
                  {p.brand || p.category}
                  {p.rating != null && <span>★ {p.rating} / 5</span>}
                </div>
                {selected ? (
                  <>
                    <h1>{p.name}</h1>
                    <strong className="productPrice">
                      {money(p.pricePaise, p.currency)}
                    </strong>
                    <p>
                      {p.inStock && p.stock > 0
                        ? p.stock + " in stock"
                        : "Out of stock"}{" "}
                      · {p.sku}
                    </p>
                    {catalog.variants?.length > 0 && (
                      <div className="variants">
                        {catalog.variants.map((v) => (
                          <Link
                            key={v.id}
                            aria-current={v.id === p.id ? "page" : undefined}
                            href={"/products/" + v.id}
                          >
                            {v.variantName}
                          </Link>
                        ))}
                      </div>
                    )}
                    {p.description && <p className="specs">{p.description}</p>}
                    <p>Payment on delivery</p>
                    <Estimate pin={pin} />
                  </>
                ) : (
                  <h3>
                    <Link href={"/products/" + p.id}>
                      {p.name.toLowerCase()} {p.variantName}
                    </Link>
                  </h3>
                )}
                <div className="line purchase">
                  {!selected && money(p.pricePaise, p.currency)}
                  <Add
                    product={p}
                    busy={busy}
                    add={(productId) => change({ productId })}
                  />
                  {selected &&
                  p.inStock &&
                  p.stock > 0 &&
                  p.currency === "INR" ? (
                    <button
                      className="pill"
                      disabled={busy}
                      onClick={() => change({ productId: p.id }, true)}
                    >
                      Buy now
                    </button>
                  ) : null}
                </div>
                <div className="compareChoice">
                  <label>
                    <input
                      type="checkbox"
                      checked={compare.ids.includes(p.id)}
                      disabled={
                        compare.ids.length >= 4 && !compare.ids.includes(p.id)
                      }
                      onChange={() => compare.toggle(p.id)}
                    />{" "}
                    Compare
                  </label>
                  {selected ? (
                    <Watch key={p.id} account={account} product={p} />
                  ) : null}
                </div>
                {selected ? (
                  <small>
                    Buy now adds one to your bag and opens checkout for the full
                    bag.
                  </small>
                ) : null}
              </div>
            </article>
          ))}
        </div>
        {selected ? (
          <>
            {" "}
            <Bundle
              key={selected}
              catalog={catalog}
              busy={busy}
              add={change}
              error={bundleError}
            />
            <section className="reviews">
              <h2>Customer reviews</h2>
              {catalog.digest && (
                <aside className="reviewDigest">
                  <strong>✳ Review highlights</strong>
                  <p>{catalog.digest}</p>
                  <small>
                    Selected by Mora from the latest verified reviews.
                  </small>
                </aside>
              )}
              {catalog.reviews.length === 0 ? (
                <p>No published reviews yet.</p>
              ) : (
                catalog.reviews.map((r) => (
                  <article key={r.id}>
                    <strong>{r.stars} ★ · Verified purchase</strong>
                    <p>{r.body}</p>
                    {account?.verifiedEmail && (
                      <Action action="report" id={r.id} label="Report review" />
                    )}
                  </article>
                ))
              )}
              <p>
                Review delivered purchases in{" "}
                <Link href="/account">My orders</Link>.
              </p>
            </section>
          </>
        ) : null}
        {home && (
          <>
            <section className="shelf categories">
              <h2>Shop by category</h2>
              {catalog.categories.map((c) => (
                <Link
                  key={c}
                  href={"/products?category=" + encodeURIComponent(c)}
                >
                  {c} ↗
                </Link>
              ))}
            </section>
            {recent.some((id) => visible.some((p) => p.id === id)) && (
              <section className="related">
                <h2>Recently viewed</h2>
                {recent
                  .map((id) => visible.find((p) => p.id === id))
                  .filter(Boolean)
                  .map((p) => (
                    <Link className="add" key={p.id} href={"/products/" + p.id}>
                      {p.name}
                    </Link>
                  ))}
              </section>
            )}
            <section className="latest">
              <h2>New arrivals</h2>
              {[...visible]
                .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
                .slice(0, 3)
                .map((p) => (
                  <Link key={p.id} href={"/products/" + p.id}>
                    {p.name}　{money(p.pricePaise, p.currency)} →
                  </Link>
                ))}
            </section>
          </>
        )}
        {!selected && !home && !catalog.shared && (
          <Pagination catalog={catalog} />
        )}
        <History account={account} selected={selected} home={home} />
        {catalog.together?.length > 0 && (
          <section className="related">
            <h2>Frequently bought together</h2>
            {catalog.together.map((p) => (
              <Link className="add" href={"/products/" + p.id} key={p.id}>
                {p.name} {p.variantName} · {money(p.pricePaise, p.currency)}
              </Link>
            ))}
          </section>
        )}
        {catalog.related?.length > 0 && (
          <section className="related">
            <h2>More from the pantry</h2>
            {catalog.related.map((p) => (
              <Link className="add" href={"/products/" + p.id} key={p.id}>
                {p.name} · {money(p.pricePaise, p.currency)}
              </Link>
            ))}
          </section>
        )}
      </main>
      <CompareBar compare={compare} />
      <Concierge
        key={selected}
        selected={selected ? visible[0] : null}
        account={account}
        recent={recent}
      />
      <Footer />
      {!selected && (
        <nav className="phoneNav" aria-label="Quick links">
          <Link href="/" aria-current={home ? "page" : undefined}>
            <Icon name="home" />
            Home
          </Link>
          <Link href="/products" aria-current={!home ? "page" : undefined}>
            <Icon name="grid" />
            Shop
          </Link>
          <Link href="/account#saved">
            <Icon name="heart" />
            Saved
          </Link>
          <Link href="/account#orders">
            <Icon name="orders" />
            Orders
          </Link>
          <button onClick={() => open("bag")}>
            <Icon name="bag" />
            Bag ({count})
          </button>
        </nav>
      )}
      <dialog
        className="orderPanel"
        data-step={step}
        aria-labelledby="order-title"
        ref={dialog}
        onClose={() => {
          if (!busy) setError("");
        }}
      >
        <button
          className="close"
          aria-label="Close"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>
        {step === "quick" && preview ? (
          <div className="quickBody">
            <div className="art">
              <ProductPhoto key={preview.id} product={preview} />
            </div>
            <div className="meta">{preview.brand || preview.category}</div>
            <h2 id="order-title">
              {preview.name} {preview.variantName}
            </h2>
            <strong>{money(preview.pricePaise, preview.currency)}</strong>
            {preview.description && <p>{preview.description}</p>}
            <div className="quickActions">
              <Link href={"/products/" + preview.id}>Full details →</Link>
              <Add
                product={preview}
                busy={busy}
                add={(productId) => change({ productId })}
              />
            </div>
          </div>
        ) : step === "story" ? (
          <>
            <h2 id="order-title">Our story</h2>
            <p>
              Mora is a small collection built around a quiet part of the day.
              The kettle clicks off, the cup warms your hands, and for a few
              minutes there’s only the aroma of your favourite brew.
            </p>
          </>
        ) : step === "done" ? (
          <>
            <div className="orderMark" aria-hidden="true">
              <Icon name="bag" />
            </div>
            <h2 id="order-title">Order placed</h2>
            {method === "ONLINE" && (
              <>
                <Action action="pay" id={order} label="Pay with Razorpay" />
                <Link href="/account">Check payment status in orders →</Link>
              </>
            )}
            <p>
              {method === "ONLINE" ? "Payment pending." : "Pay on delivery."}{" "}
              Your reference is {order}.
            </p>
            <button
              type="button"
              className="pill"
              onClick={() => dialog.current.close()}
            >
              Continue shopping
            </button>
          </>
        ) : (
          <>
            <h2 id="order-title">{step === "bag" ? "Your bag" : "Checkout"}</h2>
            {step === "bag" && savedLater && (
              <p role="status">
                {savedLater} <Link href="/account#saved">View wishlist →</Link>
              </p>
            )}
            {!items.length ? (
              <div className="emptyBag">
                <Icon name="bag" />
                <p>Your bag is empty.</p>
                <Link
                  className="pill"
                  href="/products"
                  onClick={() => dialog.current.close()}
                >
                  Explore the pantry →
                </Link>
              </div>
            ) : (
              <>
                <ol className="orderSteps">
                  <li aria-current={step === "bag" ? "step" : undefined}>
                    1　Bag
                  </li>
                  <li aria-current={step === "checkout" ? "step" : undefined}>
                    2　Checkout
                  </li>
                </ol>
                {items.map((i) => (
                  <div className="row" key={i.productId}>
                    <span>
                      {i.name}
                      <small>{money(i.pricePaise)} each</small>
                      {step === "bag" &&
                        (account ? (
                          <button
                            className="later"
                            disabled={busy}
                            onClick={() =>
                              change({
                                action: "saveLater",
                                productId: i.productId,
                                quantity: i.quantity,
                              })
                            }
                          >
                            Save for later
                          </button>
                        ) : (
                          <Link className="later" href="/account">
                            Sign in to save
                          </Link>
                        ))}
                    </span>
                    <div className="quantity">
                      {step === "bag" && (
                        <button
                          disabled={busy}
                          aria-label={"Decrease " + i.name}
                          onClick={() =>
                            change({ productId: i.productId, delta: -1 })
                          }
                        >
                          −
                        </button>
                      )}
                      {step === "checkout" ? "Qty " + i.quantity : i.quantity}
                      {step === "bag" && (
                        <button
                          disabled={busy}
                          aria-label={"Increase " + i.name}
                          onClick={() => change({ productId: i.productId })}
                        >
                          +
                        </button>
                      )}
                    </div>
                    <strong>{money(i.pricePaise * i.quantity)}</strong>
                  </div>
                ))}
                {step === "checkout" && (
                  <form
                    className="commerce"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setError("");
                      try {
                        setBusy(true);
                        setQuote(
                          await request("cart", { quote: true, items, coupon }),
                        );
                      } catch (e) {
                        setError(e.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <input
                      aria-label="Coupon code"
                      disabled={busy}
                      placeholder="Coupon code"
                      value={coupon}
                      onChange={(e) => {
                        setCoupon(e.target.value);
                        setQuote(null);
                      }}
                    />
                    <button className="add" disabled={busy}>
                      Apply code
                    </button>
                  </form>
                )}
                {step === "checkout" && redeem > 0 && (
                  <div className="usePoints">
                    <strong>✳ Mora Circle</strong>
                    <span>{points} points available</span>
                    <button
                      className="add"
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setError("");
                        if (quote?.points) {
                          setQuote(null);
                          return;
                        }
                        setBusy(true);
                        try {
                          const price = await request("cart", {
                            quote: true,
                            items,
                            points: redeem,
                          });
                          setCoupon("");
                          setQuote(price);
                        } catch (e) {
                          setError(e.message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {quote?.points
                        ? "Remove points"
                        : "Use " +
                          redeem +
                          " pts instead · −" +
                          money(redeem * 100)}
                    </button>
                  </div>
                )}
                {quote?.saving > 0 && (
                  <p>
                    {quote.points ? "Circle points" : "Discount"} −
                    {money(quote.saving)}
                  </p>
                )}
                <h3 className="bagTotal">
                  Total <span>{money(quote?.totalPaise ?? total)}</span>
                </h3>
                {step === "bag" ? (
                  <button
                    className="pill"
                    disabled={busy}
                    onClick={() => setStep("checkout")}
                  >
                    Checkout →
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      change({
                        ...Object.fromEntries(new FormData(e.currentTarget)),
                        checkout: true,
                        method,
                        coupon: quote?.coupon,
                        points: quote?.points,
                        expected: quote?.totalPaise,
                        items,
                      });
                    }}
                  >
                    <h3>Delivery details</h3>
                    <input
                      autoComplete="name"
                      aria-label="Full name"
                      defaultValue={draft.customer ?? account?.name}
                      name="customer"
                      placeholder="Full name"
                      required
                      maxLength={100}
                    />
                    <input
                      autoComplete="tel-national"
                      aria-label="Phone"
                      name="phone"
                      defaultValue={draft.phone}
                      type="tel"
                      placeholder="10-digit mobile number"
                      pattern="[0-9]{10}"
                      required
                    />
                    {emailEnabled &&
                      (account?.verifiedEmail ? (
                        <small>Order updates go to your verified email.</small>
                      ) : (
                        <input
                          type="email"
                          autoComplete="email"
                          aria-label="Email for order updates (optional)"
                          name="receiptEmail"
                          defaultValue={draft.receiptEmail}
                          maxLength={254}
                          placeholder="Email for updates (optional)"
                        />
                      ))}
                    {account?.addresses.length > 0 && (
                      <select
                        aria-label="Saved address"
                        onChange={(e) =>
                          (e.target.form.elements.address.value =
                            e.target.value)
                        }
                      >
                        <option value="">Choose saved address</option>
                        {account.addresses.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    )}
                    <textarea
                      autoComplete="street-address"
                      aria-label="Delivery address"
                      placeholder={
                        pin
                          ? "Address, city and PIN " + pin
                          : "Delivery address, city and PIN code"
                      }
                      name="address"
                      defaultValue={draft.address}
                      minLength={10}
                      maxLength={500}
                      required
                    />
                    {online && account?.verifiedEmail && (
                      <label>
                        Payment method{" "}
                        <select
                          value={method}
                          onChange={(e) => setMethod(e.target.value)}
                        >
                          <option value="COD">Cash on delivery</option>
                          <option value="ONLINE">
                            Razorpay · UPI, cards or net banking
                          </option>
                        </select>
                      </label>
                    )}
                    <button
                      className="pill"
                      disabled={busy || (!!coupon && !quote)}
                    >
                      {busy
                        ? "Placing order…"
                        : (method === "ONLINE"
                            ? "Place order · Pay online"
                            : "Place order · Cash on delivery") +
                          " · " +
                          money(quote?.totalPaise ?? total)}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => {
                        setDraft(
                          Object.fromEntries(
                            new FormData(e.currentTarget.form),
                          ),
                        );
                        open("bag");
                      }}
                    >
                      Back to bag
                    </button>
                  </form>
                )}
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </div>
  );
}
