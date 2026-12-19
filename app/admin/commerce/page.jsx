import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { currentUser } from "../../../lib/identity";
import { prisma } from "../../../lib/prisma";
import { CircleAdmin } from "../../Circle";
import { enabled } from "../../../lib/circle.mjs";
import { Action } from "../../Commerce";

const day = 86400000;
const dateText = (t) => new Date(t + 19800000).toISOString().slice(0, 10);
const date = (s, f) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? Date.parse(s + "T00:00:00+05:30") || f
    : f;
const money = (n) =>
  "₹" +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

async function Dashboard({ searchParams }) {
  await connection();
  const user = await currentUser(await cookies());
  if (!user?.verifiedAt || user.role !== "ADMIN") notFound();
  const params = await searchParams;
  const today = date(dateText(new Date().getTime()), 0);
  const end = date(params.end, today),
    start = Math.max(
      end - 365 * day,
      Math.min(end, date(params.start, end - 29 * day)),
    );
  const from = new Date(start),
    to = new Date(end + day);
  const [daily, stock, coupons, reviews, customers, top] = await Promise.all([
    prisma.$queryRaw`SELECT to_char("createdAt"+interval '5 hours 30 minutes','YYYY-MM-DD') AS day,
 count(*)::int orders, count("paidAt")::int paid,
 count(*) FILTER (WHERE status='CANCELLED')::int cancelled,
 count(*) FILTER (WHERE status LIKE 'RETURN%' OR status IN ('RESTOCKED','INSPECTED'))::int returns,
 coalesce(sum("totalPaise") FILTER (WHERE "paidAt" IS NOT NULL),0)::float8 gross,
 sum(refunded)::float8 refunds, sum(discount)::float8 discounts
 FROM "Purchase" WHERE "createdAt">=${from} AND "createdAt"<${to} GROUP BY 1 ORDER BY 1 DESC`,
    prisma.product.count({
      where: {
        published: true,
        stock: { lte: prisma.product.fields.lowStockAt },
      },
    }),
    prisma.coupon.findMany({ orderBy: { starts: "desc" }, take: 100 }),
    prisma.review.findMany({
      where: { status: { in: ["PENDING", "REPORTED"] } },
      orderBy: { id: "asc" },
      take: 50,
    }),
    prisma.$queryRaw`SELECT count(*)::int AS buyers, count(*) FILTER (WHERE purchases>1)::int AS repeat FROM (SELECT "userId",count(*) purchases FROM "Purchase" WHERE "userId" IS NOT NULL AND "paidAt" IS NOT NULL AND "totalPaise">refunded AND "createdAt">=${from} AND "createdAt"<${to} GROUP BY "userId") AS accounts`,
    prisma.$queryRaw`SELECT line->>'name' AS name,sum((line->>'quantity')::int)::float8 units FROM "Purchase",jsonb_array_elements(items) line WHERE "createdAt">=${from} AND "createdAt"<${to} AND "paidAt" IS NOT NULL AND refunded<"totalPaise" GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
  ]);
  const [active, count, entries] = await Promise.all([
    enabled(prisma),
    prisma.circleMember.count(),
    prisma.circleEntry.findMany({
      where: { kind: "Adjustment" },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        createdAt: true,
        points: true,
        note: true,
        member: { select: { code: true } },
      },
    }),
  ]);
  const sum = (field) => daily.reduce((n, row) => n + row[field], 0);
  const net = sum("gross") - sum("refunds"),
    paid = sum("paid"),
    orders = sum("orders");
  const stats = {
    "Net collected": money(net),
    "Gross collected": money(sum("gross")),
    Refunds: money(sum("refunds")),
    Orders: orders,
    "Paid share": orders ? ((100 * paid) / orders).toFixed(1) + "%" : "—",
    "Net per paid order": paid ? money(net / paid) : "—",
    "Return cases": sum("returns"),
    Cancelled: sum("cancelled"),
    "Low stock now": stock,
    "Buying accounts": customers[0].buyers,
    "Repeat buyers": customers[0].repeat,
  };
  const csv = [
    "date_IST,orders,paid,cancelled,returns,gross_paise,refunds_paise,discounts_paise",
    ...daily.map((r) =>
      [
        r.day,
        r.orders,
        r.paid,
        r.cancelled,
        r.returns,
        r.gross,
        r.refunds,
        r.discounts,
      ].join(","),
    ),
  ].join("\n");
  return (
    <main className="ops">
      <div className="line">
        <Link href="/admin">← Inventory</Link>
        <Link href="/admin/orders">Orders →</Link>
      </div>
      <h1>Store performance</h1>
      <form className="commerce">
        <label>
          Start
          <input name="start" type="date" defaultValue={dateText(start)} />
        </label>
        <label>
          End
          <input name="end" type="date" defaultValue={dateText(end)} />
        </label>
        <button className="pill">Update</button>
        <a
          download="mora-report.csv"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
        >
          Export daily CSV
        </a>
      </form>
      <p>
        Orders placed in this period · IST · Up to 366 days. Collections reflect
        current payment and refund status. Amounts include discounts. Tax and
        delivery are not tracked separately.
      </p>
      <div className="kpis">
        {Object.entries(stats).map(([label, value]) => (
          <div key={label}>
            {label}
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <h2>Net collections by order date</h2>
      <details open>
        <summary>Daily breakdown · IST</summary>
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Orders</th>
                <th>Collected less refunds</th>
              </tr>
            </thead>
            <tbody>
              {daily.map((r) => (
                <tr key={r.day}>
                  <td>{r.day}</td>
                  <td>{r.orders}</td>
                  <td>
                    {money(r.gross - r.refunds)}
                    <meter
                      min={0}
                      max={Math.max(
                        1,
                        ...daily.map((d) => d.gross - d.refunds),
                      )}
                      value={r.gross - r.refunds}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p>
        Repeat buyers are accounts with multiple paid orders in this period,
        excluding fully refunded orders and guest purchases.
      </p>
      <h2>Top items by units sold</h2>
      {!top.length && <p>No collected orders in this period.</p>}
      {top.map((r) => (
        <div key={r.name}>
          {r.name} · {r.units}
          <meter min="0" max={top[0].units} value={r.units} />
        </div>
      ))}
      <CircleAdmin active={active} count={count} entries={entries} />
      <h2>Promotions</h2>
      <Action action="coupon" label="Create coupon">
        <label>
          Code
          <input name="code" minLength={3} maxLength={24} required />
        </label>
        <label>
          Type
          <select name="type">
            <option value="percent">Percent</option>
            <option value="fixed">Fixed ₹</option>
          </select>
        </label>
        <label>
          Value
          <input type="number" name="value" min=".01" step=".01" required />
        </label>
        <label>
          Minimum ₹
          <input
            type="number"
            name="minimum"
            defaultValue="0"
            min="0"
            step=".01"
            required
          />
        </label>
        <label>
          Redemptions
          <input type="number" name="limit" min="1" required />
        </label>
        <label>
          From (IST)
          <input
            type="date"
            name="starts"
            defaultValue={dateText(today)}
            required
          />
        </label>
        <label>
          Through (IST)
          <input type="date" name="ends" required />
        </label>
      </Action>
      {coupons.map((c) => (
        <article key={c.code} className="line">
          <strong>{c.code}</strong>
          <span>
            {c.percent ? c.value + "%" : money(c.value)} off · minimum{" "}
            {money(c.minimum)} · {c.used}/{c.limit} used · through{" "}
            {dateText(+c.ends)}
          </span>
          <Action
            action="toggle"
            fields={{ code: c.code, active: !c.active }}
            label={c.active ? "Pause" : "Activate"}
          />
        </article>
      ))}
      <h2>Review moderation</h2>
      {!reviews.length && <p>No reviews awaiting moderation.</p>}
      {reviews.map((r) => (
        <article key={r.id}>
          <Link href={"/products/" + r.productId}>Product #{r.productId}</Link>{" "}
          · {r.status} · {r.stars} ★<p>{r.body}</p>
          <div className="line">
            {["APPROVED", "REJECTED"].map((status) => (
              <Action
                key={status}
                action="moderate"
                id={r.id}
                fields={{ status }}
                label={status === "APPROVED" ? "Publish" : "Reject"}
              />
            ))}
          </div>
        </article>
      ))}
    </main>
  );
}
export default function Page(props) {
  return (
    <Suspense fallback="Loading analytics…">
      <Dashboard {...props} />
    </Suspense>
  );
}
