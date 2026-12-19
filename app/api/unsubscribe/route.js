import { prisma } from "../../../lib/prisma";
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex",
};
function page(body, status = 200) {
  return new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Email preferences | Mora</title><main style="margin:12vh auto;padding:24px;max-width:480px;color:#07382c;font:18px/1.6 system-ui"><h1>Mora email preferences</h1>' +
      body +
      "<p>You will still receive essential account and order emails.</p></main></html>",
    { headers, status },
  );
}
function key(req) {
  const value = req.nextUrl.searchParams.get("token");
  return /^[a-f0-9]{64}$/.test(value || "") ? value : null;
}
export function GET(req) {
  if (!key(req)) return page("Invalid link.", 400);
  return page(
    '<form method="post"><button style="padding:14px;border:0;border-radius:25px;background:#07382c;color:white;font:inherit">Unsubscribe from all optional emails</button></form>',
  );
}
export async function POST(req) {
  const token = key(req);
  if (!token) return page("Invalid link.", 400);
  await prisma.emailPreference.updateMany({
    where: { token },
    data: { topics: [], changedAt: new Date() },
  });
  return page("You have unsubscribed from optional Mora emails.");
}
