import type { Metadata, MetadataRoute } from "next";
import { categoryDetails } from "@/content/categories";
import { site } from "@/content/site";
import type { PublicCatalogueProduct } from "@/lib/catalogue-public-types";

export const DEFAULT_SITE_URL = "http://localhost:3000";
export const SITE_DESCRIPTION =
  "Bangladesh-based apparel sourcing company coordinating knit, woven, denim and sweater programmes for international buyers with clear written communication.";
export const DEFAULT_OG_IMAGE = "/images/cat-workwear.webp";
export const DEFAULT_OG_IMAGE_ALT = "Workwear, hi-vis and corporate garments from the Rexyl product catalogue";

export type SeoImage = string | { url: string; alt?: string };
export type JsonLdObject = Record<string, unknown>;

/**
 * Resolves the public site origin from deployment configuration.
 * `APP_URL` is explicit; Render supplies `RENDER_EXTERNAL_URL`.
 */
export function getSiteUrl(): string {
  const configured =
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    (process.env.PORT?.trim() ? `http://localhost:${process.env.PORT.trim()}` : DEFAULT_SITE_URL);

  try {
    const normalized = /^[a-z][a-z0-9+.-]*:\/\//i.test(configured) ? configured : `https://${configured}`;
    return new URL(normalized).origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  try {
    return new URL(normalizedPath, `${getSiteUrl()}/`).toString();
  } catch {
    return `${getSiteUrl()}${normalizedPath}`;
  }
}

function resolveImage(image?: SeoImage): { url: string; alt: string } {
  if (!image) return { url: DEFAULT_OG_IMAGE, alt: DEFAULT_OG_IMAGE_ALT };
  if (typeof image === "string") return { url: image, alt: DEFAULT_OG_IMAGE_ALT };
  return { url: image.url, alt: image.alt ?? DEFAULT_OG_IMAGE_ALT };
}

export function buildPageMetadata(input: {
  title: string;
  description: string;
  path: string;
  image?: SeoImage;
  type?: "website" | "article";
  absoluteTitle?: boolean;
  noIndex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
  keywords?: readonly string[];
}): Metadata {
  const {
    title,
    description,
    path,
    image,
    type = "website",
    absoluteTitle = false,
    noIndex = false,
    publishedTime,
    modifiedTime,
    keywords,
  } = input;

  const canonical = absoluteUrl(path);
  const resolvedImage = resolveImage(image);
  const imageUrl = absoluteUrl(resolvedImage.url);
  const documentTitle = absoluteTitle ? title : `${title} · ${site.name}`;

  const openGraphBase = {
    title: documentTitle,
    description,
    url: canonical,
    siteName: site.name,
    locale: "en_US",
    images: [{ url: imageUrl, alt: resolvedImage.alt }],
  };

  const openGraph: Metadata["openGraph"] =
    type === "article"
      ? {
          ...openGraphBase,
          type: "article",
          ...(publishedTime ? { publishedTime } : {}),
          ...(modifiedTime ? { modifiedTime } : {}),
        }
      : { ...openGraphBase, type: "website" };

  const metadata: Metadata = {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical },
    openGraph,
    twitter: {
      card: "summary_large_image",
      title: documentTitle,
      description,
      images: [imageUrl],
    },
    robots: noIndex ? { index: false, follow: false } : { index: true, follow: true },
  };

  if (keywords && keywords.length > 0) metadata.keywords = [...keywords];
  return metadata;
}

export function organizationSchema(): JsonLdObject {
  const base = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${base}/#organization`,
    name: site.name,
    alternateName: site.deskName,
    legalName: site.name,
    url: `${base}/`,
    logo: absoluteUrl("/icon.svg"),
    description: SITE_DESCRIPTION,
    email: site.infoEmail,
    telephone: site.phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: "Road-12, House-39, Floor-4th, Block-K, Baridhara, Gulshan",
      addressLocality: "Dhaka",
      postalCode: "1212",
      addressCountry: "BD",
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "sales",
        email: site.email,
        telephone: site.phone,
        availableLanguage: ["English"],
        areaServed: [...site.markets],
      },
    ],
  };
}

export function websiteSchema(): JsonLdObject {
  const base = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${base}/#website`,
    name: site.name,
    alternateName: site.deskName,
    url: `${base}/`,
    inLanguage: "en",
    publisher: { "@id": `${base}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${base}/catalogue?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbSchema(items: ReadonlyArray<{ name: string; path: string }>): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function webPageSchema(input: {
  type?: "WebPage" | "AboutPage" | "ContactPage";
  name: string;
  description: string;
  path: string;
}): JsonLdObject {
  const url = absoluteUrl(input.path);
  const base = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": input.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: input.name,
    description: input.description,
    inLanguage: "en",
    isPartOf: { "@id": `${base}/#website` },
    about: { "@id": `${base}/#organization` },
  };
}

