import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { AssistantPanel } from "@/components/assistant-panel";
import { Callout } from "@/components/ui";
import { site, responsePromiseText, qualifyTiming } from "@/content/site";
import { config } from "@/lib/config";

const qualifyTimingText = qualifyTiming.primary.approved ? qualifyTiming.primary.value : qualifyTiming.fallback.value;

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        {/* Hero */}
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <p className="eyebrow">{site.hero.eyebrow.value}</p>
              <h1>{site.hero.title}</h1>
              <p className="lede">{site.hero.sub}</p>
              <div className="hero-actions">
                <Link href="/brief" className="btn btn-primary">{site.hero.primaryCta}</Link>
                <Link href="#standard" className="btn">{site.hero.secondaryCta}</Link>
              </div>
              <p className="small muted" style={{ marginTop: 18, marginBottom: 0 }}>
                {responsePromiseText} · {site.hero.trust.join(" · ")}
              </p>
            </div>
            <aside className="card" aria-label="What you will need">
              <h3>{site.hero.side.title}</h3>
              <ul className="stack" style={{ margin: "10px 0 14px", paddingLeft: 18 }}>
                {site.hero.side.items.map((item) => (
                  <li key={item} className="small" style={{ marginBottom: -6 }}>{item}</li>
                ))}
              </ul>
              <p className="hint" style={{ margin: 0 }}>{site.hero.side.note}</p>
              <hr />
              <Link href="/brief" className="btn btn-primary" style={{ width: "100%" }}>{site.hero.primaryCta}</Link>
            </aside>
          </div>
        </section>

        {/* Communication standard — first content block */}
        <section className="section" id="standard" aria-labelledby="standard-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.standard.kicker}</p>
              <h2 id="standard-title">{site.standard.title}</h2>
              <p>{site.standard.intro}</p>
            </div>
            <ol className="steps" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {site.standard.steps.map((step) => (
                <li className="step" key={step.n}>
                  <span className="step-num" aria-hidden="true" />
                  <div>
                    <h3>{step.n}. {step.name}</h3>
                    <div className="grid grid-3" style={{ gap: 8, marginTop: 6 }}>
                      <p className="small" style={{ margin: 0 }}><strong>You:</strong> {step.you}</p>
                      <p className="small" style={{ margin: 0 }}><strong>We:</strong> {step.we}</p>
                      <p className="small muted" style={{ margin: 0 }}><strong>Timing:</strong> {step.n === 3 ? qualifyTimingText : step.timing}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <div className="grid grid-2" style={{ marginTop: 18 }}>
              <Callout title={site.standard.calloutTitle}>{site.standard.callout}</Callout>
              <div className="card card-flat">
                <h3>Read the full standard</h3>
                <p className="small">The pattern, the response windows and what happens when something changes.</p>
                <div className="row">
                  <Link href="/how-we-communicate" className="btn btn-sm">Read the standard</Link>
                  <Link href="/brief" className="btn btn-primary btn-sm">Start your brief</Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capability finder */}
        <section className="section section-alt" id="capabilities" aria-labelledby="capabilities-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.capabilities.kicker}</p>
              <h2 id="capabilities-title">{site.capabilities.title}</h2>
              <p>{site.capabilities.sub}</p>
            </div>
            <div className="grid grid-4">
              {site.capabilities.cards.map((card) => (
                <Link key={card.code} href={`/brief?category=${card.code}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                  <h3>{card.name}</h3>
                  <p className="small muted" style={{ minHeight: 40 }}>{card.examples}</p>
                  <span className="small" style={{ color: "var(--brand)", fontWeight: 600 }}>Start a {card.name.toLowerCase()} brief →</span>
                </Link>
              ))}
            </div>
            <p className="small muted" style={{ marginTop: 14 }}>{site.capabilities.note}</p>
          </div>
        </section>

        {/* Assistant — one scoped section */}
        <section className="section" id="ask" aria-labelledby="ask-title">
          <div className="container">
            <div className="grid grid-2" style={{ alignItems: "start" }}>
              <div>
                <p className="eyebrow">{site.assistant.kicker}</p>
                <h2 id="ask-title">{site.assistant.title}</h2>
                <p>{site.assistant.body}</p>
                <p className="small muted">{site.assistant.footnote}</p>
              </div>
              {config.flags.assistant ? (
                <AssistantPanel suggestions={site.assistant.suggestions} />
              ) : (
                <div className="card">
                  <h3>Common questions</h3>
                  <ul className="small">
                    {site.assistant.suggestions.map((question) => <li key={question}>{question}</li>)}
                  </ul>
                  <p className="small muted">The assistant is currently unavailable. The brief is the fastest route to a human answer.</p>
                  <Link href="/brief" className="btn btn-primary btn-sm">Start a brief</Link>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Materials */}
        <section className="section section-alt" id="materials" aria-labelledby="materials-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.materials.kicker}</p>
              <h2 id="materials-title">{site.materials.title}</h2>
              <p>{site.materials.body}</p>
            </div>
            <div className="grid grid-2">
              {site.materials.cards.map((card) => (
                <div className="card card-accent" key={card.title}>
                  <h3>{card.title}</h3>
                  <p className="small" style={{ marginBottom: 0 }}>{card.body}</p>
                </div>
              ))}
            </div>
            <p style={{ marginTop: 16 }}>
              <Link href="/brief" className="btn btn-sm">{site.materials.cta}</Link>
            </p>
          </div>
        </section>

        {/* How we work */}
        <section className="section" id="how-we-work" aria-labelledby="how-title">
          <div className="container">
            <div className="section-head">
              <h2 id="how-title">{site.howWeWork.title}</h2>
            </div>
            <div className="grid grid-4">
              {site.howWeWork.steps.map((step, index) => (
                <div className="card" key={step.title}>
                  <p className="eyebrow" style={{ marginBottom: 6 }}>Step {index + 1}</p>
                  <h3>{step.title}</h3>
                  <p className="small" style={{ marginBottom: 0 }}>{step.body}</p>
                </div>
              ))}
            </div>
            <div className="grid grid-2" style={{ marginTop: 18 }}>
              <div className="card card-accent">
                <h3>Rexyl coordinates</h3>
                <p className="small" style={{ marginBottom: 0 }}>{site.howWeWork.roles.rexyl}</p>
              </div>
              <div className="card">
                <h3>Manufacturing partners produce</h3>
                <p className="small" style={{ marginBottom: 0 }}>{site.howWeWork.roles.partners}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Why Rexyl */}
        <section className="section section-alt" id="why" aria-labelledby="why-title">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">{site.why.kicker}</p>
              <h2 id="why-title">{site.why.title}</h2>
            </div>
            <div className="grid grid-3">
              {site.why.reasons.map((reason) => (
                <div className="card card-flat" key={reason.title}>
                  <h3>{reason.title}</h3>
                  <p className="small" style={{ marginBottom: 0 }}>{reason.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="section" aria-labelledby="final-title">
          <div className="container">
            <div className="card" style={{ padding: "clamp(24px, 4vw, 44px)", background: "linear-gradient(180deg, var(--surface), var(--brand-soft))", borderColor: "var(--brand)" }}>
              <div className="between">
                <div>
                  <h2 id="final-title" style={{ marginBottom: 6 }}>{site.finalCta.title}</h2>
                  <p className="muted" style={{ marginBottom: 0 }}>{site.finalCta.sub}</p>
                </div>
                <div className="row">
                  <Link href="/brief" className="btn btn-primary">{site.finalCta.button}</Link>
                  <a href={`mailto:${site.email}`} className="btn">{site.email}</a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
