export function photoUrl(url, width) {
  if (
    !/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/v\d+\/mora\/products\/[a-f0-9-]{36}\.webp$/.test(
      url,
    )
  )
    return url;
  return url.replace(
    "/upload/",
    "/upload/c_limit,w_" + width + ",q_auto,f_auto/",
  );
}
