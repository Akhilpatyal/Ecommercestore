import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { productInput, changeRecord } from "./inventory.mjs";

export const columns = [
  "sku",
  "name",
  "category",
  "brand",
  "price",
  "stock",
  "lowStockAt",
  "inStock",
  "published",
  "variantGroup",
  "variantName",
  "description",
  "images",
  "revision",
];
export function exportRows(products) {
  return stringify(
    products.map((p) => ({
      ...p,
      images: p.images.join("\n"),
      price: (p.pricePaise / 100).toFixed(2),
      published: String(p.published),
      inStock: String(p.inStock),
    })),
    { columns, header: true, escape_formulas: true, bom: true },
  );
}
export function readRows(text) {
  const [header, ...rows] = parse(text, {
    bom: true,
    skip_empty_lines: true,
    max_record_size: 20000,
  });
  if (
    header?.join("|") !== columns.join("|") ||
    !rows.length ||
    rows.length > 100
  )
    throw Error("Use the template columns in order with 1–100 products.");
  const seen = new Set();
  return rows.map((values, index) => {
    const raw = Object.fromEntries(columns.map((key, i) => [key, values[i]]));
    const row = index + 2;
    if (
      !["true", "false"].includes(raw.inStock) ||
      !["true", "false"].includes(raw.published) ||
      !/^\d*$/.test(raw.revision)
    )
      throw Error("Check visibility, sale flag or revision on row " + row);
    const input = productInput({
      ...raw,
      inStock: raw.inStock === "true",
      published: raw.published === "true",
      reason: "CSV import",
    });
    if (
      !input ||
      seen.has(input.data.sku) ||
      values.some((v) => /^['=+@\-\t\r]/.test(v))
    )
      throw Error(
        "Invalid or duplicate product on row " +
          row +
          ". Check SKU, price and spreadsheet formulas.",
      );
    seen.add(input.data.sku);
    return { data: input.data, revision: raw.revision, row };
  });
}
export async function bulk(tx, rows, actor, commit) {
  const changes = [];
  for (const { data, revision, row } of rows) {
    const before = await tx.product.findUnique({ where: { sku: data.sku } });
    if (
      (before &&
        (before.currency !== "INR" || String(before.revision) !== revision)) ||
      (!before && revision !== "")
    )
      throw Error(
        "SKU or revision mismatch on row " +
          row +
          ". Export current inventory first.",
      );
    if (
      data.variantGroup &&
      (await tx.product.findFirst({
        where: {
          variantGroup: data.variantGroup,
          variantName: data.variantName,
          sku: { not: data.sku },
        },
      }))
    )
      throw Error("Variant already exists on row " + row);
    if (
      changes.some(
        (c) =>
          data.variantGroup &&
          c.group === data.variantGroup &&
          c.variant === data.variantName,
      )
    )
      throw Error("Duplicate variant on row " + row);
    changes.push({
      sku: data.sku,
      kind: before ? "Update" : "Create",
      stock: data.stock,
      price: data.pricePaise / 100,
      published: data.published,
      group: data.variantGroup,
      variant: data.variantName,
    });
    if (commit) {
      const product = before
        ? await tx.product.update({
            where: { id: before.id, revision: before.revision },
            data: { ...data, revision: { increment: 1 } },
          })
        : await tx.product.create({ data: { ...data, currency: "INR" } });
      await tx.productChange.create({
        data: changeRecord(before, product, actor, "CSV import"),
      });
    }
  }
  return changes;
}
