import Bulk from "./Bulk";
import Editor from "./Editor";
import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { currentUser } from "../../lib/identity";
import { prisma } from "../../lib/prisma";
import Link from "next/link";

async function Dashboard({ searchParams }) {
  await connection();
  const user = await currentUser(await cookies());
  if (!user) redirect("/account");
  if (!user.verifiedAt || !["ADMIN", "CATALOG"].includes(user.role)) notFound();
  const { q, page, low } = await searchParams;
  const term = typeof q === "string" ? q.slice(0, 100) : "";
  const n = /^[1-9]\d{0,4}$/.test(page) ? Number(page) : 1;
  const href = (num) =>
    "/admin?" +
    new URLSearchParams({
      q: term,
      page: String(num),
      low: low === "1" ? "1" : "",
    });
  const where = {
    ...(low === "1"
      ? { stock: { lte: prisma.product.fields.lowStockAt } }
      : {}),
    OR: ["name", "sku"].map((field) => ({
      [field]: { contains: term, mode: "insensitive" },
    })),
  };
  const [products, count] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (n - 1) * 20,
      take: 20,
    }),
    prisma.product.count({ where }),
  ]);
  const history = await prisma.productChange.findMany({
    where: { productId: { in: products.map((p) => p.id) } },
    orderBy: { id: "desc" },
    take: 100,
    select: {
      id: true,
      productId: true,
      reason: true,
      createdAt: true,
      stockDelta: true,
      balance: true,
      pricePaise: true,
    },
  });
  const stats =
    user.role === "ADMIN"
      ? await prisma.purchase.aggregate({
          _sum: { totalPaise: true },
          _count: true,
        })
      : null;
  return (
    <main className="workspace">
      <aside>
        <Link className="logo" href="/">
          mora
        </Link>
        <p>Store operations</p>
        {user.role === "ADMIN" && <Link href="/admin/orders">Orders</Link>}
        {user.role === "ADMIN" && (
          <Link href="/admin/commerce">Analytics & promotions</Link>
        )}
        <Link href="/account">My account</Link>
      </aside>
      <section>
        <div className="line">
          <h1>Inventory</h1>
          <Editor />
        </div>
        {stats && (
          <p>
            Orders placed · {stats._count}　 Order value · ₹
            {(stats._sum.totalPaise || 0) / 100}
          </p>
        )}
        <Bulk />
        <form className="inlineform">
          <input aria-label="Product or SKU" name="q" defaultValue={term} />
          <label>
            <input
              type="checkbox"
              name="low"
              value="1"
              defaultChecked={low === "1"}
            />{" "}
            Low stock
          </label>
          <button className="pill">Search</button>
        </form>
        <div className="tablebox">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th>Stock</th>
                <th>Visible</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>{p.sku}</td>
                  <td>{p.name}</td>
                  <td>
                    {p.stock <= p.lowStockAt ? (
                      <strong className="low">{p.stock} · Low</strong>
                    ) : (
                      p.stock
                    )}
                  </td>
                  <td>{p.published ? "Yes" : "No"}</td>
                  <td>
                    <Editor
                      key={p.revision}
                      product={p}
                      history={history
                        .filter((h) => h.productId === p.id)
                        .slice(0, 8)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="line">
          {n > 1 && <Link href={href(n - 1)}>← Previous</Link>}
          <p>{count} products</p>
          {n * 20 < count && <Link href={href(n + 1)}>Next →</Link>}
        </div>
      </section>
    </main>
  );
}
export default function Admin(props) {
  return (
    <Suspense fallback="Loading…">
      <Dashboard {...props} />
    </Suspense>
  );
}
