export function productInput(body) {
  if (!body || typeof body !== "object") return null;
  const text = (key) => (typeof body[key] === "string" ? body[key].trim() : "");
  const sku = text("sku"),
    name = text("name"),
    category = text("category"),
    brand = text("brand"),
    description = text("description"),
    reason = text("reason"),
    variantName = text("variantName"),
    variantGroup = text("variantGroup");
  const images = text("images")
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    !name ||
    !category ||
    !sku ||
    !reason ||
    [name, category, sku, brand, variantGroup, variantName].some(
      (x) => x.length > 100,
    ) ||
    description.length > 2000 ||
    reason.length > 250 ||
    !!variantName !== !!variantGroup
  )
    return null;
  if (
    images.length > 6 ||
    images.some(
      (src) =>
        src.length > 1500 ||
        !URL.canParse(src) ||
        new URL(src).protocol !== "https:" ||
        new URL(src).username ||
        new URL(src).password,
    )
  )
    return null;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text("price"))) return null;
  const pricePaise = Math.round(Number(text("price")) * 100);
  if (pricePaise < 1 || pricePaise > 2147483647) return null;
  if (!/^\d{1,7}$/.test(text("stock")) || !/^\d{1,7}$/.test(text("lowStockAt")))
    return null;
  if (typeof body.published !== "boolean" || typeof body.inStock !== "boolean")
    return null;
  const data = {
    name,
    sku,
    category,
    brand: brand || null,
    variantName: variantName || null,
    variantGroup: variantGroup || null,
    description,
    images,
    pricePaise,
    stock: Number(body.stock),
    lowStockAt: Number(body.lowStockAt),
    published: body.published,
    inStock: body.inStock,
  };
  return { data, reason };
}
export function changeRecord(before, product, actorId, reason) {
  const changes = {};
  for (const key of [
    "name",
    "sku",
    "description",
    "images",
    "category",
    "brand",
    "variantName",
    "variantGroup",
    "published",
    "inStock",
    "lowStockAt",
  ]) {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(product[key]))
      changes[key] = [before?.[key] ?? null, product[key]];
  }
  return {
    productId: product.id,
    actorId,
    reason,
    stockDelta: product.stock - (before?.stock ?? 0),
    balance: product.stock,
    pricePaise: product.pricePaise,
    previousPrice: before?.pricePaise ?? null,
    changes,
  };
}