export function collectionPageSchema(input: {
  name: string;
  description: string;
  path: string;
  items: ReadonlyArray<{ name: string; path: string; image?: string }>;
}): JsonLdObject {
  const url = absoluteUrl(input.path);
  const base = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#collection`,
    url,
    name: input.name,
    description: input.description,
    inLanguage: "en",
    isPartOf: { "@id": `${base}/#website` },
    about: { "@id": `${base}/#organization` },
    ...(input.items.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: input.items.length,
            itemListElement: input.items.map((item, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: item.name,
              url: absoluteUrl(item.path),
              ...(item.image ? { image: absoluteUrl(item.image) } : {}),
            })),
          },
        }
      : {}),
  };
}

export function serviceSchema(input: {
  name: string;
  serviceType: string;
  description: string;
  path: string;
  image?: string;
}): JsonLdObject {
  const url = absoluteUrl(input.path);
  const base = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: input.name,
    serviceType: input.serviceType,
    description: input.description,
    url,
    ...(input.image ? { image: absoluteUrl(input.image) } : {}),
    provider: { "@id": `${base}/#organization` },
    areaServed: [...site.markets],
    audience: {
      "@type": "BusinessAudience",
      audienceType: "Apparel buyers and sourcing teams",
    },
  };
}

export function productSchema(product: PublicCatalogueProduct, path: string): JsonLdObject {
  const url = absoluteUrl(path);
  const base = getSiteUrl();
  const images = product.images.map((image) => absoluteUrl(image.imageUrl));
  const properties = Object.entries(product.technicalSpecs)
    .filter(([, value]) => Boolean(value && value.trim()))
    .map(([name, value]) => ({
      "@type": "PropertyValue",
      name,
      value,
    }));

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: product.name,
    sku: product.sku,
    description: product.description,
    url,
    image: images.length > 0 ? images : [absoluteUrl(DEFAULT_OG_IMAGE)],
    category: product.categoryPath.map((node) => node.name).join(" > ") || product.rootCategoryName,
    brand: {
      "@type": "Brand",
      name: product.brandName ?? site.name,
    },
    ...(properties.length > 0 ? { additionalProperty: properties } : {}),
    ...(product.colors.length > 0 ? { color: product.colors.map((color) => color.name).join(", ") } : {}),
    ...(product.sizes.length > 0 ? { size: product.sizes.join(", ") } : {}),
    isPartOf: { "@id": `${absoluteUrl("/catalogue")}#collection` },
    publisher: { "@id": `${base}/#organization` },
  };
}

export function articleSchema(input: {
  headline: string;
  description: string;
  path: string;
  image: string;
  datePublished: string;
  dateModified: string;
  section: string;
}): JsonLdObject {
  const url = absoluteUrl(input.path);
  const base = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: input.headline,
    description: input.description,
    image: [absoluteUrl(input.image)],
    datePublished: input.datePublished,
    dateModified: input.dateModified,
    articleSection: input.section,
    inLanguage: "en",
    author: { "@id": `${base}/#organization` },
    publisher: { "@id": `${base}/#organization` },
    mainEntityOfPage: { "@id": `${url}#webpage`, "@type": "WebPage" },
    isPartOf: { "@id": `${base}/#website` },
  };
}

export function howToSchema(input: {
  name: string;
  description: string;
  path: string;
  steps: ReadonlyArray<{ name: string; text: string }>;
}): JsonLdObject {
  const url = absoluteUrl(input.path);
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name: input.name,
    description: input.description,
    mainEntityOfPage: { "@id": `${url}#webpage`, "@type": "WebPage" },
    step: input.steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
      url: `${url}#step-${index + 1}`,
    })),
  };
}

export function buildPublicSitemapEntries(input: {
  products: ReadonlyArray<{ slug: string }>;
  categories?: ReadonlyArray<{ id: string }>;
  insightsEnabled: boolean;
  insightUpdatedAt?: string;
}): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/catalogue"), changeFrequency: "weekly", priority: 0.9 },
    ...(input.categories ?? []).map((cat) => ({
      url: absoluteUrl(`/catalogue?category=${encodeURIComponent(cat.id)}`),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...input.products.map((product) => ({
      url: absoluteUrl(`/catalogue/${encodeURIComponent(product.slug)}`),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    { url: absoluteUrl("/capabilities"), changeFrequency: "monthly", priority: 0.8 },
    ...categoryDetails.map((category) => ({
      url: absoluteUrl(`/capabilities/${category.slug}`),
      changeFrequency: "monthly" as const,
      priority: category.isCore ? 0.75 : 0.6,
    })),
    { url: absoluteUrl("/brief"), changeFrequency: "monthly", priority: 0.9 },
    { url: absoluteUrl("/how-we-communicate"), changeFrequency: "monthly", priority: 0.7 },
    { url: absoluteUrl("/materials"), changeFrequency: "monthly", priority: 0.7 },
    ...(input.insightsEnabled
      ? [
          { url: absoluteUrl("/insights"), changeFrequency: "monthly" as const, priority: 0.7 },
          {
            url: absoluteUrl("/insights/digital-product-passport"),
            ...(input.insightUpdatedAt ? { lastModified: input.insightUpdatedAt } : {}),
            changeFrequency: "monthly" as const,
            priority: 0.8,
          },
        ]
      : []),
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.6 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.3 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.3 },
  ];

  return entries;
}
