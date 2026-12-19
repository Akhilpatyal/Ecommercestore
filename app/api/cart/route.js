import { balance, enabled, rewardSaving } from "../../../lib/circle.mjs";
import { planAdditions, saveForLater } from "../../../lib/shopping.mjs";
import { limited } from "../../../lib/limits";
import { discount, ready, Invalid } from "../../../lib/commerce.mjs";
import { bagId } from "../../../lib/bags";
import { after } from "next/server";
import { mailConfig } from "../../../lib/mail.mjs";
import {
  queueOrderMail,
  deliverDue,
  validRecipient,
} from "../../../lib/order-mail.mjs";
import { currentUser } from "../../../lib/identity";
import { NextResponse } from "next/server";
import { prisma } from "../../../lib/prisma";

const failure = (error, status = 400) =>
  NextResponse.json({ error }, { status });
const load = (tx, id) =>
  id
    ? tx.cartItem.findMany({
        where: { cartId: id },
        include: { product: true },
        orderBy: { id: "asc" },
      })
    : [];
const snapshot = (rows) =>
  rows.map(({ productId, quantity, product }) => ({
    productId,
    quantity,
    name: [product.name, product.variantName].filter(Boolean).join(" · "),
    sku: product.sku,
    pricePaise: product.pricePaise,
    currency: product.currency,
  }));

export async function GET(req) {
  const owner = await currentUser(req.cookies);
  const circlePoints =
    owner?.verifiedAt && owner.role === "CUSTOMER" && (await enabled(prisma))
      ? Math.max(0, (await balance(prisma, owner.id)).points)
      : 0;
  return NextResponse.json({
    items: snapshot(
      await load(prisma, await bagId(prisma, owner, req.cookies)),
    ),
    emailEnabled: Boolean(mailConfig(process.env)),
    circlePoints,
    online: ready(),
  });
}

