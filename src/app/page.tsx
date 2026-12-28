import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { AnalyticsPing } from "@/components/analytics-ping";
import { JsonLd } from "@/components/json-ld";
import { site } from "@/content/site";
import { communicationSteps } from "@/content/communication-steps";
import { digitalProductPassport } from "@/content/insights";
import { ArrowIcon, MaterialGlyph } from "@/components/home/home-icons";
import { HeroGallery } from "@/components/home/hero-gallery";
import { ProductBrowser, type HomeDivisionItem } from "@/components/home/product-browser";
import { DemoVideo } from "@/components/home/demo-video";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";
import { buildPageMetadata, webPageSchema } from "@/lib/seo";

export const dynamic = "force-dynamic";

const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";

const homeTitle = "Rexyl Textile Limited — Apparel Sourcing & Desk";
const homeDescription =
  "Bangladesh-based apparel sourcing company coordinating knit, woven, denim and sweater programmes for international buyers with clear written communication.";

export const metadata: Metadata = buildPageMetadata({
  title: homeTitle,
  description: homeDescription,
  path: "/",
  absoluteTitle: true,
  image: {
    url: "/images/cat-workwear.webp",
    alt: "Workwear, hi-vis and corporate garments from the Rexyl product catalogue",
  },
});

export default function HomePage() {
  const catalogueSnap = getPublicCatalogueSnapshot();
  const homeDivisions: HomeDivisionItem[] = catalogueSnap.categories
    .filter((c) => c.depth === 1)
    .map((root) => ({
      id: root.id,
      name: root.name,
      slug: root.slug,
      description: root.description ?? "",
      imageUrl: root.imageUrl ?? "/images/cat-workwear.webp",
      imageAlt: root.imageAlt ?? root.name,
      productCount: root.productCount,
      subcategories: catalogueSnap.categories
        .filter((child) => child.parentId === root.id)
        .map((child) => child.name),
      href: `/catalogue?category=${encodeURIComponent(root.id)}`,
    }));

  const CAPABILITY_ROUTE_MAP: Record<string, string> = {
    "cat-knit": "/capabilities/knits",
    "cat-knits": "/capabilities/knits",
    "cat-woven": "/capabilities/woven",
    "cat-workwear": "/capabilities/workwear",
    "cat-terry-towel": "/capabilities/terry-towels",
    "cat-denim": "/capabilities/denim",
    "cat-sweaters": "/capabilities/sweaters",
  };
  const heroDivisions = homeDivisions.map((div) => ({
    ...div,
    href: CAPABILITY_ROUTE_MAP[div.id] ?? div.href,
  }));

  const featuredProducts = [
    ...catalogueSnap.products.filter((p) => p.isNewArrival),
    ...catalogueSnap.products.filter((p) => !p.isNewArrival),
  ].slice(0, 4);

  const processSteps = experimentEnabled
    ? communicationSteps.map((step, index) => ({
        number: String(index + 1).padStart(2, "0"),
        phase: step.phase,
        title: step.title,
        body: step.summary,
      }))
    : site.howWeWork.steps.map((step, index) => ({
        number: step.n,
        phase: ["You share", "We match", "We align", "We track"][index] ?? "Stage",
        title: step.title,
        body: step.body,
      }));

  return (
    <div className={`public-home${experimentEnabled ? " experiment-home" : ""}`}>
      <JsonLd
        data={webPageSchema({
          type: "WebPage",
          name: homeTitle,
          description: homeDescription,
          path: "/",
        })}
      />
      <SiteHeader />
      <main id="main">
        <section className="home-hero" id="home">
          <div className="container home-hero-grid">
            <div className="home-hero-copy">
              <p className="home-eyebrow">{site.hero.eyebrow.value}</p>
              <h1 className="home-hero-title">
                <span>Let’s make</span>
                <span>your next</span>
                <span>collection</span>
                <em>happen.</em>
              </h1>
              <p className="home-hero-sub">
                {site.hero.sub}
              </p>
              <p className="home-hero-promise">One named coordinator. Clear written steps.</p>
              <div className="home-hero-actions">
                <Link href="/brief" className="btn btn-primary">
                  Start an inquiry <ArrowIcon />
                </Link>
                <Link href="/catalogue" className="btn btn-ghost">
                  Explore products
                </Link>
              </div>
              <ul className="home-hero-stats" aria-label="Rexyl at a glance">
                {site.hero.stats.map((stat) => (
                  <li key={stat.label}>
                    <strong className="num">{stat.value}</strong>
                    <span>{stat.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <HeroGallery divisions={heroDivisions} />
          </div>
        </section>

        <section className="home-section home-process" id="how">
          <div className="container">
            <div className="home-process-head">
              <div className="home-process-heading">
                <p className="k">How we work</p>
                <h2>
                  One clear process, from brief to <em>follow-through.</em>
                </h2>
              </div>
              <div className="home-process-aside">
                <p className="home-process-lede">
                  {experimentEnabled
                    ? "Six clear stages, from first brief to delivery. Every stage is confirmed in writing."
                    : "Four clear stages, one accountable desk. Every decision is confirmed in writing."}
                </p>
                <Link href="/how-we-communicate" className="home-process-link">
                  See how each step works <ArrowIcon />
                </Link>
              </div>
            </div>

            <div className="home-process-board">
              <ol
                className={`home-process-steps${experimentEnabled ? " experiment-process-grid" : ""}`}
                aria-label="Rexyl sourcing process"
              >
                {processSteps.map((step) => (
                  <li key={step.title}>
                    <div className="home-process-step-top">
                      <span className="home-process-num num">{step.number}</span>
                      <span className="home-process-phase">{step.phase}</span>
                    </div>
                    <h3>{step.title}</h3>
                    <p className="home-process-copy">{step.body}</p>
                  </li>
                ))}
              </ol>

              <ul className="home-process-proof" aria-label="Rexyl sourcing standards">
                {site.hero.trust.map((item) => (
                  <li key={item}>
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      viewBox="0 0 20 20"
                      width="17"
                      height="17"
                      fill="none"
                    >
                      <circle cx="10" cy="10" r="8.2" stroke="currentColor" strokeOpacity="0.32" strokeWidth="1.2" />
                      <path
                        d="m6.4 10.2 2.4 2.4 4.8-5"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="products" className="home-section home-products">
          <div className="container">
            <div className="home-section-heading">
              <div>
                <p className="k">Product Catalogue</p>
                <h2>{homeDivisions.length === 4 ? "Four" : homeDivisions.length} core apparel &amp; textile divisions.</h2>
                <p>Explore active categories, color variations and size runs — or send any style straight into a written brief.</p>
              </div>
              <Link href="/catalogue" className="home-text-link">
                Open full catalogue <ArrowIcon />
              </Link>
            </div>

            <ProductBrowser divisions={homeDivisions} featuredProducts={featuredProducts} />
          </div>
        </section>

        <section className="mat home-section home-materials" id="materials">
          <div className="container">
            <div className="home-section-heading">
              <div>
                <p className="k">{site.materials.kicker}</p>
                <h2>{site.materials.title}</h2>
                <p>{site.materials.body}</p>
              </div>
              <Link href="/materials" className="home-text-link">
                Materials &amp; trims <ArrowIcon />
              </Link>
            </div>
            <div className="home-materials-route" aria-label="How imported materials are coordinated">
              {site.materials.route.map((step, index) => (
                <article key={step.label}>
                  <span className="home-materials-route-num">{String(index + 1).padStart(2, "0")}</span>
                  <strong>{step.label}</strong>
                  <p>{step.body}</p>
                </article>
              ))}
            </div>
            <div className="mg">
              {site.materials.cards.map((card, index) => (
                <Link key={card.number} href="/brief?fabric=REXYL" className="mc">
                  <span className="home-material-top">
                    <span className="home-material-number">0{index + 1}</span>
                    <span className="home-material-icon">
                      <MaterialGlyph index={index} />
                    </span>
                  </span>
                  <h3>{card.title}</h3>
                  <p>{card.body}</p>
                  <span className="home-material-link">Discuss this in your brief <ArrowIcon /></span>
                </Link>
              ))}
            </div>
            <aside className="home-materials-policy">
              <p className="home-materials-policy-title">{site.standard.calloutTitle}</p>
              <p>{site.standard.callout}</p>
            </aside>
          </div>
        </section>

        {experimentEnabled ? (
          <section className="home-section experiment-insights" id="insights">
            <div className="container">
              <div className="home-section-heading">
                <div>
                  <p className="k">Insights</p>
                  <h2>Perspectives for apparel buyers.</h2>
                </div>
                <Link href="/insights" className="home-text-link">
                  All insights <ArrowIcon />
                </Link>
              </div>
              <Link
                href="/insights/digital-product-passport"
                className="experiment-story-card"
              >
                <div className="experiment-story-image">
                  <img src={digitalProductPassport.image} alt={digitalProductPassport.imageAlt} loading="lazy" />
                </div>
                <div className="experiment-story-copy">
                  <p className="experiment-story-category">{digitalProductPassport.category}</p>
                  <h3>{digitalProductPassport.title}</h3>
                  <p className="experiment-story-summary">{digitalProductPassport.cardSummary}</p>
                  <span className="experiment-story-link">Read the insight <ArrowIcon /></span>
                </div>
              </Link>
            </div>
          </section>
        ) : null}

        <section className="home-section home-media-demo" id="media-demo">
          <div className="container">
            <div className="home-section-heading">
              <div>
                <p className="k">{site.mediaDemo.kicker}</p>
                <h2>{site.mediaDemo.title}</h2>
                <p>{site.mediaDemo.intro}</p>
              </div>
            </div>
            <div className="home-media-demo-grid">
              <DemoVideo />
              <aside className="home-media-records" aria-label="Demo documentation and social links">
                <p className="k">Source checklist</p>
                <h3>Proof first. Links only when verified.</h3>
                <div className="home-media-record-list">
                  {site.mediaDemo.records.map((record) => (
                    <article key={record.title}>
                      <div>
                        <h4>{record.title}</h4>
                        <span>{record.status}</span>
                      </div>
                      <p>{record.detail}</p>
                    </article>
                  ))}
                </div>
                <p className="home-media-demo-note">{site.mediaDemo.note}</p>
              </aside>
            </div>
          </div>
        </section>

        <section className="home-section home-why" id="why">
          <div className="container">
            <div className="home-section-heading">
              <div>
                <p className="k">Why Rexyl</p>
                <h2>{site.why.title}</h2>
              </div>
            </div>
            <div className="home-why-grid">
              {site.why.reasons.map((reason) => (
                <article key={reason.n}>
                  <span>{reason.n}</span>
                  <h3>{reason.title}</h3>
                  <p>{reason.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="home-section home-about" id="about">
          <div className="container home-about-grid">
            <div className="home-about-story">
              <p className="k">About Rexyl</p>
              <blockquote>“{site.director.quote}”</blockquote>
              <p className="home-director-name">{site.director.name}</p>
              <p className="home-director-role">{site.director.role}</p>
              <Link href="/about" className="home-text-link">
                About Rexyl &amp; our operations <ArrowIcon />
              </Link>
            </div>
            <div className="home-contact">
              <h2>Dhaka desk</h2>
              <dl>
                <dt>Office</dt><dd>{site.address}</dd>
                <dt>Hours</dt><dd>{site.hours}</dd>
                <dt>Email</dt><dd><a href={`mailto:${site.email}`}>{site.email}</a></dd>
                <dt>Phone</dt><dd><a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a></dd>
              </dl>
            </div>
          </div>
        </section>

        <section className="band home-cta" id="inquiry">
          <div className="container home-cta-inner">
            <div>
              <h2>{site.finalCta.title}</h2>
              <p>{site.finalCta.sub}</p>
            </div>
            <div className="home-cta-actions">
              <Link href="/brief" className="btn btn-wh">
                {site.finalCta.button} <ArrowIcon />
              </Link>
              <a href={`mailto:${site.email}`} className="btn btn-dark">Email the desk</a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
      <AnalyticsPing event="page_view" />
    </div>
  );
}
