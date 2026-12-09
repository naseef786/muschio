export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_STORE_URL ||
  process.env.STOREFRONT_URL ||
  "https://www.muschio.ae"
).replace(/\/$/, "");