// Prisma P2034 means the entire serializable transaction was rolled back.
async function commitCart(work, options) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(work, options);
    } catch (error) {
      const code =
        error.cause?.originalCode ??
        error.meta?.driverAdapterError?.cause?.originalCode;
      if (
        (error.code !== "P2034" && !["40001", "40P01"].includes(code)) ||
        attempt >= 3
      )
        throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

export async function POST(req) {
  const origin = req.headers.get("origin");
  if (
    origin &&
    origin !==
      (process.env.APP_ORIGIN ||
        req.nextUrl.protocol + "//" + req.headers.get("host"))
  )
    return failure("Invalid origin", 403);
  if (await limited(req, "bag", 240)) return failure("Try again shortly.", 429);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return failure("Expected JSON");
  const body = await req.json().catch(() => null);
  if (!body) return failure("Invalid request");
  const owner = await currentUser(req.cookies);
  try {
    const config = mailConfig(process.env);
    const receiptEmail =
      body.checkout && config
        ? owner?.verifiedAt && validRecipient(owner.email)
          ? owner.email
          : (body.receiptEmail ?? "")
        : "";
    if (receiptEmail !== "" && !validRecipient(receiptEmail))
      return failure("Enter a valid email address or leave it blank.");
    async function respond(tx, id, item) {
      const response = NextResponse.json({
        items: snapshot(await load(tx, id)),
        item,
      });
      if (!owner)
        response.cookies.set("cart_id", id, {
          httpOnly: true,
          sameSite: "lax",
          secure: req.nextUrl.protocol === "https:",
          path: "/",
          maxAge: 2592000,
        });
      return response;
    }
    const response = await commitCart(
      async (tx) => {
        let id = await bagId(tx, owner, req.cookies);
        if (body.quote || body.checkout) {
          const { customer, phone, address } = body;
          if (
            !body.quote &&
            (![customer, phone, address].every(
              (v) => typeof v === "string" && v.trim() && v.length <= 500,
            ) ||
              !/^[0-9]{10}$/.test(phone) ||
              address.trim().length < 10)
          )
            return failure("Check your delivery details.");
          const rows = await load(tx, id);
          const items = snapshot(rows);
          if (
            !rows.length ||
            JSON.stringify(items) !== JSON.stringify(body.items)
          )
            return failure("Your bag changed. Refresh before ordering.", 409);
          const subtotal = items.reduce(
            (sum, i) => sum + i.quantity * i.pricePaise,
            0,
          );
          if (subtotal < 1 || subtotal > 2147483647)
            return failure("Order total out of range");
          const coupon =
            typeof body.coupon === "string"
              ? body.coupon.trim().toUpperCase()
              : "";
          const pointsSaving = await rewardSaving(
            tx,
            owner,
            body.points,
            subtotal,
            coupon,
          );
          const saving = coupon
            ? discount(
                await tx.coupon.findUnique({ where: { code: coupon } }),
                subtotal,
              )
            : pointsSaving;
          const totalPaise = subtotal - saving;
          if (body.quote)
            return NextResponse.json({
              coupon,
              saving,
              totalPaise,
              ...(pointsSaving ? { points: body.points } : {}),
            });
          if ((coupon || pointsSaving) && body.expected !== totalPaise)
            return failure("Reapply your discount before checkout.", 409);
          const online = body.method === "ONLINE";
          if (online && (!owner?.verifiedAt || !ready()))
            return failure("Sign in with verified email to pay online.");
          if (coupon)
            await tx.coupon.update({
              where: { code: coupon },
              data: { used: { increment: 1 } },
            });
          for (const { productId, quantity } of rows) {
            const result = await tx.product.updateMany({
              where: {
                id: productId,
                published: true,
                inStock: true,
                currency: "INR",
                stock: { gte: quantity },
              },
              data: {
                stock: { decrement: quantity },
                revision: { increment: 1 },
              },
            });
            if (!result.count) throw new Error("Stock changed");
          }

          const order = await tx.purchase.create({
            data: {
              userId: owner?.id,
              method: online ? "ONLINE" : "COD",
              status: online ? "AWAITING_PAYMENT" : "PLACED",
              coupon: coupon || null,
              discount: saving,
              receiptEmail: receiptEmail || null,
              customer,
              phone,
              address,
              items,
              totalPaise,
            },
          });
          if (pointsSaving)
            await tx.circleEntry.create({
              data: {
                id: "redeem:" + order.id,
                orderId: order.id,
                memberId: owner.id,
                kind: "Redeemed",
                points: -body.points,
              },
            });
          await tx.productChange.createMany({
            data: rows.map(({ productId, quantity, product }) => ({
              productId,
              orderId: order.id,
              reason: "Sale",
              stockDelta: -quantity,
              balance: product.stock - quantity,
              pricePaise: product.pricePaise,
              changes: {},
            })),
          });
          if (!online && order.receiptEmail)
            await queueOrderMail(tx, config, order, { kind: "confirmation" });
          await tx.cartItem.deleteMany({ where: { cartId: id } });
          return NextResponse.json({ order: order.id, items: [], online });
        }
        if (body.action === "saveLater") {
          const saved = await saveForLater(tx, owner, id, body);
          return NextResponse.json({
            items: snapshot(await load(tx, id)),
            saved,
          });
        }
        if (body.action === "bundle" || body.action === "reorder") {
          const additions = await planAdditions(
            tx,
            owner,
            body,
            await load(tx, id),
          );
          if (!id)
            id = (await tx.cart.create({ data: { userId: owner?.id } })).id;
          for (const { productId, quantity } of additions) {
            await tx.cartItem.upsert({
              where: { cartId_productId: { cartId: id, productId } },
              create: { cartId: id, productId, quantity },
              update: { quantity },
            });
          }
          return respond(tx, id);
        }
        const { productId, delta = 1 } = body;
        if (
          !Number.isInteger(productId) ||
          productId < 1 ||
          productId > 2147483647 ||
          ![1, -1].includes(delta)
        )
          return failure("Invalid item");
        const product = await tx.product.findUnique({
          where: { id: productId },
        });
        if (!product) return failure("Unknown product", 404);
        const current = id && (await tx.cart.findUnique({ where: { id } }));
        const old =
          current &&
          (await tx.cartItem.findUnique({
            where: { cartId_productId: { cartId: id, productId } },
          }));
        const quantity = (old?.quantity || 0) + delta;
        if (quantity < 0) return failure("Item already removed", 409);
        if (
          delta > 0 &&
          (!product.published ||
            !product.inStock ||
            quantity > product.stock ||
            product.currency !== "INR")
        )
          return failure("No more available", 409);
        if (!current)
          id = (await tx.cart.create({ data: { userId: owner?.id } })).id;
        if (!quantity) await tx.cartItem.delete({ where: { id: old.id } });
        else
          await tx.cartItem.upsert({
            where: { cartId_productId: { cartId: id, productId } },
            create: { cartId: id, productId, quantity },
            update: { quantity },
          });
        return respond(tx, id, { productId, quantity });
      },
      { isolationLevel: "Serializable" },
    );
    if (response.ok && body.checkout && config) {
      after(async () => {
        try {
          await deliverDue(prisma, config);
        } catch {
          console.error("Order mail processing failed");
        }
      });
    }
    return response;
  } catch (e) {
    if (e instanceof Invalid) return failure(e.message, 409);
    if (e.message === "Stock changed" || ["P2034", "P2002"].includes(e.code))
      return failure("Stock or bag changed. Refresh and try again.", 409);
    console.error("Cart transaction failed", e.code, e.cause?.originalCode);
    return failure("Could not save. Check your bag before retrying.", 500);
  }
}
