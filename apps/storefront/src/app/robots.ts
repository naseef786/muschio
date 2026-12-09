import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/*/admin",
          "/*/account",
          "/*/orders",
          "/*/checkout",
          "/*/cart",
          "/*/wishlist",
          "/*/compare",
          "/*/track",
          "/*/order-confirmation",
          "/*/search",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

