import { mkdir, writeFile } from "node:fs/promises";
import { sendAccountMail } from "./mail.mjs";
import { validRecipient } from "./order-mail.mjs";

export const hour = 3600000;
const day = 24 * hour;
const available = (p) =>
  p?.published && p.currency === "INR" && p.inStock && p.stock > 0;
const label = (p) =>
  [p.name, p.variantName]
    .filter(Boolean)
    .join(" · ")
    .replace(/[\r\n]/g, " ");
const price = (p) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    p.pricePaise / 100,
  );

export function watchEvents(topics, interests) {
  const events = [];
  for (const { watchPrice, watchStock, product: p } of interests) {
    if (!available(p)) continue;
    if (topics.includes("stock") && watchStock)
      events.push({
        topic: "stock",
        event: String(p.id),
        subject: "Back in stock at Mora",
        body: label(p) + " is available again for " + price(p) + ".",
        path: "/products/" + p.id,
      });
    if (
      topics.includes("price") &&
      watchPrice != null &&
      p.pricePaise < watchPrice
    )
      events.push({
        topic: "price",
        event: p.id + "-" + p.pricePaise,
        subject: "A price drop on your Mora watchlist",
        body: label(p) + " now costs " + price(p) + ".",
        path: "/products/" + p.id,
      });
  }
  return events;
}
export function cartEvent(rows, since, now) {
  if (
    !rows.length ||
    !rows.every((r) => available(r.product) && r.quantity <= r.product.stock)
  )
    return null;
  const last = Math.max(...rows.map((r) => +r.updatedAt));
  if (last < +since || now - last < 4 * hour || now - last > 3 * day)
    return null;
  return {
    topic: "cart",
    event: String(last),
    subject: "Your Mora bag is waiting",
    body:
      "Still thinking about " +
      label(rows[0].product) +
      "? Sign in to pick up where you left off. Prices and availability may change.",
    path: "/products#bag",
  };
}

async function candidates(db, pref, now) {
  const { userId, topics, changedAt } = pref;
  const events = [];
  if (topics.includes("price") || topics.includes("stock")) {
    const interests = await db.interest.findMany({
      where: {
        userId,
        OR: [{ watchStock: true }, { watchPrice: { not: null } }],
      },
      include: { product: true },
      take: 50,
      orderBy: { productId: "asc" },
    });
    events.push(...watchEvents(topics, interests));
  }
  if (topics.includes("cart")) {
    const rows = await db.cartItem.findMany({
      where: { cart: { userId } },
      include: { product: true },
      orderBy: { updatedAt: "desc" },
    });
    const cart = cartEvent(rows, changedAt, now);
    if (cart) events.unshift(cart);
  }
  if (topics.includes("review") || topics.includes("picks")) {
    const orders = await db.purchase.findMany({
      where: {
        userId,
        status: "DELIVERED",
        refunded: 0,
        refundPending: 0,
        deliveredAt: {
          gte: new Date(Math.max(+changedAt, now - 14 * day)),
          lte: new Date(now - 2 * day),
        },
      },
      orderBy: { deliveredAt: "desc" },
      take: 5,
    });
    for (const order of orders) {
      const ids = order.items.map((line) => line.productId);
      const purchased = await db.product.findMany({
        where: { id: { in: ids }, published: true },
      });
      if (!purchased.length) continue;
      if (topics.includes("review") && now - order.deliveredAt >= 3 * day) {
        const reviews = await db.review.findMany({
          where: { userId, productId: { in: ids } },
          select: { productId: true },
        });
        const item = purchased.find(
          (p) => !reviews.some((r) => r.productId === p.id),
        );
        if (item)
          events.push({
            topic: "review",
            event: order.id,
            subject: "How was your Mora purchase?",
            body:
              "Share your experience with " +
              label(item) +
              " by opening the delivered order in your account.",
            path: "/account#orders",
          });
      }
      if (topics.includes("picks")) {
        const item = await db.product.findFirst({
          where: {
            category: { in: purchased.map((p) => p.category) },
            id: { notIn: ids },
            published: true,
            inStock: true,
            stock: { gt: 0 },
            currency: "INR",
          },
          orderBy: [{ rating: { sort: "desc", nulls: "last" } }, { id: "asc" }],
        });
        if (item)
          events.push({
            topic: "picks",
            event: order.id,
            subject: "A pick for your Mora pantry",
            body:
              "Based on your recent purchase, you might enjoy " +
              label(item) +
              " for " +
              price(item) +
              ".",
            path: "/products/" + item.id,
          });
      }
    }
  }
  return events;
}

