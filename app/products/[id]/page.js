import { reviewDigest } from "../../../lib/concierge-model.mjs";
import { boughtTogether } from "../../../lib/discovery.mjs";
import { existsSync } from "node:fs";
import path from "node:path";
import { Suspense, cache } from "react";
import { notFound } from "next/navigation";
import Store from "../../Store";
import { prisma } from "../../../lib/prisma";

const productById = cache(async (id) => {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) notFound();
  const product = await prisma.product.findFirst({
    where: { id: Number(id), published: true },
  });
  if (!product) notFound();
  const filename = product.id + ".glb";
  const modelUrl = existsSync(
    path.join(process.cwd(), "public", "models", filename),
  )
    ? "/models/" + filename
    : null;
  return { ...product, modelUrl };
});

export async function generateMetadata({ params }) {
  const product = await productById((await params).id);
  const url = "/products/" + product.id;
  return {
    alternates: { canonical: url },
    openGraph: { title: product.name, url, images: product.images },
    title: product.name + " | Mora",
    description: [product.brand, product.name, product.category, product.sku]
      .filter(Boolean)
      .join(" · "),
  };
}

async function Detail({ params }) {
  const product = await productById((await params).id);
  const variants = product.variantGroup
    ? await prisma.product.findMany({
        where: { published: true, variantGroup: product.variantGroup },
        select: { id: true, variantName: true },
        orderBy: { pricePaise: "asc" },
        take: 50,
      })
    : [];
  const together = await boughtTogether(prisma, product.id);
  const related = await prisma.product.findMany({
    where: {
      published: true,
      category: product.category,
      id: { not: product.id },
    },
    orderBy: { id: "asc" },
    take: 4,
  });
  const reviews = await prisma.review.findMany({
    where: { productId: product.id, status: "APPROVED" },
    select: { id: true, stars: true, body: true },
    orderBy: { id: "desc" },
    take: 30,
  });
  const root = process.env.APP_ORIGIN || "http://127.0.0.1:3102";
  const url = root + "/products/" + product.id;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        name: product.name,
        sku: product.sku,
        image: product.images,
        description: product.description || product.category,
        offers: {
          "@type": "Offer",
          url,
          priceCurrency: product.currency,
          price: (product.pricePaise / 100).toFixed(2),
          availability:
            "https://schema.org/" +
            (product.stock > 0 && product.inStock ? "InStock" : "OutOfStock"),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: ["Home", "Products", product.name].map((name, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name,
          item: [root, root + "/products", url][i],
        })),
      },
    ],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data).replace(/</g, "\\u003c"),
        }}
      />
      <Store
        selected={product.id}
        catalog={{
          products: [product],
          variants,
          related,
          reviews,
          digest: reviews.length >= 2 ? reviewDigest(reviews) : null,
          together,
        }}
      />
    </>
  );
}

export default function Page({ params }) {
  return (
    <Suspense fallback={<main role="status">Loading product…</main>}>
      <Detail params={params} />
    </Suspense>
  );
}
