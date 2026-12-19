import { provider, interpret } from "../../../lib/concierge-provider.mjs";
import { answer } from "../../../lib/concierge.mjs";
import { prisma } from "../../../lib/prisma";
import { limited } from "../../../lib/limits";
const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export function GET() {
  return reply({ provider: provider() });
}
export async function POST(req) {
  if (
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN || req.nextUrl.origin) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply(null, 403);
  if (Number(req.headers.get("content-length")) > 4096) return reply(null, 413);
  if (await limited(req, "concierge", 60))
    return reply({ error: "Please wait a moment before asking again." }, 429);
  const body = await req.json().catch(() => null);
  if (
    typeof body?.message !== "string" ||
    !body.message.trim() ||
    body.message.length > 240 ||
    body.message.includes("\0")
  )
    return reply({ error: "Enter a question up to 240 characters." }, 400);
  try {
    const message = body.message.trim();
    const cloud =
      body.provider && body.provider === provider()
        ? await interpret(message)
        : null;
    const result = await answer(prisma, {
      message,
      focus: body.focus,
      recent: body.recent,
      cloud,
    });
    return reply({ ...result, provider: cloud ? provider() : null });
  } catch {
    return reply(
      { error: "I couldn’t check the catalog just now. Please try again." },
      503,
    );
  }
}
