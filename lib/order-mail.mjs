import { mkdir, writeFile } from "node:fs/promises";
import { sendAccountMail } from "./mail.mjs";

export function validRecipient(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)
  );
}
const money = (paise) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    paise / 100,
  );

export function orderMessage(order, event) {
  const ref = "Order " + order.id;
  let subject, lines;
  switch (event.kind) {
    case "confirmation":
      subject = "Mora order confirmed";
      lines = [
        "Thank you for shopping with Mora.",
        ...order.items.map(
          (item) =>
            item.quantity +
            " × " +
            item.name.replace(/[\r\n]/g, " ") +
            " — " +
            money(item.quantity * item.pricePaise),
        ),
        "Due on delivery: " + money(order.totalPaise),
      ];
      break;
    case "shipped":
      subject = "Your Mora order has shipped";
      lines = ["Your order is on its way."];
      if (event.trackingUrl) {
        const url = new URL(event.trackingUrl);
        if (url.protocol !== "https:" || url.username || url.password)
          throw Error("Invalid tracking link");
        lines.push("Track your parcel: " + url.href);
      }
      break;
    case "payment":
    case "refund":
      if (
        !Number.isSafeInteger(event.amountPaise) ||
        event.amountPaise <= 0 ||
        event.amountPaise > order.totalPaise
      )
        throw Error("Invalid event amount");
      subject =
        event.kind === "payment"
          ? "Mora payment receipt"
          : "Mora refund issued";
      lines = [
        (event.kind === "payment" ? "Payment received: " : "Refund issued: ") +
          money(event.amountPaise),
      ];
      break;
    default:
      throw Error("Unknown order event");
  }
  return {
    email: order.receiptEmail,
    subject,
    text: [subject, ref, "", ...lines, "", "Mora"].join("\n"),
  };
}

// Call only from a trusted server transaction after validating the business event.
export async function queueOrderMail(tx, config, order, event) {
  if (!config || !order.receiptEmail) return;
  if (!validRecipient(order.receiptEmail)) throw Error("Invalid recipient");
  orderMessage(order, event);
  const source = event.kind === "confirmation" ? "placed" : event.id;
  if (typeof source !== "string" || !source.trim())
    throw Error("Missing event ID");
  const eventKey = [order.id, event.kind, source].join(":");
  await tx.orderMail.upsert({
    where: { eventKey },
    update: {},
    create: { orderId: order.id, mode: config.mode, eventKey, event },
  });
}

async function deliver(config, message) {
  if (config.mode !== "local") return sendAccountMail(config, message);
  await mkdir(".env.mail", { recursive: true, mode: 0o700 });
  await writeFile(".env.mail/order-" + message.eventId + ".txt", message.text, {
    mode: 0o600,
  });
}

export async function deliverDue(db, config, send = deliver) {
  if (!config) return { sent: 0, mailFailed: 0 };
  const rows = await db.orderMail.findMany({
    where: {
      mode: config.mode,
      sentAt: null,
      attempts: { lt: 5 },
      due: { lte: new Date() },
    },
    include: {
      order: {
        select: { id: true, items: true, receiptEmail: true, totalPaise: true },
      },
    },
    orderBy: { due: "asc" },
    take: 5,
  });
  let sent = 0,
    mailFailed = 0;
  for (const job of rows) {
    const claim = await db.orderMail.updateMany({
      where: {
        id: job.id,
        attempts: job.attempts,
        sentAt: null,
        due: { lte: new Date() },
      },
      data: {
        attempts: { increment: 1 },
        due: new Date(Date.now() + 120000 * 2 ** job.attempts),
      },
    });
    if (!claim.count) continue;
    try {
      await send(config, {
        ...orderMessage(job.order, job.event),
        eventId: job.id,
      });
      await db.orderMail.update({
        where: { id: job.id },
        data: { sentAt: new Date() },
      });
      sent++;
    } catch {
      mailFailed++;
      console.error("Order mail attempt failed", job.id);
    }
  }
  return { sent, mailFailed };
}
