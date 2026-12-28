import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { JsonLd } from "@/components/json-ld";
import { DppHeroVideo } from "@/components/dpp-hero-video";
import { digitalProductPassport } from "@/content/insights";
import { articleSchema, breadcrumbSchema, buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

const insightPath = "/insights/digital-product-passport";
const insightOgImage = "/media/dpp-six-parts-poster.jpg";
const insightOgImageAlt =
  "Digital Product Passport six-area framework illustration from Rexyl Textile Limited";

export const metadata: Metadata = buildPageMetadata({
  title: digitalProductPassport.title,
  description: digitalProductPassport.summary,
  path: insightPath,
  image: { url: insightOgImage, alt: insightOgImageAlt },
  type: "article",
  publishedTime: digitalProductPassport.publishedAt,
  modifiedTime: digitalProductPassport.updatedAt,
  keywords: [
    "Digital Product Passport",
    "EU ESPR",
    "Bangladesh apparel",
    "RMG exports",
    "product traceability",
  ],
});

function AreaIcon({ index }: { index: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {index === 0 ? (
        <>
          <rect x="5" y="6" width="22" height="20" rx="2" />
          <path d="M5 12h22M11 6v6m6-6v6m6-6v6M9 18h14M9 22h9" />
        </>
      ) : null}
      {index === 1 ? (
        <>
          <path d="M5 26V14l7 4v-4l7 4v-7h8v15H5Z" />
          <path d="M11 26v-4m6 4v-4m6-11V7m-3 0h6" />
        </>
      ) : null}
      {index === 2 ? (
        <>
          <circle cx="7" cy="8" r="2.5" />
          <circle cx="25" cy="24" r="2.5" />
          <circle cx="24" cy="7" r="2.5" />
          <circle cx="8" cy="24" r="2.5" />
          <path d="M10 8h7a5 5 0 0 1 5 5v8m-12 3h7a5 5 0 0 0 5-5v-2" />
        </>
      ) : null}
      {index === 3 ? (
        <>
          <path d="M26 5C14 5 7 9 7 17a8 8 0 0 0 8 8c8 0 12-8 11-20Z" />
          <path d="M6 27c4-7 9-11 16-15" />
        </>
      ) : null}
      {index === 4 ? (
        <>
          <path d="M26 12a10 10 0 0 0-17-5L6 10m0 0V5m0 5h5" />
          <path d="M6 20a10 10 0 0 0 17 5l3-3m0 0v5m0-5h-5" />
        </>
      ) : null}
      {index === 5 ? (
        <>
          <path d="M4 13h24l-3 12H7L4 13Z" />
          <path d="M8 17c2 0 2 2 4 2s2-2 4-2 2 2 4 2 2-2 4-2M11 8l5 4 5-4" />
        </>
      ) : null}
    </svg>
  );
}

export default function DigitalProductPassportPage() {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();

  return (
    <div className="public-home experiment-article-page">
      <JsonLd
        data={[
          articleSchema({
            headline: digitalProductPassport.title,
            description: digitalProductPassport.summary,
            path: insightPath,
            image: insightOgImage,
            datePublished: digitalProductPassport.publishedAt,
            dateModified: digitalProductPassport.updatedAt,
            section: digitalProductPassport.category,
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Insights", path: "/insights" },
            { name: "Digital Product Passport", path: insightPath },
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
              <Link href="/insights">Insights</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">Digital Product Passport</span>
            </nav>
            <div className="experiment-article-hero-grid">
              <div className="experiment-article-hero-copy">
                <p className="k">{digitalProductPassport.eyebrow}</p>
                <h1>{digitalProductPassport.title}</h1>
                <p className="experiment-article-summary">{digitalProductPassport.summary}</p>
                <Link href="#product-information-areas" className="experiment-article-jump">
                  Explore the six readiness areas
                  <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
                    <path
                      d="M10 3.5v12m-5-5 5 5 5-5"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Link>
              </div>
              <div className="experiment-article-visual">
                <DppHeroVideo productName={digitalProductPassport.example.name} areas={digitalProductPassport.areas} />
              </div>
            </div>

            <div className="dpp-takeaways" aria-label="Digital Product Passport key points">
              {digitalProductPassport.takeaways.map((item, index) => (
                <article key={item.title}>
                  <span className="num">{String(index + 1).padStart(2, "0")}</span>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </header>

        <article className="experiment-article">
          <section className="experiment-article-section" id="product-information-areas">
            <div className="container">
              <p className="experiment-source-label">{digitalProductPassport.frameworkEyebrow}</p>
              <h2>{digitalProductPassport.frameworkTitle}</h2>
              <p className="experiment-section-intro">{digitalProductPassport.moduleIntro}</p>
              <div className="experiment-area-grid">
                {digitalProductPassport.areas.map((area, index) => (
                  <section className="experiment-area-card" key={area.title}>
                    <div className="experiment-area-card-mark">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <div className="experiment-area-card-icon">
                        <AreaIcon index={index} />
                      </div>
                    </div>
                    <h3>{area.title}</h3>
                    <p className="experiment-area-description">{area.description}</p>
                    <div className="experiment-module-note">
                      <strong>In Rexyl’s current module:</strong>
                      <p>{area.moduleCoverage}</p>
                    </div>
                  </section>
                ))}
              </div>
              <div className="experiment-publication-note">
                <div>
                  <h3>How a batch passport becomes public</h3>
                  <p>{digitalProductPassport.publicationNote}</p>
                </div>
                <Link href="/brief" className="btn btn-primary btn-sm">
                  Discuss a passport workflow
                </Link>
              </div>
            </div>
          </section>

          <section className="experiment-article-section" id="regulatory-status">
            <div className="container experiment-advice-grid">
              <div>
                <p className="experiment-source-label">{digitalProductPassport.advisoryEyebrow}</p>
                <h2>{digitalProductPassport.advisoryTitle}</h2>
                <p>{digitalProductPassport.advice}</p>
              </div>
              <aside className="experiment-status" aria-labelledby="experiment-status-title">
                <h3 id="experiment-status-title">Regulatory status</h3>
                <p>{digitalProductPassport.status}</p>
                <p className="experiment-status-disclaimer">{digitalProductPassport.disclaimer}</p>
              </aside>
            </div>
          </section>

          <section className="experiment-article-cta">
            <div className="container">
              <div>
                <h2>Planning an apparel programme?</h2>
                <p>Share your requirements with the Rexyl desk.</p>
              </div>
              <Link href="/brief" className="btn wh">
                Start an inquiry
              </Link>
            </div>
          </section>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
