import "dotenv/config";
import { setTimeout as sleep } from "node:timers/promises";
const origin = new URL(process.env.APP_ORIGIN);
const secret = process.env.ORDER_MAIL_SECRET;
if (
  !secret ||
  secret.length < 32 ||
  origin.username ||
  origin.password ||
  origin.pathname !== "/" ||
  origin.search ||
  origin.hash ||
  !(
    origin.protocol === "https:" ||
    (origin.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(origin.hostname))
  )
)
  throw Error("Check APP_ORIGIN and ORDER_MAIL_SECRET");
do {
  try {
    const r = await fetch(new URL("/api/internal/order-mail", origin), {
      method: "POST",
      redirect: "error",
      headers: { authorization: "Bearer " + secret },
      signal: AbortSignal.timeout(55000),
    });
    if (!r.ok) throw Error();
    const {
      checked,
      failed,
      sent,
      mailFailed = 0,
      campaignChecked = 0,
      campaignSent = 0,
      campaignFailed = 0,
    } = await r.json();
    console.log(new Date().toISOString(), {
      checked,
      failed,
      sent,
      mailFailed,
      campaignChecked,
      campaignSent,
      campaignFailed,
    });
    process.exitCode = failed || mailFailed || campaignFailed ? 1 : 0;
  } catch {
    console.error(new Date().toISOString(), "Maintenance request failed");
    process.exitCode = 1;
  }
  if (!process.argv.includes("--loop")) break;
  await sleep(60000);
} while (true);
