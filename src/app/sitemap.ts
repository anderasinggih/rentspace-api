import type { MetadataRoute } from "next";
import { buildCanonicalUrl } from "@/lib/seo";
import { getPublicSiteData } from "@/services/public-site.service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = await getPublicSiteData();
  const baseUrl = site.business.publicBaseUrl || "http://localhost:3000";
  const lastModified = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: buildCanonicalUrl(baseUrl, "/"),
      lastModified,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: buildCanonicalUrl(baseUrl, "/katalog"),
      lastModified,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: buildCanonicalUrl(baseUrl, "/harga"),
      lastModified,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: buildCanonicalUrl(baseUrl, "/lokasi"),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  for (const model of site.models) {
    entries.push({
      url: buildCanonicalUrl(baseUrl, `/katalog/${model.slug}`),
      lastModified,
      changeFrequency: "daily",
      priority: 0.85,
    });
  }

  for (const branch of site.branches) {
    entries.push({
      url: buildCanonicalUrl(baseUrl, `/lokasi/${branch.slug}`),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  for (const purpose of site.purposes) {
    entries.push({
      url: buildCanonicalUrl(baseUrl, `/sewa/${purpose.code}`),
      lastModified,
      changeFrequency: "weekly",
      priority: 0.75,
    });
  }

  return entries;
}
