import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { CapabilityRecommender } from "@/components/capability-recommender";
import { AssistantPanel } from "@/components/assistant-panel";
import { RexylMark } from "@/components/brand-logo";
import { AnalyticsPing } from "@/components/analytics-ping";
import { site } from "@/content/site";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        {/* ------------------------------------------------------------ Hero */}
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <p className="eyebrow">{site.hero.eyebrow.value}</p>
              <h1>
                {site.hero.leadTitle}{" "}
                <span className="it">{site.hero.emphasisWord}</span>
              </h1>
              <p className="lede">{site.hero.sub}</p>

              <div className="hero-actions">
                <Link href="/brief" className="btn btn-primary">
                  {site.hero.primaryCta}
                </Link>
                <a href="#standard" className="btn">
                  {site.hero.secondaryCta}
                </a>
              </div>

              <div className="hero-trust">
                {site.hero.trust.map((point) => (
                  <span key={point}>— {point}</span>
                ))}
              </div>

              <div className="hero-metrics">
                {site.hero.stats.map((stat) => (
                  <div className="hero-metric" key={stat.label}>
                    <strong className="num">{stat.value}</strong>
                    <span>{stat.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="hero-frame">
              <img
                src="/images/hero-atelier.jpg"
                alt="Apparel fabric inspection and garment coordination at Rexyl Textile Limited in Dhaka"
              />
              <div className="hero-frame-badge">
                <RexylMark size={24} />
                <div>
                  <strong style={{ display: "block", fontSize: "0.86rem", lineHeight: 1.2 }}>
                    Dhaka Desk · {site.hours.split("·")[0]?.trim()}
                  </strong>
                  <span className="small muted" style={{ fontSize: "0.78rem" }}>
                    One named coordinator per brief
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------- 1. Communication Standard */}
        <section className="section" id="standard">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.standard.kicker}</p>
              <h2>
                Six steps. Clear responsibilities.{" "}
                <span className="it">Defined timing.</span>
              </h2>
              <p>{site.standard.intro}</p>
            </div>

            <div className="steps-grid">
              {site.standard.steps.map((step) => (
                <article className="step-card" key={step.n}>
                  <p className="step-card-num num">Step 0{step.n}</p>
                  <h3>{step.name}</h3>
                  <dl>
                    <div>
                      <dt>What you share</dt>
                      <dd>{step.you}</dd>
                    </div>
                    <div>
                      <dt>What Rexyl returns</dt>
                      <dd>{step.we}</dd>
                    </div>
                    <div>
                      <dt>Timing</dt>
                      <dd>{step.timing}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>

            <div className="callout" style={{ marginTop: 22, borderTopColor: "var(--red)", background: "var(--surface)" }}>
              <div className="between" style={{ alignItems: "flex-start", gap: 16 }}>
                <div>
                  <strong style={{ display: "block", marginBottom: 4 }}>{site.standard.calloutTitle}</strong>
                  <p className="small muted" style={{ margin: 0 }}>{site.standard.callout}</p>
                </div>
                <Link href="/how-we-communicate" className="btn btn-sm" style={{ flexShrink: 0 }}>
                  Read full standard
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ----------------------------- 2. Capabilities & Search Recommendation */}
        <section className="section section-alt" id="capabilities">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.capabilities.kicker}</p>
              <h2>
                What are you looking to <span className="it">make?</span>
              </h2>
              <p>{site.capabilities.sub}</p>
            </div>
            <CapabilityRecommender />
          </div>
        </section>

        {/* ----------------------------------- 3. Single Scoped Message Chatbot */}
        <section className="section section-dark" id="ask">
          <div className="container grid-2" style={{ gap: "clamp(24px, 4vw, 52px)", alignItems: "start" }}>
            <div className="section-head" style={{ marginBottom: 0 }}>
              <p className="eyebrow" style={{ color: "#ff727c" }}>{site.assistant.kicker}</p>
              <h2 style={{ color: "#fff" }}>
                Questions on process, categories or <span className="it" style={{ color: "#ff727c" }}>how we work?</span>
              </h2>
              <p style={{ marginBottom: 18 }}>{site.assistant.body}</p>
              <div
                style={{
                  borderTop: "2px solid rgba(255,255,255,0.18)",
                  paddingTop: 16,
                  marginBottom: 22,
                }}
              >
                <p className="small" style={{ color: "#e5e3da", marginBottom: 0 }}>
                  {site.assistant.footnote}
                </p>
              </div>
              <div className="row">
                <Link href="/brief" className="btn btn-primary">Start a sourcing brief</Link>
                <a
                  href={`mailto:${site.email}`}
                  className="btn"
                  style={{ background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,0.3)" }}
                >
                  Email {site.email}
                </a>
              </div>
            </div>

            <AssistantPanel suggestions={site.assistant.suggestions} source="homepage_section" />
          </div>
        </section>

        {/* ------------------------------------------- 4. Materials & Trims */}
        <section className="section" id="materials">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.materials.kicker}</p>
              <h2>
                Imported fabrics and raw materials,{" "}
                <span className="it">coordinated with production.</span>
              </h2>
              <p>{site.materials.body}</p>
            </div>

            <div className="grid grid-2">
              {site.materials.cards.map((card) => (
                <article className="card card-accent" key={card.number}>
                  <p className="step-card-num num">{card.number}</p>
                  <h3>{card.title}</h3>
                  <p className="small muted">{card.body}</p>
                </article>
              ))}
            </div>

            <div className="row" style={{ marginTop: 22 }}>
              <Link href="/brief?fabric=REXYL" className="btn btn-primary btn-sm">
                {site.materials.cta}
              </Link>
              <Link href="/materials" className="btn btn-sm">
                Material coordination guide
              </Link>
            </div>
          </div>
        </section>

        {/* -------------------------------------------- 5. Operating Model */}
        <section className="section section-alt" id="how-we-work">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.howWeWork.kicker}</p>
              <h2>
                From first brief to{" "}
                <span className="it">production follow-through.</span>
              </h2>
            </div>

            <div className="grid grid-4">
              {site.howWeWork.steps.map((step) => (
                <article className="card card-ink-top" key={step.n}>
                  <p className="step-card-num num">{step.n}</p>
                  <h3>{step.title}</h3>
                  <p className="small muted">{step.body}</p>
                </article>
              ))}
            </div>

            <div className="role-split">
              <div className="role-rexyl">
                <p className="eyebrow" style={{ color: "#ffd3d7", marginBottom: 6 }}>Our role</p>
                <h3 style={{ color: "#fff", marginBottom: 8 }}>{site.howWeWork.roles.rexylTitle}</h3>
                <p className="small" style={{ margin: 0, color: "#fff5f6" }}>{site.howWeWork.roles.rexyl}</p>
              </div>
              <div className="role-partners">
                <p className="eyebrow" style={{ color: "#a5a39c", marginBottom: 6 }}>Manufacturing</p>
                <h3 style={{ color: "#fff", marginBottom: 8 }}>{site.howWeWork.roles.partnersTitle}</h3>
                <p className="small" style={{ margin: 0, color: "#d5d2c8" }}>{site.howWeWork.roles.partners}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------- 6. Why Rexyl */}
        <section className="section" id="why">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.why.kicker}</p>
              <h2>
                Three reasons international buyers{" "}
                <span className="it">stay with our desk.</span>
              </h2>
            </div>

            <div className="grid grid-3">
              {site.why.reasons.map((item) => (
                <article className="card" key={item.n}>
                  <div className="why-num num">{item.n}</div>
                  <h3>{item.title}</h3>
                  <p className="small muted">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------- 7. Managing Director & Office */}
        <section className="section section-alt">
          <div className="container grid-2" style={{ gap: 28, alignItems: "stretch" }}>
            <div className="md-quote">
              <p className="eyebrow">Leadership standard</p>
              <blockquote>“{site.director.quote}”</blockquote>
              <p style={{ fontWeight: 700, marginBottom: 2 }}>{site.director.name}</p>
              <p className="small muted" style={{ marginBottom: 0 }}>{site.director.role}</p>
            </div>

            <div className="card card-ink-top" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <p className="eyebrow">Dhaka office &amp; desk contact</p>
                <h3 style={{ marginBottom: 14 }}>Reach {site.name} directly</h3>
                <dl className="small" style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "8px 12px", margin: 0 }}>
                  <dt className="muted">Address</dt>
                  <dd style={{ margin: 0 }}>{site.address}</dd>
                  <dt className="muted">Telephone</dt>
                  <dd style={{ margin: 0 }}><a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a></dd>
                  <dt className="muted">Brief desk</dt>
                  <dd style={{ margin: 0 }}><a href={`mailto:${site.email}`}>{site.email}</a></dd>
                  <dt className="muted">General</dt>
                  <dd style={{ margin: 0 }}><a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a></dd>
                  <dt className="muted">Hours</dt>
                  <dd style={{ margin: 0 }}>{site.hours}</dd>
                </dl>
              </div>
              <div className="row" style={{ marginTop: 18 }}>
                <Link href="/about" className="btn btn-sm">About Rexyl</Link>
                <Link href="/brief" className="btn btn-primary btn-sm">Start a sourcing brief</Link>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------ 8. Final Crimson CTA */}
        <section className="cta-band">
          <div className="container between" style={{ gap: 24 }}>
            <div style={{ maxWidth: "56ch" }}>
              <h2 style={{ marginBottom: 8 }}>{site.finalCta.title}</h2>
              <p style={{ margin: 0, color: "#ffe5e7" }}>{site.finalCta.sub}</p>
            </div>
            <div className="row">
              <Link href="/brief" className="btn" style={{ background: "#fff", color: "var(--red)", borderColor: "#fff" }}>
                {site.finalCta.button}
              </Link>
              <a href={`mailto:${site.email}`} className="btn btn-dark">
                {site.finalCta.secondary}
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <AnalyticsPing event="page_view" />
    </>
  );
}
