import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
export const maxBytes = 4 * 1024 * 1024;
export async function preparePhoto(file) {
  if (!file?.size || file.size > maxBytes) throw Error("Invalid size");
  const data = Buffer.from(await file.arrayBuffer());
  const type =
    data[0] === 255 && data[1] === 216
      ? "jpeg"
      : data.toString("hex", 0, 8) === "89504e470d0a1a0a"
        ? "png"
        : data.toString("ascii", 0, 4) === "RIFF" &&
            data.toString("ascii", 8, 12) === "WEBP"
          ? "webp"
          : null;
  if (!type || file.type !== "image/" + type) throw Error("Invalid format");
  const image = sharp(data, { limitInputPixels: 32000000, failOn: "warning" });
  const meta = await image.metadata();
  if (meta.format !== type || meta.pages > 1) throw Error("Invalid image");
  return image
    .rotate()
    .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer();
}
export async function uploadPhoto(buffer, env = process.env, send = fetch) {
  const {
    CLOUDINARY_CLOUD_NAME: cloud,
    CLOUDINARY_API_KEY: key,
    CLOUDINARY_API_SECRET: secret,
  } = env;
  if (!cloud || !/^[-\w]+$/.test(cloud) || !key || !secret)
    throw Error("configuration");
  const public_id = "mora/products/" + randomUUID();
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash("sha256")
    .update("public_id=" + public_id + "&timestamp=" + timestamp + secret)
    .digest("hex");
  const form = new FormData();
  for (const [k, v] of Object.entries({
    public_id,
    timestamp,
    api_key: key,
    signature,
  }))
    form.append(k, String(v));
  form.append(
    "file",
    new Blob([buffer], { type: "image/webp" }),
    "product.webp",
  );
  const res = await send(
    "https://api.cloudinary.com/v1_1/" + cloud + "/image/upload",
    {
      method: "POST",
      redirect: "error",
      body: form,
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!res.ok) throw Error("upload " + res.status);
  const result = await res.json();
  if (
    result.public_id !== public_id ||
    !Number.isSafeInteger(result.version) ||
    result.format !== "webp" ||
    result.resource_type !== "image"
  )
    throw Error("response");
  return (
    "https://res.cloudinary.com/" +
    cloud +
    "/image/upload/v" +
    result.version +
    "/" +
    public_id +
    ".webp"
  );
}
