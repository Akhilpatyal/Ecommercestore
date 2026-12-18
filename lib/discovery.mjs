export const summary = {
  id: true,
  name: true,
  category: true,
  pricePaise: true,
  currency: true,
  stock: true,
  inStock: true,
  sku: true,
  brand: true,
  rating: true,
  variantName: true,
  description: true,
};
export const productIds = (s) =>
  Array.from(
    new Set(
      (s || "")
        .split(",")
        .filter((id) => /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647)
        .map(Number),
    ),
  ).slice(0, 8);
export async function suggest(db, input) {
  const q = input.trim().slice(0, 80).toLowerCase();
  if (!q) return [];
  const like = "%" + q.replace(/[\\_%]/g, "\\$&") + "%";
  const rows =
    await db.$queryRaw`SELECT id,name,sku,"variantName","pricePaise",currency,
 lower(name || ' ' || category || ' ' || sku || ' ' || coalesce(brand,'')) LIKE ${like} AS exact
 FROM "Product" WHERE published AND (
 lower(name || ' ' || category || ' ' || sku || ' ' || coalesce(brand,'')) LIKE ${like}
 OR (length(${q}::text)>=3 AND lower(name || ' ' || category || ' ' || sku || ' ' || coalesce(brand,'')) %> ${q}::text)
 OR (length(${q}::text)>=3 AND lower(name) % ${q}::text))
 ORDER BY exact DESC, greatest(similarity(lower(name),${q}),similarity(lower(sku),${q})) DESC,id LIMIT 8`;
  return rows;
}
export async function boughtTogether(db, id) {
  const rows =
    await db.$queryRaw`WITH history AS (SELECT items FROM "Purchase" WHERE "paidAt" IS NOT NULL AND refunded=0 AND status='DELIVERED' AND items @> jsonb_build_array(jsonb_build_object('productId',${id}::int)) ORDER BY "createdAt" DESC LIMIT 1000)
 SELECT p.id,p.name,p."variantName",p."pricePaise",p.currency
 FROM history h CROSS JOIN LATERAL jsonb_array_elements(h.items) line JOIN "Product" p ON p.id=(line->>'productId')::int
 WHERE p.id<>${id} AND p.published AND p.stock>0 AND p."inStock"
 GROUP BY p.id HAVING count(*)>=2 ORDER BY count(*) DESC,p.id LIMIT 3`;
  return rows;
}