async function deliver(config, message) {
  if (config.mode !== "local") return sendAccountMail(config, message);
  await mkdir(".env.mail", { recursive: true, mode: 0o700 });
  await writeFile(
    ".env.mail/campaign-" + message.eventId + ".txt",
    message.text,
    { mode: 0o600 },
  );
}

async function processCustomer(db, config, pref, now, send) {
  const { userId, changedAt } = pref;
  const lease = await db.emailPreference.updateMany({
    where: { userId, changedAt, nextCheck: { lte: now } },
    data: { nextCheck: new Date(+now + hour / 4) },
  });
  if (!lease.count) return "skipped";
  const events = await candidates(db, pref, now);
  if (!events.length) return "skipped";
  const past = await db.campaignMail.findMany({
    where: {
      userId,
      mode: config.mode,
      OR: events.map(({ topic, event }) => ({ topic, event })),
    },
  });
  const candidate = events.find(({ topic, event }) => {
    const old = past.find((row) => row.topic === topic && row.event === event);
    return !old || (!old.sentAt && old.attempts < 3 && old.due <= now);
  });
  if (!candidate) return "skipped";
  const { topic, event, subject, body, path } = candidate;
  const key = { userId, topic, event, mode: config.mode };
  const job = await db.campaignMail.upsert({
    where: { userId_mode_topic_event: key },
    create: { ...key, due: now },
    update: {},
  });
  const claim = await db.campaignMail.updateMany({
    where: { id: job.id, sentAt: null, attempts: { lt: 3 }, due: { lte: now } },
    data: {
      attempts: { increment: 1 },
      due: new Date(+now + hour * 2 ** job.attempts),
    },
  });
  if (!claim.count) return "skipped";
  const current = await db.emailPreference.findFirst({
    where: {
      userId,
      changedAt,
      topics: { has: topic },
      user: { verifiedAt: { not: null } },
    },
    select: { token: true, user: { select: { email: true } } },
  });
  if (!current || !validRecipient(current.user.email)) return "skipped";
  const unsubscribe = config.origin + "/api/unsubscribe?token=" + current.token;
  const text = [
    subject,
    "",
    body,
    config.origin + path,
    "",
    "You chose optional emails from Mora.",
    "Change preferences: " + config.origin + "/account#emails",
    "Unsubscribe: " + unsubscribe,
  ].join("\n");
  await send(config, {
    email: current.user.email,
    subject,
    text,
    unsubscribe,
    eventId: job.id,
  });
  await db.$transaction([
    db.campaignMail.update({ where: { id: job.id }, data: { sentAt: now } }),
    db.emailPreference.update({
      where: { userId },
      data: { lastSent: now, nextCheck: new Date(+now + day) },
    }),
  ]);
  return "sent";
}

export async function runCampaigns(
  db,
  config,
  enabled,
  send = deliver,
  now = new Date(),
) {
  const stats = { campaignSent: 0, campaignFailed: 0, campaignChecked: 0 };
  if (!config || !enabled) return stats;
  const profiles = await db.emailPreference.findMany({
    where: {
      topics: { isEmpty: false },
      nextCheck: { lte: now },
      user: { verifiedAt: { not: null } },
      OR: [{ lastSent: null }, { lastSent: { lte: new Date(now - day) } }],
    },
    orderBy: { nextCheck: "asc" },
    take: 5,
  });
  const results = await Promise.allSettled(
    profiles.map((pref) => processCustomer(db, config, pref, now, send)),
  );
  stats.campaignChecked = profiles.length;
  stats.campaignSent = results.filter((r) => r.value === "sent").length;
  stats.campaignFailed = results.filter((r) => r.status === "rejected").length;
  return stats;
}
