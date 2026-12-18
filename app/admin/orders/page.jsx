import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { currentUser } from "../../../lib/identity";
import { prisma } from "../../../lib/prisma";
import { stages as regular } from "../../../lib/stages.mjs";
import { Action, OrderTools } from "../../Commerce";
import Advance from "./Advance";
const stages = [
  ...regular,
  "AWAITING_PAYMENT",
  "CANCELLED",
  "CANCEL_REQUESTED",
  "RETURN_REQUESTED",
  "RETURN_APPROVED",
  "RETURN_REJECTED",
  "RETURN_RECEIVED",
  "RESTOCKED",
  "INSPECTED",
];
async function Orders({ searchParams }) {
  await connection();
  const user = await currentUser(await cookies());
  if (!user?.verifiedAt || user.role !== "ADMIN") notFound();
  const { q, status, page } = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const n = /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1;
  const filter = stages.includes(status) ? status : "";
  const href = (i) =>
    "/admin/orders?" +
    new URLSearchParams({ q: term, status: filter, page: String(i) });
  const orders = await prisma.purchase.findMany({
    where: {
      status: filter || undefined,
      OR: ["id", "customer"].map((field) => ({
        [field]: { contains: term, mode: "insensitive" },
      })),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (n - 1) * 20,
    take: 21,
    include: { history: { orderBy: { id: "asc" } } },
  });
  const bookings = await prisma.commerceEvent.findMany({
    where: { id: { in: orders.map((o) => "shipping-" + o.id) } },
  });
  return (
    <main className="workspace">
      <aside>
        <Link className="logo" href="/">
          mora
        </Link>
        <Link href="/admin">Inventory</Link>
        <Link href="/account">Account</Link>
      </aside>
      <section>
        <h1>Orders</h1>
        <form className="inlineform">
          <input
            name="q"
            aria-label="Order or name"
            placeholder="Order ID or name"
            defaultValue={term}
          />
          <select name="status" aria-label="Status" defaultValue={filter}>
            <option value="">All stages</option>
            {stages.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <button className="add">Search</button>
        </form>
        {!orders.length && <p>No matching orders.</p>}
        {orders.slice(0, 20).map((o) => (
          <details key={o.id}>
            <summary>
              {o.customer} · ₹{o.totalPaise / 100} ·{" "}
              {o.status.replaceAll("_", " ")} ·{" "}
              {o.paidAt ? "Paid" : o.method === "COD" ? "COD due" : "Online"}
            </summary>
            <p>
              {o.id} ·{" "}
              {o.createdAt.toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              })}{" "}
              IST
            </p>
            <p>
              {o.address} · {o.phone}
            </p>
            {o.items.map((i) => (
              <p key={i.productId}>
                {i.quantity} × {i.name} · {i.sku} · ₹
                {(i.quantity * i.pricePaise) / 100}
              </p>
            ))}
            <ol>
              {o.history.map((h) => (
                <li key={h.id}>
                  {h.status.replaceAll("_", " ")} ·{" "}
                  {h.createdAt.toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  IST
                </li>
              ))}
            </ol>
            <OrderTools order={o} admin />
            {bookings.find((b) => b.orderId === o.id) ? (
              <p>
                Shiprocket · {bookings.find((b) => b.orderId === o.id).kind}
              </p>
            ) : o.status === "PACKED" &&
              process.env.SHIPROCKET_CREATE === "true" ? (
              <Action
                action="shiprocket"
                id={o.id}
                label="Submit to Shiprocket"
                confirm
              >
                {[
                  "city",
                  "state",
                  "pin",
                  "length",
                  "breadth",
                  "height",
                  "weight",
                ].map((k) => (
                  <input
                    key={k}
                    name={k}
                    aria-label={k}
                    required
                    placeholder={
                      k +
                      (k === "weight"
                        ? " (kg)"
                        : ["length", "breadth", "height"].includes(k)
                          ? " (cm)"
                          : "")
                    }
                  />
                ))}
                <label>
                  <input type="checkbox" required name="confirmed" /> Confirm
                  shipment details and share the delivery address with
                  Shiprocket
                </label>
              </Action>
            ) : null}
            {regular.includes(o.status) && (
              <Advance
                key={o.status}
                id={o.id}
                status={o.status}
                paid={!!o.paidAt}
                amount={o.totalPaise}
              />
            )}
          </details>
        ))}
        <div className="line">
          {n > 1 && <Link href={href(n - 1)}>Previous</Link>}
          {orders.length > 20 && <Link href={href(n + 1)}>Next</Link>}
        </div>
      </section>
    </main>
  );
}
export default function Page(props) {
  return (
    <Suspense fallback="Loading orders…">
      <Orders {...props} />
    </Suspense>
  );
}
