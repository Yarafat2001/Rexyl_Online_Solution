import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { DppExplorer } from "@/components/dpp-explorer";
import { DppProductVisual } from "@/components/dpp-product-visual";
import { digitalProductPassport } from "@/content/insights";

export const metadata: Metadata = {
  title: digitalProductPassport.title,
  description: digitalProductPassport.summary,
  robots: { index: false, follow: true },
};

export default function DigitalProductPassportPage() {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") notFound();

  return (
    <div className="public-home experiment-article-page">
      <SiteHeader />
      <main id="main">
        <header className="experiment-article-hero">
          <div className="container">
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
                <DppProductVisual
                  areas={digitalProductPassport.areas}
                  productName={digitalProductPassport.example.name}
                  productMeta={digitalProductPassport.example.meta}
                />
              </div>
            </div>

            <div className="dpp-takeaways" aria-label="Report key points">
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
              <div className="dpp-explorer-wrap">
                <DppExplorer areas={digitalProductPassport.areas} example={digitalProductPassport.example} />
              </div>
              <div className="experiment-publication-note">
                <div>
                  <h3>How a batch passport becomes public</h3>
                  <p>{digitalProductPassport.publicationNote}</p>
                  <p className="small">
                    The current resolver supports batch/lot identity; item-level serial numbers are not part of this
                    workflow.
                  </p>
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
