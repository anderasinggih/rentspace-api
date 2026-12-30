import type { MetadataRoute } from "next";
import { buildCanonicalUrl } from "@/lib/seo";
import { getPublicSiteData } from "@/services/public-site.service";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const site = await getPublicSiteData();
  const baseUrl = site.business.publicBaseUrl;

  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/katalog", "/harga", "/lokasi", "/sewa"],
      disallow: [
        "/admin",
        "/login",
        "/setup",
        "/dashboard",
        "/monitoring",
        "/orders",
        "/chat",
        "/units",
        "/customers",
        "/promos",
        "/finance",
        "/ai",
        "/activity",
        "/settings",
        "/invoice",
        "/api",
      ],
    },
    ...(baseUrl ? { sitemap: buildCanonicalUrl(baseUrl, "/sitemap.xml") } : {}),
  };
}
