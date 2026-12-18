import { currentUser } from "../../../lib/identity";
import { prisma } from "../../../lib/prisma";
import { summary } from "../../../lib/discovery.mjs";
const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function list(userId) {
  const [profile, views, watches] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { syncHistory: true },
    }),
    prisma.interest.findMany({
      where: { userId, viewedAt: { not: null }, product: { published: true } },
      orderBy: { viewedAt: "desc" },
      take: 8,
      select: { product: { select: summary } },
    }),
    prisma.interest.findMany({
      where: {
        userId,
        OR: [{ watchPrice: { not: null } }, { watchStock: true }],
      },
      take: 50,
      include: { product: { select: { ...summary, published: true } } },
    }),
  ]);
  const alerts = watches.map(({ watchPrice, watchStock, product: p }) => ({
    id: p.id,
    name: p.name,
    watchStock,
    watchPrice,
    available: p.published && p.inStock && p.stock > 0,
    price: p.published ? p.pricePaise : null,
  }));
  return reply({
    sync: profile?.syncHistory,
    views: profile?.syncHistory ? views.map((v) => v.product) : [],
    alerts,
  });
}
export async function GET(req) {
  const user = await currentUser(req.cookies);
  return user ? list(user.id) : reply(null, 401);
}
export async function POST(req) {
  const user = await currentUser(req.cookies);
  if (
    !user ||
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN ||
        req.nextUrl.protocol + "//" + req.headers.get("host")) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply(null, 403);
  const { action, id, enabled } = (await req.json().catch(() => null)) || {};
  const userId = user.id;
  try {
    await prisma.$transaction(
      async (tx) => {
        if (action === "sync" && typeof enabled === "boolean") {
          await tx.user.update({
            where: { id: userId },
            data: { syncHistory: enabled },
          });
          if (!enabled) {
            await tx.interest.updateMany({
              where: { userId },
              data: { viewedAt: null },
            });
            await tx.interest.deleteMany({
              where: { userId, watchStock: false, watchPrice: null },
            });
          }
          return;
        }
        if (!Number.isInteger(id) || id <= 0 || id > 2147483647) throw Error();
        const where = { userId_productId: { userId, productId: id } };
        if (action === "remove") {
          await tx.interest.updateMany({
            where: { userId, productId: id },
            data: { watchPrice: null, watchStock: false },
          });
          return;
        }
        const p = await tx.product.findFirst({
          where: { id, published: true },
        });
        if (!p) throw Error();
        let data;
        if (action === "view") {
          const profile = await tx.user.findUnique({ where: { id: userId } });
          if (!profile.syncHistory) return;
          data = { viewedAt: new Date() };
        } else if (action === "watch") {
          if (
            p.currency !== "INR" ||
            (await tx.interest.count({
              where: {
                userId,
                OR: [{ watchPrice: { not: null } }, { watchStock: true }],
              },
            })) >= 50
          )
            throw Error();
          data = {
            watchPrice: p.pricePaise,
            watchStock: !p.inStock || p.stock === 0,
          };
        } else throw Error();
        await tx.interest.upsert({
          where,
          create: { userId, productId: id, ...data },
          update: data,
        });
        if (action === "view") {
          const stale = await tx.interest.findMany({
            where: { userId, viewedAt: { not: null } },
            orderBy: { viewedAt: "desc" },
            skip: 8,
            select: { productId: true },
          });
          if (stale.length) {
            const filter = {
              userId,
              productId: { in: stale.map((i) => i.productId) },
            };
            await tx.interest.updateMany({
              where: filter,
              data: { viewedAt: null },
            });
            await tx.interest.deleteMany({
              where: { ...filter, watchStock: false, watchPrice: null },
            });
          }
        }
      },
      { isolationLevel: "Serializable" },
    );
    return list(userId);
  } catch {
    return reply({ error: "Check the product and your 50 alert limit." }, 409);
  }
}
