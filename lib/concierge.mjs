import { classify, reviewDigest } from "./concierge-model.mjs";
import { parseShopping } from "./shop-language.mjs";
import { suggest } from "./discovery.mjs";

const select = {
  id: true,
  name: true,
  variantName: true,
  category: true,
  brand: true,
  tags: true,
  pricePaise: true,
  inStock: true,
  stock: true,
  currency: true,
  rating: true,
};
const label = (p) => [p.name, p.variantName].filter(Boolean).join(" · ");
const sale = {
  published: true,
  currency: "INR",
  inStock: true,
  stock: { gt: 0 },
};
const safeId = (id) => Number.isInteger(id) && id > 0 && id <= 2147483647;
const matches = (q) =>
  ["name", "variantName", "category", "sku", "brand", "description"].map(
    (field) => ({
      [field]: { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" },
    }),
  );
const card = (p) => ({
  id: p.id,
  name: label(p),
  pricePaise: p.pricePaise,
  rating: p.rating,
});
const similar = (p, source) =>
  Number(p.category === source.category) +
  2 * Number(Boolean(p.brand) && source.brand === p.brand) +
  p.tags.filter((t) => source.tags.includes(t)).length * 3;
const reply = (text, products = [], focus = products[0]?.id) => ({
  text,
  products: products.map(card),
  focus,
});
export async function answer(db, { message, focus, recent = [], cloud }) {
  const intent = cloud?.intent || classify(message);
  const q = parseShopping(message);
  if (q.max == null && cloud?.max != null) q.max = cloud.max;
  const products = (where, orderBy = [{ id: "asc" }], take = 8) =>
    db.product.findMany({ where, select, orderBy, take });
  const ref = safeId(focus)
    ? await db.product.findFirst({
        where: { id: focus, published: true },
        select,
      })
    : null;
  const cheaper = /\b(cheaper|less expensive)\b/i.test(message);
  const reviews =
    intent === "reviews" || /\b(reviews?|feedback)\b/i.test(message);
  const personal =
    intent === "personal" || /\b(for me|my picks)\b/i.test(message);
  const alternatives =
    cheaper ||
    intent === "similar" ||
    /\b(alternatives?|similar)\b/i.test(message);
  if (
    intent === "help" &&
    /^(hello|hi|hey|help|what can you do|how does this work)[!?. ]*$/i.test(
      message,
    )
  )
    return reply(
      "I can find products by price, suggest alternatives and summarize verified reviews. Try “coffee under ₹500”.",
      [],
      ref?.id,
    );
  let term = q.q
    .replace(
      /\b(alternatives?|similar|cheaper|less expensive|instead|other|another|this|one|it|else|than|review[s]?|customer|feedback|summarize|summary|about|did|do|buyers?|people|think|say|how|rated|ratings?|top|picks|browse|pantry|personalized|suggestions|based|on|recent|views?|saved|wishlist|favorites|history|more|recommendations|cost|price|does|much|tell|compare)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (cloud) term = cloud.term;
  if (/^(?:gifts?|gift ideas?|a present)$/i.test(term)) term = "";
  const sources =
    Array.isArray(recent) && personal
      ? await products(
          { published: true, id: { in: recent.filter(safeId).slice(0, 12) } },
          undefined,
          12,
        )
      : [];
  let anchor = ref;
  let named = [];
  let namedFilter;
  if (term) {
    namedFilter = { OR: matches(term) };
    named = await products({ published: true, ...namedFilter });
    if (!named.length) {
      const ids = (await suggest(db, term)).map((p) => p.id);
      if (ids.length) {
        namedFilter = { id: { in: ids } };
        named = await products({ published: true, ...namedFilter });
      }
    }
    if (!named.length)
      return reply(
        "I couldn’t find that in the catalog. Try a product name, category or price range.",
      );
    anchor =
      named.find((p) => p.name.toLowerCase() === term.toLowerCase()) ||
      named[0];
  }
  if (reviews) {
    if (!anchor)
      return reply("Which product should I check? Try “tea reviews”.");
    const rows = await db.review.findMany({
      where: { productId: anchor.id, status: "APPROVED" },
      orderBy: { id: "desc" },
      select: { stars: true, body: true },
      take: 30,
    });
    return reply(
      label(anchor) +
        " · " +
        (reviewDigest(rows) || "No published reviews yet."),
      [],
      anchor.id,
    );
  }
  const price = {};
  if (q.min != null) price.gte = q.min;
  if (q.max != null) price.lte = q.max;
  if (cheaper && anchor)
    price.lte = Math.min(price.lte ?? Infinity, anchor.pricePaise - 1);
  if (
    (price.gte ?? 0) > (price.lte ?? 2147483647) ||
    (price.lte ?? 0) > 2147483647
  )
    return reply("Please check your budget and try again.", [], anchor?.id);
  const where = { ...sale };
  if (Object.keys(price).length) where.pricePaise = price;
  if (q.rating) where.rating = { gte: q.rating };
  let intro = "Here are some in-stock picks.";
  const order =
    q.sort === "new"
      ? { createdAt: "desc" }
      : q.sort || cheaper
        ? { pricePaise: q.sort === "desc" ? "desc" : "asc" }
        : { rating: { sort: "desc", nulls: "last" } };
  const lookup = () => products(where, [order, { id: "asc" }], 30);
  let seeds = [];
  if (alternatives) {
    if (!anchor) return reply("Which product should I find alternatives for?");
    seeds = [anchor];
    intro =
      (cheaper ? "Lower-priced alternatives to " : "Alternatives to ") +
      label(anchor) +
      ".";
  } else if (personal && !term && sources.length) {
    seeds = sources;
    intro = "Based on your saved or recently viewed items.";
  } else if (named.length) {
    Object.assign(where, namedFilter);
    intro = "Here’s what matches your search.";
  } else if (personal)
    intro =
      "I don’t have any viewing or wishlist signals yet. Here are some in-stock picks.";
  else if (
    !cloud &&
    !q.natural &&
    !/^(show products|browse|top picks|what is available|recommend something)[?.! ]*$/i.test(
      message,
    )
  )
    return reply(
      "Try a product name, a budget, or ask me for an alternative.",
      [],
      ref?.id,
    );
  let rows = [];
  if (!seeds.length) {
    rows = await lookup();
    if (!rows.length && named.length) {
      seeds = [anchor];
      intro =
        "No available match for " +
        label(anchor) +
        ". Here are other options in the same category.";
    }
  }
  if (seeds.length) {
    delete where.OR;
    where.id = { notIn: seeds.map((p) => p.id) };
    where.category = { in: seeds.map((p) => p.category) };
    rows = await lookup();
    if (!q.sort && !cheaper) {
      const score = (p) => Math.max(...seeds.map((s) => similar(p, s)));
      rows.sort((a, b) => score(b) - score(a));
    }
    if (!rows.length && personal && !alternatives) {
      delete where.category;
      delete where.id;
      rows = await lookup();
      intro = "No new matches from your history. Here are available picks.";
    }
  }
  if (!rows.length)
    return reply(
      "No in-stock options match those limits. Try a different budget or product.",
      [],
      anchor?.id,
    );
  return reply(intro, rows.slice(0, 3));
}
