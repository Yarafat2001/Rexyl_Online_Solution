import type { MetadataRoute } from "next";
import { categoryDetails } from "@/content/categories";

const BASE = process.env.APP_URL ?? "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "monthly", priority: 1 },
    { url: `${BASE}/catalogue`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/brief`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${BASE}/how-we-communicate`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/capabilities`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    ...categoryDetails.map((category) => ({
      url: `${BASE}/capabilities/${category.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: category.isCore ? 0.75 : 0.6,
    })),
    { url: `${BASE}/materials`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
