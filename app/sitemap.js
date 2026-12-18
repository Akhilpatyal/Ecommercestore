import { prisma } from "../lib/prisma";
import { connection } from "next/server";
export default async function sitemap() {
  await connection();
  const root = process.env.APP_ORIGIN || "http://127.0.0.1:3102";
  const products = await prisma.product.findMany({
    where: { published: true },
    select: { id: true, updatedAt: true },
    take: 49998,
    orderBy: { id: "asc" },
  });
  return [
    { url: root },
    { url: root + "/products" },
    ...products.map((p) => ({
      url: root + "/products/" + p.id,
      lastModified: p.updatedAt,
    })),
  ];
}
