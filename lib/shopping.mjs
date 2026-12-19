import { check } from "./commerce.mjs";

export async function planAdditions(tx, owner, body, rows) {
  let additions;
  if (body.action === "reorder") {
    check(
      owner && typeof body.orderId === "string" && body.orderId.length <= 64,
      "Order unavailable.",
    );
    const order = await tx.purchase.findFirst({
      where: { id: body.orderId, userId: owner.id },
      select: { items: true },
    });
    check(
      Array.isArray(order?.items) && order.items.length,
      "Order unavailable.",
    );
    additions = order.items;
  } else {
    check(
      body.action === "bundle" &&
        Array.isArray(body.lines) &&
        body.lines.length >= 2 &&
        body.lines.length <= 4,
      "Select two to four products.",
    );
    additions = body.lines.map((line) => ({
      productId: line?.productId,
      pricePaise: line?.pricePaise,
      quantity: 1,
    }));
  }
  const ids = additions.map((line) => line.productId);
  check(
    ids.every((id) => Number.isInteger(id) && id > 0 && id <= 2147483647) &&
      new Set(ids).size === ids.length,
    "Invalid selection.",
  );
  const products = await tx.product.findMany({
    where: { id: { in: ids }, published: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const existing = new Map(rows.map((row) => [row.productId, row.quantity]));
  let total = rows.reduce(
    (sum, r) => sum + r.quantity * r.product.pricePaise,
    0,
  );
  const plan = additions.map(({ productId, quantity, pricePaise }) => {
    const p = byId.get(productId);
    check(
      p &&
        p.inStock &&
        p.currency === "INR" &&
        Number.isInteger(quantity) &&
        quantity > 0,
      "An item is unavailable. Your bag is unchanged.",
    );
    const next = quantity + (existing.get(productId) || 0);
    check(
      next <= p.stock,
      "Insufficient stock for " +
        p.name +
        " including items already in your bag.",
    );
    if (body.action === "bundle")
      check(
        p.pricePaise === pricePaise,
        "The bundle price changed. Refresh to see the new total.",
      );
    total += quantity * p.pricePaise;
    return { productId, quantity: next };
  });
  check(total > 0 && total <= 2147483647, "Bag total out of range.");
  return plan;
}

export async function saveForLater(tx, owner, id, body) {
  check(
    owner && id && Number.isInteger(body.productId),
    "Sign in to save an item.",
  );
  const line = await tx.cartItem.findUnique({
    where: { cartId_productId: { cartId: id, productId: body.productId } },
    include: { product: true },
  });
  check(
    line?.product.published && line.quantity === body.quantity,
    "Your bag changed. Refresh to try again.",
  );
  const user = await tx.user.findUnique({
    where: { id: owner.id },
    select: { saved: true },
  });
  const saved = [...new Set([...user.saved, body.productId])];
  check(saved.length <= 100, "Your wishlist is full. Remove a product first.");
  await tx.user.update({ where: { id: owner.id }, data: { saved } });
  await tx.cartItem.delete({ where: { id: line.id } });
  return saved;
}
