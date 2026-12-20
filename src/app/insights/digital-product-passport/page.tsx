import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { DppExplorer } from "@/components/dpp-explorer";
import { digitalProductPassport } from "@/content/insights";

export const metadata: Metadata = {
  title: digitalProductPassport.title,
  description: digitalProductPassport.summary,
  robots: { index: false, follow: true },
};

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
      <SiteHeader />
      <main id="main">
        <header className="experiment-article-hero">
          <div className="container experiment-article-hero-grid">
            <div className="experiment-article-hero-copy">
              <p className="k">{digitalProductPassport.eyebrow}</p>
              <h1>{digitalProductPassport.title}</h1>
              <p className="experiment-article-summary">{digitalProductPassport.summary}</p>
              <Link href="#product-information-areas" className="experiment-article-jump">
                Explore the six readiness areas
                <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
                  <path d="M10 3.5v12m-5-5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
            <figure className="experiment-article-visual">
              <div className="experiment-article-image-frame">
                <div className="experiment-article-image-main">
                  <Image
                    src={digitalProductPassport.image}
                    alt={digitalProductPassport.imageAlt}
                    width={896}
                    height={1200}
                    sizes="(min-width: 1000px) 46vw, 100vw"
                    loading="eager"
                    fetchPriority="high"
                  />
                </div>
                <div className="experiment-article-image-inset">
                  <Image
                    src="/images/cat-denim.jpg"
                    alt=""
                    width={896}
                    height={1200}
                    sizes="(min-width: 1000px) 18vw, 36vw"
                    loading="lazy"
                  />
                </div>
                <div className="experiment-article-image-badge" aria-hidden="true">
                  <strong>06</strong>
                  <span>readiness areas<br />batch-level lens</span>
                </div>
              </div>
              <figcaption>
                Illustrative imagery only; no specific Rexyl site, batch, or certificate is shown.
              </figcaption>
            </figure>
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
                      <div className="experiment-area-card-icon"><AreaIcon index={index} /></div>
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
                  <p className="small">
                    The current resolver supports batch/lot identity; item-level serial numbers are not part of this workflow.
                  </p>
                </div>
                <Link href="/brief" className="btn btn-primary btn-sm">Discuss a passport workflow</Link>
              </div>
            </div>
          </section>

          <section className="experiment-article-section">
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

          <section className="experiment-article-section experiment-briefing" id="visual-briefing">
            <div className="container">
              <div className="experiment-briefing-head">
                <div>
                  <p className="experiment-source-label">{digitalProductPassport.mediaEyebrow}</p>
                  <h2>{digitalProductPassport.mediaTitle}</h2>
                </div>
                <p>{digitalProductPassport.mediaBody}</p>
              </div>
              <DppExplorer areas={digitalProductPassport.areas} />
              <div className="experiment-briefing-foot">
                <p>
                  This visual briefing is an illustrative map of Rexyl&rsquo;s current batch-level module. It does not show a
                  live batch, an EU registry entry or a declaration of conformity.
                </p>
                <Link href="/brief" className="btn btn-primary btn-sm">Request a live demo</Link>
              </div>
            </div>
          </section>

          <section className="experiment-article-cta">
            <div className="container">
              <div>
                <h2>Planning an apparel programme?</h2>
                <p>Share your requirements with the Rexyl desk.</p>
              </div>
              <Link href="/brief" className="btn wh">Start an inquiry</Link>
            </div>
          </section>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
