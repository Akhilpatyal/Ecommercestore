"use client";
import Search from "./Search";
import Link from "next/link";
import { useState } from "react";

const icons = {
  home: "M3 10 12 2l9 8v11h-6v-7H9v7H3Z",
  orders: "m3 7 9-5 9 5v11l-9 4-9-4ZM3 7l9 5 9-5m-9 5v10M7 5l9 5",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  heart: "M12 21 3 12C-2 4 8 0 12 7 16 0 26 4 21 12Z",
  bag: "M4 7h16l1 14H3ZM8 10V6a4 4 0 0 1 8 0v4",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  pin: "M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
};
export function Icon({ name, filled = false }) {
  return (
    <svg
      aria-hidden
      width="21"
      height="21"
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill={filled ? "currentColor" : "none"}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
export function ShopBar({
  account,
  count,
  openBag,
  query = "",
  categories = [],
  pin,
  setPin,
}) {
  const [edit, setEdit] = useState(false);
  return (
    <>
      <div className="announcement">
        Cash on delivery available　 ·　 Pay when your order arrives
      </div>
      <header className="shopbar">
        <Link href="/" className="logo">
          mora<span>✳</span>
        </Link>
        <button className="location" onClick={() => setEdit(!edit)}>
          <Icon name="pin" />
          {pin || "Set PIN code"}
        </button>
        <Search key={query} initial={query}>
          <Icon name="search" />
        </Search>
        <Link href="/account" aria-label="Account">
          <Icon name="user" />
          <span>{account?.name.split(" ")[0] || "Sign in"}</span>
        </Link>
        <Link href="/account#saved" aria-label="Wishlist">
          <Icon name="heart" />
          <span>Wishlist</span>
        </Link>
        <button
          className="basket"
          aria-label={"Bag, " + count + " items"}
          onClick={openBag}
        >
          <Icon name="bag" />
          Bag ({count})
        </button>
      </header>
      {edit && (
        <form
          className="pinform"
          onSubmit={(e) => {
            e.preventDefault();
            const value = e.currentTarget.pin.value;
            localStorage.setItem("pin", value);
            setPin(value);
            setEdit(false);
          }}
        >
          <label>
            Delivery PIN for checkout{" "}
            <input
              required
              name="pin"
              defaultValue={pin}
              pattern="[1-9][0-9]{5}"
              inputMode="numeric"
              placeholder="6 digits"
            />
          </label>
          <button className="add">Save PIN</button>
        </form>
      )}
      <nav className="aisles" aria-label="Browse">
        <Link href="/products">
          <Icon name="grid" />
          All products
        </Link>
        {categories.slice(0, 6).map((c) => (
          <Link key={c} href={"/products?category=" + encodeURIComponent(c)}>
            {c}
          </Link>
        ))}
        <Link href="/products?sort=new">New arrivals</Link>
        <Link href="/account#orders">My orders</Link>
      </nav>
    </>
  );
}
export function Footer() {
  return (
    <footer>
      <Link className="logo" href="/">
        mora<span>✳</span>
      </Link>
      <div>
        Explore<Link href="/products">Shop all</Link>
        <Link href="/products?sort=new">New arrivals</Link>
      </div>
      <div>
        My account<Link href="/account#orders">Orders</Link>
        <Link href="/account#saved">Wishlist</Link>
        <Link href="/account#addresses">Addresses</Link>
      </div>
      <div>
        Shopping with Mora
        <button onClick={() => document.querySelector(".basket").click()}>
          View bag
        </button>
        <small>Cash on delivery</small>
      </div>
    </footer>
  );
}
