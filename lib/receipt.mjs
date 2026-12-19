import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function receipt(o) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(
    await readFile(
      path.join(
        process.cwd(),
        "node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff",
      ),
    ),
    { subset: true },
  );
  doc.setTitle("Mora order " + o.id);
  const green = rgb(0.09, 0.23, 0.19),
    rust = rgb(0.63, 0.24, 0.12);
  const money = (n) => "INR " + (n / 100).toFixed(2);
  let page, y;
  function print(text, x, top, size = 11, color = green) {
    page.drawText(text, { font, size, x, y: top, color });
  }
  function start() {
    page = doc.addPage([595, 842]);
    print("mora", 44, 779, 32);
    print("ORDER SUMMARY", 428, 785, 12, rust);
    print("Order " + o.id, 44, 740);
    print(
      new Date(o.createdAt).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
      }),
      457,
      740,
    );
    page.drawLine({
      start: { x: 44, y: 723 },
      end: { x: 551, y: 723 },
      color: green,
    });
    print("Order summary only. Not a GST invoice.", 44, 34, 9);
    print(String(doc.getPageCount()), 530, 34, 9);
    y = 692;
  }
  function line(label, value = "", size = 11) {
    const cleaned = String(label).replace(/[\x00-\x1f]/g, " ");
    let part = "";
    for (const char of cleaned) {
      if (font.widthOfTextAtSize(part + char, size) > 345) {
        if (y < 75) start();
        print(part, 44, y, size);
        y -= 18;
        part = "";
      }
      part += char;
    }
    if (y < 75) start();
    print(part, 44, y, size);
    if (value) print(value, 551 - font.widthOfTextAtSize(value, size), y, size);
    y -= 23;
  }
  start();
  line("Status", o.status.replaceAll("_", " "));
  line(
    "Payment",
    o.paidAt
      ? "Paid"
      : o.status === "CANCELLED"
        ? "Cancelled"
        : o.method === "COD"
          ? "Cash on delivery"
          : "Pending",
  );
  y -= 15;
  line("Items", "Amount", 13);
  for (const i of o.items)
    line(
      i.quantity + " x " + i.name + " (" + (i.sku || i.productId) + ")",
      money(i.pricePaise * i.quantity),
    );
  y -= 12;
  if (o.discount) {
    line("Subtotal", money(o.totalPaise + o.discount));
    line(
      o.coupon ? "Discount " + o.coupon : "Mora Circle points",
      "- " + money(o.discount),
    );
  }
  line("Order total", money(o.totalPaise), 14);
  if (o.refunded) line("Refunded", money(o.refunded));
  if (o.paidAt) line("Net paid", money(o.totalPaise - o.refunded));
  return doc.save();
}
