import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { JsonLd } from "@/components/json-ld";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";
import { CatalogueBrowser } from "@/components/public-catalogue/catalogue-browser";
import { breadcrumbSchema, buildPageMetadata, collectionPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const catalogueTitle = "Product Catalogue";
const catalogueDescription =
  "Explore B2B workwear, corporate garments, safety footwear, PPE gloves, helmets, textiles and accessories by category, color variation, size, brand and EN certification.";

export const metadata: Metadata = buildPageMetadata({
  title: catalogueTitle,
  description: catalogueDescription,
  path: "/catalogue",
  image: {
    url: "/images/cat-workwear.webp",
    alt: "Workwear and hi-vis collection arranged in the Rexyl catalogue",
  },
  keywords: ["apparel catalogue", "workwear", "corporate garments", "textile sourcing", "Bangladesh apparel"],
});

export default async function PublicCataloguePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialCategory = typeof params.category === "string" ? params.category : "";
  const initialQuery = typeof params.q === "string" ? params.q : "";
  const initialBrand = typeof params.brand === "string" ? params.brand : "";

  const snapshot = getPublicCatalogueSnapshot();
  const rootCount = snapshot.categories.filter((c) => c.depth === 1).length;

  return (
    <div className="public-home pub-catalogue-shell">
      <JsonLd
        data={[
          collectionPageSchema({
            name: catalogueTitle,
            description: catalogueDescription,
            path: "/catalogue",
            items: snapshot.products.map((product) => ({
              name: product.name,
              path: `/catalogue/${product.slug}`,
              image: (product.images.find((img) => img.isPrimary) ?? product.images[0])?.imageUrl,
            })),
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: catalogueTitle, path: "/catalogue" },
          ]),
        ]}
      />
      <SiteHeader />
      <main id="main">
        <section className="pub-hero">
          <div className="container">
            <nav className="category-breadcrumb" aria-label="Breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">Product Catalogue</span>
            </nav>

            <div className="pub-hero-row">
              <div className="pub-hero-copy">
                <h1>Products &amp; Catalogue</h1>
                <p>
                  Explore {rootCount} core apparel &amp; textile divisions — filter by subcategory, color swatch,
                  size run, programme line and EN standard, then open any style to inspect specifications and start a brief.
                </p>
              </div>
              <div className="pub-hero-actions">
                <Link href="/capabilities" className="btn btn-sm">
                  Sourcing guide
                </Link>
                <Link href="/brief" className="btn btn-primary btn-sm">
                  Start custom brief
                </Link>
              </div>
            </div>
          </div>
        </section>

        <CatalogueBrowser
          snapshot={snapshot}
          initialCategory={initialCategory}
          initialQuery={initialQuery}
          initialBrand={initialBrand}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
