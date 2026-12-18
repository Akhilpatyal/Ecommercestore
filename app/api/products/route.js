import { prisma } from "../../../lib/prisma";
import { browse } from "../../../lib/catalog.mjs";

export async function GET(request) {
  const catalog = await browse(prisma, request.nextUrl.searchParams);
  return Response.json(catalog, { headers: { "Cache-Control": "no-store" } });
}