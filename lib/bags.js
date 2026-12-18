const guestId = (cookies) =>
  cookies.get("cart_id")?.value || cookies.get("cart_Id")?.value;
export async function bagId(db, user, cookies) {
  const id = guestId(cookies);
  if (!user && !id) return null;
  const bag = await db.cart.findFirst({
    where: user ? { userId: user.id } : { id, userId: null },
    select: { id: true },
  });
  return bag?.id ?? null;
}
export async function mergeGuest(tx, userId, cookies) {
  const id = guestId(cookies);
  if (!id) return;
  const guest = await tx.cart.findFirst({
    where: { id, userId: null },
    include: { items: { include: { product: true } } },
  });
  if (!guest) return;
  const bag = await tx.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
    include: { items: true },
  });
  for (const item of guest.items) {
    const p = item.product;
    if (!p.published || !p.inStock || p.stock < 1 || p.currency !== "INR")
      continue;
    const existing = bag.items.find((i) => i.productId === p.id);
    const quantity = Math.min(
      (existing?.quantity || 0) + item.quantity,
      p.stock,
    );
    if (existing)
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity },
      });
    else
      await tx.cartItem.create({
        data: { cartId: bag.id, productId: p.id, quantity },
      });
  }
  await tx.cart.deleteMany({ where: { id, userId: null } });
}
