import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AnalyticsPing } from "@/components/analytics-ping";
import { ContentPage } from "@/components/content-page";
import { JsonLd } from "@/components/json-ld";
import { categoryDetails, categoryHref, getCategoryDetail } from "@/content/categories";
import { site } from "@/content/site";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";
import { breadcrumbSchema, buildPageMetadata, collectionPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const capabilitiesTitle = "Products & capabilities";
const capabilitiesDescription =
  "Explore the apparel categories Rexyl sources from Bangladesh, search by product or fabric, and start a sourcing brief.";

export const metadata: Metadata = buildPageMetadata({
  title: capabilitiesTitle,
  description: capabilitiesDescription,
  path: "/capabilities",
  image: {
    url: "/images/cat-workwear.webp",
    alt: "Workwear, hi-vis and corporate garments from the Rexyl product catalogue",
  },
});

const CAPABILITY_SLUG_FOR_ROOT: Record<string, { slug: string; briefCode: string }> = {
  "cat-knit": { slug: "knits", briefCode: "KNITS" },
  "cat-knits": { slug: "knits", briefCode: "KNITS" },
  "cat-woven": { slug: "woven", briefCode: "WOVEN" },
  "cat-workwear": { slug: "workwear", briefCode: "OTHER" },
  "cat-terry-towel": { slug: "terry-towels", briefCode: "OTHER" },
  "cat-denim": { slug: "denim", briefCode: "DENIM" },
  "cat-sweaters": { slug: "sweaters", briefCode: "SWEATERS" },
};

const quickSearches = ["Trousers", "Jackets", "Sweatshirt", "Polo", "Workwear", "Towels"] as const;

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 10h12m-5-5 5 5-5 5" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.8 20c.7-3.6 3.5-5.6 7.2-5.6s6.5 2 7.2 5.6" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3.5 19 6v5.2c0 4.2-2.8 7.2-7 9.3-4.2-2.1-7-5.1-7-9.3V6l7-2.5Z" />
      <path d="m8.7 12 2.3 2.3 4.4-4.6" />
    </svg>
  );
}

function LayersIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12 4 8 4.2-8 4.2-8-4.2L12 4Z" />
      <path d="m4 12.2 8 4.2 8-4.2" />
      <path d="m4 16.2 8 4.2 8-4.2" />
    </svg>
  );
}

