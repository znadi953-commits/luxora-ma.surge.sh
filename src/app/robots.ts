import type { MetadataRoute } from "next";

import { canonicalOrigin } from "@/origin";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await canonicalOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      /* /api/blob issues upload tokens — not a page a search result should
         land on. */
      disallow: ["/api/"],
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
