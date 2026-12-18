export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/account"],
    },
    sitemap:
      (process.env.APP_ORIGIN || "http://127.0.0.1:3102") + "/sitemap.xml",
  };
}
