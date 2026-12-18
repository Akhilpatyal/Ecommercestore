import { currentUser } from "../../../../lib/identity";
import { limited } from "../../../../lib/limits";
import {
  maxBytes,
  preparePhoto,
  uploadPhoto,
} from "../../../../lib/cloudinary.mjs";
const fail = (error, status) => Response.json({ error }, { status });
export async function POST(req) {
  const origin =
    process.env.APP_ORIGIN ||
    req.nextUrl.protocol + "//" + req.headers.get("host");
  if (
    req.headers.get("origin") !== origin ||
    !req.headers.get("content-type")?.startsWith("multipart/form-data;")
  )
    return fail("Invalid upload request.", 403);
  const user = await currentUser(req.cookies);
  if (!user?.verifiedAt || !["ADMIN", "CATALOG"].includes(user.role))
    return fail("Access denied.", 403);
  if (await limited(req, "photos-" + user.id, 30))
    return fail("Upload limit reached. Try again in a minute.", 429);
  const size = Number(req.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 1 || size > maxBytes + 16384)
    return fail("Choose a photo up to 4 MB.", 413);
  let bytes;
  try {
    const form = await req.formData();
    if ([...form.keys()].length !== 1) throw Error();
    bytes = await preparePhoto(form.get("photo"));
  } catch {
    return fail(
      "Use a valid still JPEG, PNG or WebP up to 4 MB and 32 megapixels.",
      400,
    );
  }
  try {
    return Response.json(
      { url: await uploadPhoto(bytes) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return fail(
      "Cloudinary upload failed. Check your connection and server settings, then retry.",
      502,
    );
  }
}
