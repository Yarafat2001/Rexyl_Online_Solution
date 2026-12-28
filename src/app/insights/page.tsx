import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { digitalProductPassport } from "@/content/insights";
import { breadcrumbSchema, buildPageMetadata, collectionPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const insightsTitle = "Insights for apparel buyers";
const insightsDescription =
  "Practical sourcing, compliance and product-data guides for international apparel buyers working with Bangladesh.";

export const metadata: Metadata = buildPageMetadata({
  title: insightsTitle,
  description: insightsDescription,
  path: "/insights",
  image: {
    url: "/media/dpp-six-parts-poster.jpg",
    alt: "Digital Product Passport six-area framework illustration from Rexyl Textile Limited",
  },
});

export default function InsightsPage() {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();

  return (
    <div className="public-home experiment-article-page">
      <JsonLd
        data={[
          collectionPageSchema({
            name: insightsTitle,
            description: insightsDescription,
            path: "/insights",
            items: [
              {
                name: digitalProductPassport.title,
                path: "/insights/digital-product-passport",
                image: digitalProductPassport.image,
              },
            ],
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Insights", path: "/insights" },
          ]),
        ]}
      />
      <SiteHeader />
      <main id="main">
        <header className="experiment-article-hero">
          <div className="container">
            <nav className="category-breadcrumb" aria-label="Breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">Insights</span>
            </nav>
            <div className="experiment-article-hero-copy" style={{ maxWidth: 760 }}>
              <p className="k">Insights</p>
              <h1>Perspectives for apparel buyers.</h1>
              <p className="experiment-article-summary">{insightsDescription}</p>
            </div>
          </div>
        </header>

        <section className="experiment-insights" aria-label="Insight articles">
          <div className="container">
            <Link
              href="/insights/digital-product-passport"
              className="experiment-story-card"
            >
              <div className="experiment-story-image">
                <img src={digitalProductPassport.image} alt={digitalProductPassport.imageAlt} loading="lazy" />
              </div>
              <div className="experiment-story-copy">
                <p className="experiment-story-category">{digitalProductPassport.category}</p>
                <h2>{digitalProductPassport.title}</h2>
                <p className="experiment-story-summary">{digitalProductPassport.cardSummary}</p>
                <span className="experiment-story-link">Read the insight</span>
              </div>
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
