import type { MetadataRoute } from "next";
import { digitalProductPassport } from "@/content/insights";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";
import { buildPublicSitemapEntries } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const snapshot = getPublicCatalogueSnapshot();
  return buildPublicSitemapEntries({
    products: snapshot.products,
    categories: snapshot.categories,
    insightsEnabled: process.env.NEXT_PUBLIC_EXPERIMENT === "1",
    insightUpdatedAt: digitalProductPassport.updatedAt,
  });
}
