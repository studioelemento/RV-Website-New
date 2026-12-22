import type { MetadataRoute } from "next";
import { getCanonicalOrigin, isSitePubliclyIndexable } from "@/lib/seo";
import { getPublicWebsiteConfig } from "@/lib/website-config";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const cfg = await getPublicWebsiteConfig();
  const origin = getCanonicalOrigin(cfg.seo.canonicalOrigin);

  if (!isSitePubliclyIndexable()) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  const extra = (cfg.seo.robotsExtraDisallow ?? []).filter((p) => p.startsWith("/") && !/[\r\n]/.test(p));

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/cart", "/checkout", "/track-order", "/admin", "/cms-preview/", "/shop/preview/", "/shop$", ...extra],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
