import { afterEach, describe, expect, it } from "vitest";
import robots from "@/app/robots";
import { serializeJsonLd } from "@/components/json-ld";
import { digitalProductPassport } from "@/content/insights";
import type { PublicCatalogueProduct } from "@/lib/catalogue-public-types";
import {
  absoluteUrl,
  articleSchema,
  breadcrumbSchema,
  buildPageMetadata,
  buildPublicSitemapEntries,
  collectionPageSchema,
  getSiteUrl,
  organizationSchema,
  productSchema,
  serviceSchema,
  websiteSchema,
} from "@/lib/seo";

const originalEnv = {
  APP_URL: process.env.APP_URL,
  RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
};

afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const productFixture: PublicCatalogueProduct = {
  id: "prod-1",
  sku: "RX-KN-001",
  name: "Heavyweight Jersey Polo",
  slug: "heavyweight-jersey-polo",
  categoryId: "cat-knits",
  categoryIds: ["cat-knits"],
  categoryPath: [{ id: "cat-knits", name: "Knits & Jersey", slug: "knits-jersey", depth: 1 }],
  rootCategoryId: "cat-knits",
  rootCategoryName: "Knits & Jersey",
  brandId: null,
  brandName: null,
  description: "A heavyweight cotton jersey polo for corporate and workwear programmes.",
  technicalSpecs: { "Fabric weight": "220 GSM", "Main fabric": "100% cotton" },
  attributes: { classification: ["EN ISO 20471"] },
  colors: [{ name: "Navy", hex: "#1d2c44", code: "410", light: false }],
  sizes: ["S", "M", "L"],
  stockStatus: "MADE_TO_ORDER",
  stockQuantity: 0,
  isNewArrival: true,
  images: [{ id: "img-1", imageUrl: "/images/cat-knits.webp", imageAlt: "Navy polo shirt", isPrimary: true }],
  variants: [],
  briefHref: "/brief?category=KNITS",
};

describe("SEO metadata helpers", () => {
  it("resolves a configured site origin and strips trailing slashes", () => {
    process.env.APP_URL = "https://www.rexyl.example/";
    delete process.env.RENDER_EXTERNAL_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    expect(getSiteUrl()).toBe("https://www.rexyl.example");
    expect(absoluteUrl("/catalogue?category=cat-knits")).toBe(
      "https://www.rexyl.example/catalogue?category=cat-knits",
    );
  });

  it("falls back to Render's external URL before localhost", () => {
    delete process.env.APP_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.RENDER_EXTERNAL_URL = "https://rexyl.onrender.com";
    expect(getSiteUrl()).toBe("https://rexyl.onrender.com");
  });

  it("builds complete canonical, Open Graph and Twitter metadata per page", () => {
    process.env.APP_URL = "https://rexyl.example";
    const metadata = buildPageMetadata({
      title: "About Rexyl",
      description: "About the Dhaka sourcing desk.",
      path: "/about",
      image: { url: "/images/cat-woven.webp", alt: "Folded shirts" },
    });

    expect(metadata.title).toBe("About Rexyl");
    expect(metadata.alternates?.canonical).toBe("https://rexyl.example/about");
    expect(metadata.robots).toEqual({ index: true, follow: true });
    const og = metadata.openGraph as Record<string, unknown>;
    expect(og.title).toBe("About Rexyl · Rexyl Textile Limited");
    expect(og.url).toBe("https://rexyl.example/about");
    expect(og.type).toBe("website");
    expect(og.images).toEqual([
      { url: "https://rexyl.example/images/cat-woven.webp", alt: "Folded shirts" },
    ]);
    const twitter = metadata.twitter as Record<string, unknown>;
    expect(twitter.card).toBe("summary_large_image");
    expect(twitter.title).toBe("About Rexyl · Rexyl Textile Limited");
    expect(twitter.images).toEqual(["https://rexyl.example/images/cat-woven.webp"]);
  });

  it("supports an absolute homepage title and article timestamps", () => {
    process.env.APP_URL = "https://rexyl.example";
    const home = buildPageMetadata({
      title: "Rexyl Textile Limited — Apparel Sourcing & Desk",
      description: "Homepage description",
      path: "/",
      absoluteTitle: true,
    });
    expect(home.title).toEqual({ absolute: "Rexyl Textile Limited — Apparel Sourcing & Desk" });
    expect((home.openGraph as Record<string, unknown>).title).toBe(
      "Rexyl Textile Limited — Apparel Sourcing & Desk",
    );

    const article = buildPageMetadata({
      title: "Digital Product Passport",
      description: "Buyer guide",
      path: "/insights/digital-product-passport",
      type: "article",
      publishedTime: digitalProductPassport.publishedAt,
      modifiedTime: digitalProductPassport.updatedAt,
    });
    const og = article.openGraph as Record<string, unknown>;
    expect(og.type).toBe("article");
    expect(og.publishedTime).toBe("2026-12-20");
    expect(og.modifiedTime).toBe("2026-12-23");
  });
});