export default async function CapabilitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawQuery = typeof params.q === "string" ? params.q.trim() : "";
  const query = rawQuery.toLowerCase();

  const catalogueSnap = getPublicCatalogueSnapshot();
  const rootGroups = catalogueSnap.categories.filter((c) => c.depth === 1);
  const liveDivisions = rootGroups
    .map((root) => {
      const subcats = catalogueSnap.categories
        .filter((c) => c.parentId === root.id)
        .map((c) => c.name);
      const mapped = CAPABILITY_SLUG_FOR_ROOT[root.id];
      const detail = mapped ? getCategoryDetail(mapped.slug) : undefined;
      return {
        id: root.id,
        name: root.name,
        description: root.description ?? detail?.summary ?? "",
        examples: subcats.join(", ") || root.name,
        imageUrl: root.imageUrl ?? detail?.image ?? "/images/cat-workwear.webp",
        imageAlt: root.imageAlt ?? root.name,
        productCount: root.productCount,
        subcategoryCount: subcats.length,
        exploreHref: detail ? categoryHref(detail) : `/catalogue?category=${encodeURIComponent(root.id)}`,
        catalogueHref: `/catalogue?category=${encodeURIComponent(root.id)}`,
        briefHref: `/brief?category=${mapped?.briefCode ?? "OTHER"}`,
      };
    })
    .filter(
      (div) =>
        !query ||
        `${div.name} ${div.description} ${div.examples}`.toLowerCase().includes(query),
    );

  const totalResults = liveDivisions.length;
  const totalRoutes = rootGroups.length;

  return (
    <>
      <JsonLd
        data={[
          collectionPageSchema({
            name: capabilitiesTitle,
            description: capabilitiesDescription,
            path: "/capabilities",
            items: categoryDetails.map((category) => ({
              name: category.name,
              path: categoryHref(category),
              image: category.image,
            })),
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: capabilitiesTitle, path: "/capabilities" },
          ]),
        ]}
      />
      <ContentPage
        className="capabilities-page"
        eyebrow="Products & capabilities"
        title="What can we source for you?"
        lede="Start with a product category below. Each one explains what we make, what we confirm before sampling, and how to send your brief."
        cta={false}
      >
      <AnalyticsPing event="product_category_view" source="capabilities_page" />

      <section className="cap-search-panel" aria-labelledby="cap-search-title">
        <div className="cap-search-head">
          <div>
            <p className="k">Find your product</p>
            <h2 id="cap-search-title">What are you looking to make?</h2>
            <p>Search by product, fabric or programme — or pick a quick search.</p>
          </div>
          <p className="cap-search-summary">
            <strong className="num">{totalRoutes}</strong>
            <span>sourcing routes to explore</span>
          </p>
        </div>

        <form className="cap-search" method="get" action="/capabilities" role="search" aria-label="Search capabilities">
          <label className="sr-only" htmlFor="cap-filter-input">
            Search capabilities
          </label>
          <span className="cap-search-field">
            <SearchIcon />
            <input
              id="cap-filter-input"
              name="q"
              type="search"
              defaultValue={rawQuery}
              placeholder="Search products…"
              autoComplete="off"
            />
          </span>
          <button type="submit" className="btn btn-primary cap-search-submit">
            Search
          </button>
        </form>

        <div className="cap-search-chips">
          <span>Quick searches</span>
          {quickSearches.map((term) => (
            <Link key={term} href={`/capabilities?q=${encodeURIComponent(term.toLowerCase())}`}>
              {term}
            </Link>
          ))}
          {rawQuery ? (
            <Link href="/capabilities" className="cap-search-reset">
              Clear search
            </Link>
          ) : null}
        </div>
      </section>

      <section className="pub-cap-banner" aria-label="Interactive Product Catalogue">
        <div>
          <h2>Browse live styles by color variation, size run &amp; EN standard</h2>
          <p>
            Explore {catalogueSnap.products.length} published B2B styles across {catalogueSnap.categories.filter((c) => c.depth === 1).length} divisions —
            with interactive color swatches, size matrices, brand filters and one-click brief handoff.
          </p>
        </div>
        <Link href="/catalogue" className="btn btn-primary">
          Open Product Catalogue <ArrowRightIcon />
        </Link>
      </section>

      {rawQuery && totalResults > 0 ? (
        <p className="cap-query-status" role="status">
          <span>
            Showing <strong>{totalResults}</strong> {totalResults === 1 ? "result" : "results"} for{" "}
            <strong>“{rawQuery}”</strong>
          </span>
          <Link href="/capabilities">Clear search</Link>
        </p>
      ) : null}

      {liveDivisions.length > 0 ? (
        <section className="cap-section" id="core-categories" aria-labelledby="cap-core-title">
          <header className="cap-section-head">
            <div>
              <p className="k">Active divisions</p>
              <h2 id="cap-core-title">
                {rootGroups.length === 4 ? "Four" : rootGroups.length} categories we source directly.
              </h2>
            </div>
            <p className="cap-section-note">
              Synced live with the product catalogue ({catalogueSnap.products.length} styles). Open a division to explore specs, chat with the desk, or start a brief.
            </p>
          </header>

          <div className="cap-core-grid">
            {liveDivisions.map((div) => (
              <article className="cap-card" key={div.id}>
                <div className="cap-card-media" style={{ background: "#f8f8f6" }}>
                  <img
                    src={div.imageUrl}
                    alt={div.imageAlt}
                    loading="lazy"
                    style={{ width: "100%", height: "100%", objectFit: "contain", padding: "14px", display: "block" }}
                  />
                </div>

                <div className="cap-card-body">
                  <div>
                    <h3>{div.name}</h3>
                    <p className="cap-card-examples">
                      {div.productCount} {div.productCount === 1 ? "style" : "styles"} · {div.subcategoryCount} subcategories — {div.examples}
                    </p>
                  </div>

                  <div className="cap-card-actions">
                    <Link href={div.exploreHref} className="btn btn-primary btn-sm">
                      Discuss {div.name}
                    </Link>
                    <Link href={div.catalogueHref} className="btn btn-secondary btn-sm">
                      Browse styles
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {rawQuery && totalResults === 0 ? (
        <section className="cap-empty" role="status" aria-labelledby="cap-empty-title">
          <h2 id="cap-empty-title">No match for “{rawQuery}” yet.</h2>
          <p>
            That does not mean we cannot help. Describe the product or programme in your own words and a
            coordinator will confirm whether it fits a sourcing route.
          </p>
          <div className="cap-empty-actions">
            <Link href="/brief?category=OTHER" className="btn btn-primary btn-sm">
              Start an open brief
            </Link>
            <Link href="/capabilities" className="btn btn-secondary btn-sm">
              Clear search
            </Link>
          </div>
        </section>
      ) : null}

      <section className="cap-guide" aria-labelledby="cap-guide-title">
        <header className="cap-section-head">
          <div>
            <p className="k">Good to know</p>
            <h2 id="cap-guide-title">Clear answers, confirmed in writing.</h2>
          </div>
          <p className="cap-section-note">
            Every category is reviewed against your brief, the manufacturing partner and current audit status.
          </p>
        </header>

        <div className="cap-guide-grid">
          <article className="cap-guide-card">
            <span className="cap-guide-icon" aria-hidden="true">
              <PersonIcon />
            </span>
            <h3>One named contact</h3>
            <p>You work with one Rexyl coordinator from first brief through to delivery.</p>
          </article>

          <article className="cap-guide-card">
            <span className="cap-guide-icon" aria-hidden="true">
              <ShieldIcon />
            </span>
            <h3>No guesswork online</h3>
            <p>Price, capacity, lead time and certification are confirmed in writing, never estimated here.</p>
          </article>

          <article className="cap-guide-card">
            <span className="cap-guide-icon" aria-hidden="true">
              <LayersIcon />
            </span>
            <h3>Materials &amp; imports</h3>
            <p>Need imported fabric or yarn? We coordinate that route with the manufacturing partner.</p>
            <Link href="/materials" className="cap-mini-link">
              Read about materials <ArrowRightIcon />
            </Link>
          </article>
        </div>

        <div className="cap-help-band">
          <div>
            <h3>Not sure which category fits?</h3>
            <p>Describe your product in your own words. We will confirm the right route in writing.</p>
          </div>
          <div className="cap-help-actions">
            <Link href="/brief" className="btn btn-primary">
              Start a brief
            </Link>
            <Link href="/brief?category=OTHER" className="btn btn-secondary">
              Ask about another product
            </Link>
          </div>
        </div>
        </section>
      </ContentPage>
    </>
  );
}
