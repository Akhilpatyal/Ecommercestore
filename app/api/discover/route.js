import { catalogQuery } from "../../../lib/catalog.mjs";
import { parseShopping } from "../../../lib/shop-language.mjs";
import { prisma } from "../../../lib/prisma";
import { productIds, suggest, summary } from "../../../lib/discovery.mjs";
export async function GET(req) {
  const params = req.nextUrl.searchParams;
  if (parseShopping((params.get("q") || "").slice(0, 100)).natural) {
    const { query } = catalogQuery(params);
    return Response.json(
      await prisma.product.findMany({ ...query, take: 8, select: summary }),
    );
  }
  if (params.has("q"))
    return Response.json(await suggest(prisma, params.get("q")));
  const ids = productIds(params.get("ids"));
  const items = await prisma.product.findMany({
    where: { published: true, id: { in: ids } },
    select: summary,
  });
  return Response.json(
    ids.map((id) => items.find((p) => p.id === id)).filter(Boolean),
  );
}