describe("structured data builders", () => {
  it("builds consistent organization, website and breadcrumb nodes", () => {
    process.env.APP_URL = "https://rexyl.example";
    const org = organizationSchema();
    const website = websiteSchema();
    const crumbs = breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Products", path: "/capabilities" },
      { name: "Knits", path: "/capabilities/knits" },
    ]);

    expect(org["@id"]).toBe("https://rexyl.example/#organization");
    expect(org.url).toBe("https://rexyl.example/");
    expect(website.publisher).toEqual({ "@id": "https://rexyl.example/#organization" });
    expect(website.potentialAction).toMatchObject({
      "@type": "SearchAction",
      target: { urlTemplate: "https://rexyl.example/catalogue?q={search_term_string}" },
    });
    expect(crumbs.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: "https://rexyl.example/" },
      {
        "@type": "ListItem",
        position: 2,
        name: "Products",
        item: "https://rexyl.example/capabilities",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "Knits",
        item: "https://rexyl.example/capabilities/knits",
      },
    ]);
  });

  it("builds collection, service, product and article nodes with absolute URLs", () => {
    process.env.APP_URL = "https://rexyl.example";

    const collection = collectionPageSchema({
      name: "Product Catalogue",
      description: "Catalogue description",
      path: "/catalogue",
      items: [{ name: "Polo", path: "/catalogue/heavyweight-jersey-polo", image: "/images/cat-knits.webp" }],
    });
    expect(collection["@type"]).toBe("CollectionPage");
    expect(collection.mainEntity).toMatchObject({
      "@type": "ItemList",
      numberOfItems: 1,
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Polo",
          url: "https://rexyl.example/catalogue/heavyweight-jersey-polo",
          image: "https://rexyl.example/images/cat-knits.webp",
        },
      ],
    });

    const service = serviceSchema({
      name: "Knits apparel sourcing",
      serviceType: "Knits sourcing",
      description: "Knits sourcing description",
      path: "/capabilities/knits",
      image: "/images/cat-knits.webp",
    });
    expect(service["@type"]).toBe("Service");
    expect(service.url).toBe("https://rexyl.example/capabilities/knits");
    expect(service.provider).toEqual({ "@id": "https://rexyl.example/#organization" });

    const product = productSchema(productFixture, "/catalogue/heavyweight-jersey-polo");
    expect(product["@type"]).toBe("Product");
    expect(product).toMatchObject({
      name: "Heavyweight Jersey Polo",
      sku: "RX-KN-001",
      url: "https://rexyl.example/catalogue/heavyweight-jersey-polo",
      image: ["https://rexyl.example/images/cat-knits.webp"],
      category: "Knits & Jersey",
      color: "Navy",
      size: "S, M, L",
      isPartOf: { "@id": "https://rexyl.example/catalogue#collection" },
    });
    expect(product.additionalProperty).toHaveLength(2);

    const article = articleSchema({
      headline: digitalProductPassport.title,
      description: digitalProductPassport.summary,
      path: "/insights/digital-product-passport",
      image: digitalProductPassport.image,
      datePublished: digitalProductPassport.publishedAt,
      dateModified: digitalProductPassport.updatedAt,
      section: digitalProductPassport.category,
    });
    expect(article["@type"]).toBe("Article");
    expect(article).toMatchObject({
      headline: digitalProductPassport.title,
      datePublished: "2026-12-20",
      dateModified: "2026-12-23",
      author: { "@id": "https://rexyl.example/#organization" },
      publisher: { "@id": "https://rexyl.example/#organization" },
      mainEntityOfPage: {
        "@id": "https://rexyl.example/insights/digital-product-passport#webpage",
        "@type": "WebPage",
      },
    });
  });

  it("serializes JSON-LD without allowing script breakouts", () => {
    const serialized = serializeJsonLd({
      name: "</script><script>alert('xss')</script>",
      separator: "\u2028\u2029&",
    });
    expect(serialized).not.toContain("</script>");
    expect(serialized).not.toContain("<script>");
    expect(serialized).toContain("\\u003c/script\\u003e");
    expect(serialized).toContain("\\u0026");
    expect(JSON.parse(serialized)).toEqual({
      name: "</script><script>alert('xss')</script>",
      separator: "\u2028\u2029&",
    });
  });
});

