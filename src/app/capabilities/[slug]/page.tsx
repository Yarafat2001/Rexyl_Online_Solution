import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { CategoryChat } from "@/components/category-chat";
import { AnalyticsPing } from "@/components/analytics-ping";
import { JsonLd } from "@/components/json-ld";
import { PublicProductCard } from "@/components/public-catalogue/product-card";
import {
  filterProductsForCapabilitySlug,
  getPublicCatalogueSnapshot,
} from "@/lib/catalogue-public";
import { getCatalogueStore } from "@/lib/catalogue-store";
import {
  categoryBriefHref,
  categoryHref,
  getCategoryDetail,
} from "@/content/categories";
import { site } from "@/content/site";
import { breadcrumbSchema, buildPageMetadata, serviceSchema } from "@/lib/seo";

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = getCategoryDetail(slug);
  if (!category) return { title: "Category not found", robots: { index: false, follow: false } };
  return buildPageMetadata({
    title: `${category.name} sourcing`,
    description: `${category.summary} ${category.examples}. Explore the category details and ask the Rexyl desk a grounded question.`,
    path: categoryHref(category),
    image: { url: category.image, alt: category.imageAlt },
  });
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = getCategoryDetail(slug);
  if (!category) notFound();

  const briefHref = categoryBriefHref(category);
  const related = category.related
    .map((relatedSlug) => getCategoryDetail(relatedSlug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const pubSnapshot = getPublicCatalogueSnapshot();
  const store = getCatalogueStore();
  const visibleCats = store.listCategories({ includeHidden: false, includeDeleted: false });
  const rawPublished = store
    .listProducts({ status: "PUBLISHED" })
    .filter((p) => p.isVisible && !p.deletedAt);
  const matchingRawIds = new Set(
    filterProductsForCapabilitySlug(category.slug, rawPublished, visibleCats).map((p) => p.id),
  );
  const matchingProducts = pubSnapshot.products.filter((p) => matchingRawIds.has(p.id));
  const SLUG_TO_ROOT_ID: Record<string, string> = {
    knits: "cat-knit",
    woven: "cat-woven",
    workwear: "cat-workwear",
    "terry-towels": "cat-terry-towel",
  };
  const ROOT_ID_TO_CAP: Record<string, { slug: string; index: string }> = {
    "cat-knit": { slug: "knits", index: "01" },
    "cat-woven": { slug: "woven", index: "02" },
    "cat-workwear": { slug: "workwear", index: "03" },
    "cat-terry-towel": { slug: "terry-towels", index: "04" },
  };
  const liveRoot = pubSnapshot.categories.find((c) => c.id === SLUG_TO_ROOT_ID[category.slug]);
  const heroImageUrl = liveRoot?.imageUrl ?? matchingProducts[0]?.images[0]?.imageUrl ?? category.image;
  const heroImageAlt = liveRoot?.imageAlt ?? matchingProducts[0]?.name ?? category.imageAlt;

  const liveRelated = pubSnapshot.categories
    .filter((c) => c.depth === 1 && c.id !== liveRoot?.id)
    .map((root, idx) => {
      const cap = ROOT_ID_TO_CAP[root.id];
      const subNames = pubSnapshot.categories
        .filter((s) => s.parentId === root.id)
        .slice(0, 4)
        .map((s) => s.name);
      return {
        id: root.id,
        index: cap?.index ?? String(idx + 1).padStart(2, "0"),
        name: root.name,
        examples: `${root.productCount} styles · ${subNames.join(", ")}`,
        image: root.imageUrl ?? "/images/cat-workwear.webp",
        imageAlt: root.imageAlt ?? root.name,
        href: cap ? `/capabilities/${cap.slug}` : `/catalogue?category=${encodeURIComponent(root.id)}`,
      };
    });

  return (
    <div className="public-home category-page">
      <JsonLd
        data={[
          serviceSchema({
            name: `${category.name} apparel sourcing`,
            serviceType: `${category.name} sourcing`,
            description: `${category.summary} ${category.examples}.`,
            path: categoryHref(category),
            image: category.image,
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Products", path: "/capabilities" },
            { name: category.name, path: categoryHref(category) },
          ]),
        ]}
      />
      <SiteHeader />
      <main id="main">
        <section className="category-hero">
          <div className="container">
            <nav className="category-breadcrumb" aria-label="Breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <Link href="/capabilities">Products</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">{category.name}</span>
            </nav>

            <div className="category-hero-grid">
              <div className="category-hero-copy">
                <p className="home-eyebrow">
                  {category.isCore ? `Core category · ${category.index}` : "Additional product enquiry"}
                </p>
                <h1 className="category-hero-title">{category.name}</h1>
                <p className="category-hero-summary">{category.summary}</p>
                <p className="category-hero-intro">{category.intro}</p>

                <div className="category-hero-actions">
                  <Link href={briefHref} className="btn btn-primary">
                    Start a {category.name.toLowerCase()} brief <ArrowIcon />
                  </Link>
                  <a href="#category-chat" className="btn btn-ghost">
                    Ask about this category
                  </a>
                </div>

                <dl className="category-hero-facts">
                  <div>
                    <dt>Best for</dt>
                    <dd>{category.examples}</dd>
                  </div>
                  <div>
                    <dt>Confirmed in writing</dt>
                    <dd>{category.confirmations[0]}</dd>
                  </div>
                </dl>
              </div>

              <figure className="category-hero-visual">
                <div className="category-hero-image" style={{ background: "#f8f8f6" }}>
                  <img
                    src={heroImageUrl}
                    alt={heroImageAlt}
                    style={{ width: "100%", height: "100%", objectFit: "contain", padding: "18px", display: "block" }}
                  />
                  <span className="category-hero-badge">
                    <strong>{category.index}</strong>
                    <span>{category.isCore ? "Core category" : "Reviewed per brief"}</span>
                  </span>
                </div>
                <figcaption>
                  <span className="category-hero-caption-kicker">Sourcing note</span>
                  {category.assessmentNotes}
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="section category-overview" id="category-details">
          <div className="container">
            <div className="category-section-head">
              <div>
                <p className="k">At a glance</p>
                <h2>What this category covers.</h2>
              </div>
              <p>{category.assessmentNotes}</p>
            </div>

            <div className="category-focus-grid">
              {category.focus.map((item, index) => (
                <article key={item.label}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <h3>{item.label}</h3>
                  <p>{item.value}</p>
                </article>
              ))}
            </div>

            <div className="category-detail-grid">
              <div className="category-panel">
                <p className="k">Written confirmation</p>
                <h3>What we confirm before sampling</h3>
                <ul className="category-check-list">
                  {category.confirmations.map((item) => (
                    <li key={item}>
                      <span aria-hidden="true">
                        <svg viewBox="0 0 20 20" width="16" height="16" fill="none">
                          <path d="m4 10.5 4 4 8-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="category-panel category-panel-accent">
                <p className="k">Brief checklist</p>
                <h3>What to include in your brief</h3>
                <ul className="category-check-list">
                  {category.checklist.map((item) => (
                    <li key={item}>
                      <span aria-hidden="true">
                        <svg viewBox="0 0 20 20" width="16" height="16" fill="none">
                          <path d="M4 10h12M10 4v12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
                <Link href={briefHref} className="category-panel-link">
                  Open a pre-filled brief <ArrowIcon />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {matchingProducts.length > 0 ? (
          <section className="section pub-cap-products" aria-labelledby="cap-live-styles">
            <div className="container">
              <div className="between" style={{ marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
                <div>
                  <h2 id="cap-live-styles" style={{ marginBottom: 4 }}>
                    Active {category.name.toLowerCase()} styles in catalogue
                  </h2>
                  <p className="muted" style={{ margin: 0 }}>
                    Select color swatches on any style to preview SKUs and sizes, or open the full interactive catalogue for EN standard and brand filters.
                  </p>
                </div>
                <Link href="/catalogue" className="btn btn-primary btn-sm">
                  Open full catalogue <ArrowIcon />
                </Link>
              </div>
              <div className="pub-product-grid">
                {matchingProducts.map((product) => (
                  <PublicProductCard key={product.id} product={product} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="category-chat-section" id="category-chat">
          <div className="container">
            <div className="category-chat-heading">
              <div>
                <p className="k">ASK Rexyl</p>
                <h2>Questions about {category.name.toLowerCase()}?</h2>
                <p>
                  Use the desk assistant for category, process and materials questions. It answers from approved Rexyl
                  documentation and cites what it used.
                </p>
              </div>
              <aside className="category-chat-note">
                <strong>Grounded by design</strong>
                <p>
                  Prices, MOQs, lead times and factory capability are confirmed in writing by a named coordinator — never
                  guessed in chat.
                </p>
              </aside>
            </div>

            <CategoryChat
              categoryName={category.name}
              categoryCode={category.code}
              categorySlug={category.slug}
              prompts={category.chatPrompts}
              briefHref={briefHref}
            />
          </div>
        </section>

        {liveRelated.length > 0 ? (
          <section className="section category-related">
            <div className="container">
              <div className="home-section-heading">
                <div>
                  <p className="k">Keep exploring</p>
                  <h2>Related categories.</h2>
                </div>
                <Link href="/capabilities" className="home-text-link">
                  All capabilities <ArrowIcon />
                </Link>
              </div>
              <div className="category-related-grid">
                {liveRelated.map((item) => (
                  <Link key={item.id} href={item.href} className="category-related-card">
                    <span className="category-related-image">
                      <img src={item.image} alt={item.imageAlt} loading="lazy" />
                    </span>
                    <span className="category-related-body">
                      <span className="category-related-index">{item.index}</span>
                      <strong>{item.name}</strong>
                      <span className="category-related-examples">{item.examples}</span>
                      <span className="category-related-link">
                        Explore category <ArrowIcon />
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="band home-cta category-cta">
          <div className="container home-cta-inner">
            <div>
              <h2>Ready to take {category.name.toLowerCase()} forward?</h2>
              <p>
                Start with a structured brief. You get a reference number immediately and a written reply from the Dhaka
                desk.
              </p>
            </div>
            <div className="home-cta-actions">
              <Link href={briefHref} className="btn btn-wh">
                Start your brief <ArrowIcon />
              </Link>
              <a href={`mailto:${site.email}`} className="btn btn-dark">
                Email the desk
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <AnalyticsPing event="product_category_view" source={`category_page:${category.slug}`} />
    </div>
  );
}
