import { limited } from "../../../lib/limits";
import { shipping } from "../../../lib/commerce.mjs";
export async function GET(req) {
  if (await limited(req, "shipping", 60))
    return Response.json({ error: "Try again later." }, { status: 429 });
  const pin = req.nextUrl.searchParams.get("pin");
  if (!/^[1-9]\d{5}$/.test(pin))
    return Response.json({ error: "Enter a six-digit PIN." }, { status: 400 });
  if (
    !process.env.PICKUP_PIN ||
    !process.env.PARCEL_WEIGHT_KG ||
    !process.env.SHIPROCKET_TOKEN
  )
    return Response.json(
      { error: "Live courier estimates are not enabled yet." },
      { status: 503 },
    );
  try {
    return Response.json(await shipping({ pin, cod: true }));
  } catch {
    return Response.json({ error: "Carrier unavailable." }, { status: 502 });
  }
}
