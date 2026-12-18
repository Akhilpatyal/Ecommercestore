import { prisma } from "../../../../lib/prisma";
import { currentUser } from "../../../../lib/identity";
import { receipt } from "../../../../lib/receipt.mjs";
import { limited } from "../../../../lib/limits";
export async function GET(req) {
  const user = await currentUser(req.cookies),
    id = req.nextUrl.searchParams.get("id");
  if (!user || !id) return new Response(null, { status: 404 });
  if (await limited(req, "pdf", 60)) return new Response(null, { status: 429 });
  const order = await prisma.purchase.findFirst({
    where: { id, userId: user.id },
  });
  if (!order) return new Response(null, { status: 404 });
  return new Response(await receipt(order), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="mora-' + order.id + '.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}