describe("sitemap and robots coverage", () => {
  it("includes every public route, category, product and the insight hub", () => {
    process.env.APP_URL = "https://rexyl.example";
    const entries = buildPublicSitemapEntries({
      products: [{ slug: "heavyweight-jersey-polo" }, { slug: "work glove" }],
      insightsEnabled: true,
      insightUpdatedAt: "2026-12-23",
    });
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain("https://rexyl.example/");
    expect(urls).toContain("https://rexyl.example/catalogue");
    expect(urls).toContain("https://rexyl.example/catalogue/heavyweight-jersey-polo");
    expect(urls).toContain("https://rexyl.example/catalogue/work%20glove");
    expect(urls).toContain("https://rexyl.example/capabilities");
    expect(urls).toContain("https://rexyl.example/capabilities/knits");
    expect(urls).toContain("https://rexyl.example/brief");
    expect(urls).toContain("https://rexyl.example/how-we-communicate");
    expect(urls).toContain("https://rexyl.example/materials");
    expect(urls).toContain("https://rexyl.example/insights");
    expect(urls).toContain("https://rexyl.example/insights/digital-product-passport");
    expect(urls).toContain("https://rexyl.example/about");
    expect(urls).toContain("https://rexyl.example/privacy");
    expect(urls).toContain("https://rexyl.example/terms");
    expect(entries.find((entry) => entry.url.endsWith("/insights/digital-product-passport"))?.lastModified)
      .toBe("2026-12-23");
    expect(urls.some((url) => url.includes("/admin") || url.includes("/customer"))).toBe(false);
  });

  it("omits experiment-only insight routes when the experiment is disabled", () => {
    process.env.APP_URL = "https://rexyl.example";
    const urls = buildPublicSitemapEntries({
      products: [],
      insightsEnabled: false,
    }).map((entry) => entry.url);
    expect(urls).not.toContain("https://rexyl.example/insights");
    expect(urls).not.toContain("https://rexyl.example/insights/digital-product-passport");
  });

  it("points robots.txt at the configured sitemap and keeps private routes out", () => {
    process.env.APP_URL = "https://rexyl.example";
    const result = robots();
    expect(result.sitemap).toBe("https://rexyl.example/sitemap.xml");
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    const disallow = rules.flatMap((rule: { disallow?: string | string[] }) => {
      if (Array.isArray(rule.disallow)) return rule.disallow;
      return rule.disallow ? [rule.disallow] : [];
    });
    expect(disallow).toEqual(
      expect.arrayContaining([
        "/admin",
        "/desk",
        "/staff",
        "/api",
        "/status",
        "/login",
        "/customer",
        "/accept-invitation",
      ]),
    );
  });
});
