import { currentUser } from "../../../../lib/identity";
import { prisma } from "../../../../lib/prisma";
import { productInput, changeRecord } from "../../../../lib/inventory.mjs";
const error = (message, status = 400) =>
  Response.json({ error: message }, { status });
export async function POST(req) {
  const origin =
    process.env.APP_ORIGIN ||
    req.nextUrl.protocol + "//" + req.headers.get("host");
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return error("Invalid request", 403);
  const actor = await currentUser(req.cookies);
  if (!actor?.verifiedAt || !["ADMIN", "CATALOG"].includes(actor.role))
    return error("Access denied", 403);
  const body = await req.json().catch(() => null);
  const input = productInput(body);
  if (!input)
    return error(
      "Check all fields. Use HTTPS images and supply both variant fields together.",
    );
  const { id, revision } = body;
  if (
    id !== undefined &&
    (!Number.isInteger(id) ||
      id < 1 ||
      id > 2147483647 ||
      !Number.isInteger(revision))
  )
    return error("Invalid product or revision");
  const { data, reason } = input;
  try {
    return await prisma.$transaction(
      async (tx) => {
        const before = id
          ? await tx.product.findUnique({ where: { id } })
          : null;
        if (id && !before) return error("Product no longer available", 404);
        if (before && before.currency !== "INR")
          return error("Only INR products can be edited here.");
        if (before && before.sku !== data.sku)
          return error("SKU cannot be changed");
        if (
          data.variantGroup &&
          (await tx.product.findFirst({
            where: {
              variantGroup: data.variantGroup,
              variantName: data.variantName,
              ...(id ? { id: { not: id } } : {}),
            },
          }))
        )
          return error("That variant already exists.", 409);
        const product = id
          ? await tx.product.update({
              where: { id, revision },
              data: { ...data, revision: { increment: 1 } },
            })
          : await tx.product.create({ data: { ...data, currency: "INR" } });
        await tx.productChange.create({
          data: changeRecord(before, product, actor.id, reason),
        });
        return Response.json({ id: product.id });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e) {
    if (e.code === "P2002") return error("That SKU already exists.", 409);
    if (["P2025", "P2034"].includes(e.code))
      return error("Inventory changed. Reload before saving.", 409);
    return error("Could not save changes.", 500);
  }
}
