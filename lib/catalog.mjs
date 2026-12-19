import { smartParams } from "./shop-language.mjs";
import { suggest } from "./discovery.mjs";
const PAGE_SIZE = 12;
const integer = (text, fallback, max) =>
  /^\d+$/.test(text) && Number(text) <= max ? Number(text) : fallback;

export function catalogQuery(params) {
  params=smartParams(params);
  const read = (key) => (params.get(key) || "").trim().slice(0, 100);
  const q = read("q");
  const category = read("category");
  const brand = read("brand");
  const rating = integer(read("rating"), 0, 5);
  const available = read("available") === "1";
  const page = integer(read("page"), 1, 10000) || 1;
  const sort = ["asc", "desc", "new"].includes(read("sort"))
    ? read("sort")
    : "";
  const where = { published: true };
  if (q) {
    const contains = q.replace(/[\\%_]/g, "\\$&");
    where.OR = ["name", "category", "sku"].map((key) => ({
      [key]: { contains, mode: "insensitive" },
    }));
  }
  if (category) where.category = category;
  if (brand) where.brand = brand;
  if (rating) where.rating = { gte: rating };
  if (available)
    Object.assign(where, { stock: { gt: 0 }, inStock: true, currency: "INR" });
  const prices = {};
  for (const [key, op] of [
    ["min", "gte"],
    ["max", "lte"],
  ]) {
    const value = read(key);
    if (/^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 21474836.47)
      prices[op] = Math.round(Number(value) * 100);
  }
  if (Object.keys(prices).length)
    Object.assign(where, { pricePaise: prices, currency: "INR" });
  const orderBy = [{ id: "asc" }];
  if (sort)
    orderBy.unshift(
      sort === "new" ? { createdAt: "desc" } : { pricePaise: sort },
    );
  return {
    filters: {
      q,
      category,
      brand,
      rating,
      available,
      sort,
      min: prices.gte == null ? "" : prices.gte / 100,
      max: prices.lte == null ? "" : prices.lte / 100,
    },
    page,
    query: { where, orderBy, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE },
  };
}

export async function browse(db, params) {
  const { filters, page, query } = catalogQuery(params);
  const facets = (field) =>
    db.product
      .groupBy({
        by: [field],
        where: { published: true },
        orderBy: { [field]: "asc" },
        take: 100,
      })
      .then((rows) => rows.map((row) => row[field]).filter(Boolean));
  let [products, total, categories, brands, price] = await Promise.all([
    db.product.findMany(query),
    db.product.count({ where: query.where }),
    facets("category"),
    facets("brand"),
    db.product.aggregate({
      where: { published: true, currency: "INR" },
      _max: { pricePaise: true },
    }),
  ]);
  let corrected = false;
  if (filters.q && !total) {
    const ids = (await suggest(db, filters.q)).map((p) => p.id);
    if (ids.length) {
      const where = { ...query.where, id: { in: ids } };
      delete where.OR;
      [products, total] = await Promise.all([
        db.product.findMany({ ...query, where }),
        db.product.count({ where }),
      ]);
      corrected = total > 0;
    }
  }
  return {
    corrected,
    ceiling: Math.ceil((price._max.pricePaise || 100) / 100),
    products,
    total,
    categories,
    brands,
    filters,
    page,
    pages: Math.ceil(total / PAGE_SIZE),
  };
}
