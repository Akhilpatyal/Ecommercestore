import { currentUser } from "../../../../lib/identity";
import { prisma } from "../../../../lib/prisma";
import { bulk, exportRows, readRows } from "../../../../lib/bulk.mjs";
const staff = async (req) => {
  const user = await currentUser(req.cookies);
  return user?.verifiedAt && ["ADMIN", "CATALOG"].includes(user.role)
    ? user
    : null;
};
export async function GET(req) {
  if (!(await staff(req))) return new Response(null, { status: 403 });
  const page = Number(req.nextUrl.searchParams.get("page") || 1);
  if (!Number.isInteger(page) || page < 1 || page > 10000)
    return new Response(null, { status: 400 });
  const products = req.nextUrl.searchParams.has("template")
    ? []
    : await prisma.product.findMany({
        where: { currency: "INR" },
        orderBy: { id: "asc" },
        take: 100,
        skip: 100 * (page - 1),
      });
  return new Response(exportRows(products), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="mora-catalog-' + page + '.csv"',
      "Cache-Control": "no-store",
    },
  });
}
export async function POST(req) {
  const actor = await staff(req);
  if (
    !actor ||
    req.headers.get("origin") !==
      (process.env.APP_ORIGIN ||
        req.nextUrl.protocol + "//" + req.headers.get("host")) ||
    !req.headers.get("content-type")?.startsWith("text/csv")
  )
    return new Response(null, { status: 403 });
  const text = await req.text();
  if (text.length > 1000000)
    return Response.json({ error: "Maximum 1 MB" }, { status: 413 });
  const commit = req.nextUrl.searchParams.get("commit") === "yes";
  try {
    const rows = readRows(text);
    const changes = await prisma.$transaction(
      (tx) => bulk(tx, rows, actor.id, commit),
      { isolationLevel: "Serializable", timeout: 20000 },
    );
    return Response.json({ changes });
  } catch (e) {
    return Response.json(
      {
        error: e.code
          ? "Invalid CSV structure or conflicting changes. Check the latest export."
          : e.message,
      },
      { status: 409 },
    );
  }
}
