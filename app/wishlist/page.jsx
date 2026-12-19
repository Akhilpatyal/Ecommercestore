import { Suspense } from "react";
import Store from "../Store";
import { prisma } from "../../lib/prisma";
export const metadata = {
  title: "Shared wishlist | Mora",
  robots: { index: false, follow: false },
};
async function List({ searchParams }) {
  const { items } = await searchParams;
  const ids =
    typeof items === "string"
      ? [
          ...new Set(
            items
              .split(",")
              .slice(0, 100)
              .filter(
                (id) => /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647,
              )
              .map(Number),
          ),
        ]
      : [];
  const available = await prisma.product.findMany({
    where: { id: { in: ids }, published: true },
  });
  const products = ids
    .map((id) => available.find((p) => p.id === id))
    .filter(Boolean);
  return (
    <Store
      selected={0}
      catalog={{
        shared: true,
        products,
        missing: ids.length - products.length,
      }}
    />
  );
}
export default function Shared({ searchParams }) {
  return (
    <Suspense fallback={<main role="status">Loading wishlist…</main>}>
      <List searchParams={searchParams} />
    </Suspense>
  );
}
