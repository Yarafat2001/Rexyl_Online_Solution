"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { CapabilityRecommender } from "@/components/capability-recommender";
import { AssistantPanel } from "@/components/assistant-panel";
import { RexylMark } from "@/components/brand-logo";
import { AnalyticsPing } from "@/components/analytics-ping";
import { site } from "@/content/site";

export default function HomePage() {
  const router = useRouter();
  const [heroInput, setHeroInput] = useState("");

  function handleHeroSubmit(e: React.FormEvent) {
    e.preventDefault();
    const query = heroInput.trim();
    if (!query) {
      router.push("/brief");
      return;
    }
    // Route to brief pre-filled with notes
    router.push(`/brief?notes=${encodeURIComponent(query)}`);
  }

  function handleChipClick(chipText: string, targetCategory?: string) {
    if (targetCategory) {
      router.push(`/brief?category=${targetCategory}`);
    } else {
      router.push(`/brief?notes=${encodeURIComponent(chipText)}`);
    }
  }

  return (
    <>
      <SiteHeader />
      <main id="main">
        {/* ------------------------------------------------------------ 1. Hero */}
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <div className="k">{site.hero.eyebrow.value}</div>
              <h1>
                {site.hero.leadTitle}{" "}
                <span className="r it">{site.hero.emphasisWord}</span>
              </h1>
              <p className="s">{site.hero.sub}</p>

              {/* Formal Communication Channel Lead Bar */}
              <dl className="formal-intake-bar" aria-label="Rexyl Formal Communication Channel">
                <div>
                  <dt>01 · Brief Intake</dt>
                  <dd>Structured requirements &amp; tech packs</dd>
                </div>
                <div>
                  <dt>02 · Written Qualification</dt>
                  <dd>No unverified claims; verified in writing</dd>
                </div>
                <div>
                  <dt>03 · Named Oversight</dt>
                  <dd>Dedicated coordinator &amp; status tracking</dd>
                </div>
              </dl>
              <div style={{ marginBottom: 20 }}>
                <Link
                  href="/how-we-communicate"
                  className="small"
                  style={{ color: "var(--red)", fontWeight: 700, textDecoration: "none" }}
                >
                  Read the 6-stage communication standard →
                </Link>
              </div>

              {/* Conversational Intake Bar (.cv) */}
              <form className="cv" onSubmit={handleHeroSubmit} role="search" aria-label="Quick sourcing intake">
                <input
                  id="hi"
                  value={heroInput}
                  onChange={(e) => setHeroInput(e.target.value)}
                  placeholder="I need 5,000 cotton polo shirts..."
                  aria-label="Tell us what you need"
                  autoComplete="off"
                />
                <button type="submit">Tell us what you need</button>
              </form>

              {/* Prototype Prompt Chips (.chips) */}
              <div className="chips" id="hc" style={{ marginTop: 12, marginBottom: 24 }}>
                <button type="button" onClick={() => handleChipClick("Knitwear sourcing", "KNITS")}>
                  Knitwear sourcing
                </button>
                <button type="button" onClick={() => handleChipClick("Denim collection", "DENIM")}>
                  Denim collection
                </button>
                <button type="button" onClick={() => handleChipClick("Workwear", "OTHER")}>
                  Workwear
                </button>
                <button type="button" onClick={() => router.push("/brief?fabric=REXYL")}>
                  Imported fabrics
                </button>
                <button type="button" onClick={() => handleChipClick("I have a tech pack")}>
                  I have a tech pack
                </button>
                <button type="button" onClick={() => router.push("/#ask")}>
                  Ask our Dhaka Desk
                </button>
              </div>

              <div className="hero-actions" style={{ marginTop: 8 }}>
                <Link href="/brief" className="btn btn-primary">
                  {site.hero.primaryCta}
                </Link>
                <a href="#products" className="btn">
                  Explore Products
                </a>
              </div>
            </div>

            <div className="vis" id="vis">
              <img
                src="/images/hero-atelier.jpg"
                alt="Apparel fabric inspection and garment coordination at Rexyl Textile Limited in Dhaka"
              />
              <div className="hero-frame-badge">
                <RexylMark size={22} />
                <div>
                  <strong style={{ display: "block", fontSize: "0.85rem", lineHeight: 1.2 }}>
                    Dhaka Desk · Road-12, Baridhara
                  </strong>
                  <span className="small muted" style={{ fontSize: "0.76rem" }}>
                    One named coordinator per brief
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Running Category Marquee (.mq) */}
          <div className="mq" aria-hidden="true">
            <div>
              <span>KNITS</span>
              <span>·</span>
              <span>WOVEN</span>
              <span>·</span>
              <span>DENIM</span>
              <span>·</span>
              <span>SWEATERS</span>
              <span>·</span>
              <span>WORKWEAR</span>
              <span>·</span>
              <span>IMPORTED FABRICS</span>
              <span>·</span>
              <span>TRANSPARENT COSTING</span>
              <span>·</span>
              <span>DHAKA COORDINATION DESK</span>
              <span>·</span>
              <span>GROUNDED DOCUMENTATION</span>
              <span>·</span>
              <span>KNITS</span>
              <span>·</span>
              <span>WOVEN</span>
              <span>·</span>
              <span>DENIM</span>
              <span>·</span>
              <span>SWEATERS</span>
              <span>·</span>
              <span>WORKWEAR</span>
              <span>·</span>
              <span>IMPORTED FABRICS</span>
              <span>·</span>
              <span>TRANSPARENT COSTING</span>
              <span>·</span>
              <span>DHAKA COORDINATION DESK</span>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ 2. Discover Products */}
        <section id="products">
          <div className="container">
            <div className="k">Discover</div>
            <h2>
              What are you looking to <span className="it">make?</span>
            </h2>
            <p style={{ color: "#555", marginBottom: 28, maxWidth: "56ch" }}>
              Select a core category to launch your structured brief, or use the recommendation search to route specific fabrics.
            </p>

            {/* Prototype Staggered Category Cards (.pd) */}
            <div className="pd" id="pd" style={{ marginBottom: 36 }}>
              <Link href="/brief?category=KNITS" className="pc">
                <img src="/images/cat-knits.jpg" alt="Knits sourcing at Rexyl" />
                <div className="in2">
                  <span className="pd-badge">01 · Knits</span>
                  <h3>Knits</h3>
                  <p>T-shirts, polo shirts, hoodies, sweatshirts, fleece and activewear.</p>
                </div>
              </Link>

              <Link href="/brief?category=WOVEN" className="pc">
                <img src="/images/cat-woven.jpg" alt="Woven garments sourcing at Rexyl" />
                <div className="in2">
                  <span className="pd-badge">02 · Woven</span>
                  <h3>Woven</h3>
                  <p>Casual and dress shirts, chinos, shorts, blazers and tailored trousers.</p>
                </div>
              </Link>

              <Link href="/brief?category=DENIM" className="pc">
                <img src="/images/cat-denim.jpg" alt="Denim apparel sourcing at Rexyl" />
                <div className="in2">
                  <span className="pd-badge">03 · Denim</span>
                  <h3>Denim</h3>
                  <p>Jeans, denim jackets, skirts and overshirts in rigid or stretch denim.</p>
                </div>
              </Link>

              <Link href="/brief?category=SWEATERS" className="pc">
                <img src="/images/cat-sweaters.jpg" alt="Sweaters and knitwear sourcing at Rexyl" />
                <div className="in2">
                  <span className="pd-badge">04 · Sweaters</span>
                  <h3>Sweaters</h3>
                  <p>Fine and heavy gauge knitwear: cotton, acrylic, wool blends and cashmere.</p>
                </div>
              </Link>

              <Link href="/brief?category=OTHER" className="pc">
                <img src="/images/hero-atelier.jpg" alt="Workwear and custom apparel sourcing at Rexyl" />
                <div className="in2">
                  <span className="pd-badge">05 · Custom</span>
                  <h3>Workwear &amp; Other</h3>
                  <p>Industrial uniforms, hospitality apparel, protective wear and mixed programmes.</p>
                </div>
              </Link>
            </div>

            {/* Interactive Search & Recommendation Tool */}
            <div style={{ marginTop: 20 }}>
              <CapabilityRecommender />
            </div>
          </div>
        </section>

        {/* ------------------------- 3. Single Scoped Message Chatbot (#ask) in .dk */}
        <section className="dk" id="ask">
          <div className="container cg">
            <div>
              <div className="k" style={{ color: "#ff727c" }}>Interact</div>
              <h2 style={{ color: "#ffffff", marginBottom: 14 }}>
                Every order starts with a <span className="it" style={{ color: "#ff727c" }}>conversation.</span>
              </h2>
              <p className="s">
                Answer a few questions in your own words. We’ll turn them into a sourcing brief and carry it directly into your written inquiry.
              </p>

              <div
                style={{
                  borderLeft: "3px solid var(--red)",
                  paddingLeft: 16,
                  margin: "24px 0",
                  color: "#d5d2c8",
                  fontSize: "0.88rem",
                  lineHeight: 1.6,
                }}
              >
                <strong style={{ color: "#ffffff", display: "block", marginBottom: 4 }}>
                  Strictly Grounded Governance
                </strong>
                The assistant answers only from approved Rexyl documentation. We do not publish unverified prices, MOQs, lead times or partner factory names online. All commercial terms are confirmed in writing.
              </div>

              <dl
                style={{
                  display: "grid",
                  gridTemplateColumns: "110px 1fr",
                  gap: "6px 12px",
                  fontSize: "0.84rem",
                  color: "#bbb",
                  marginBottom: 24,
                }}
              >
                <dt style={{ color: "#888" }}>Desk location</dt>
                <dd style={{ margin: 0, color: "#fff" }}>Baridhara, Gulshan, Dhaka-1212</dd>
                <dt style={{ color: "#888" }}>Working hours</dt>
                <dd style={{ margin: 0, color: "#fff" }}>Mon–Sat, 8 am–5 pm (Bangladesh time)</dd>
                <dt style={{ color: "#888" }}>Desk inquiry</dt>
                <dd style={{ margin: 0, color: "#fff" }}>{site.email}</dd>
              </dl>

              <div className="row" style={{ gap: 12 }}>
                <Link href="/brief" className="btn btn-primary">
                  Start a sourcing brief
                </Link>
                <a
                  href={`mailto:${site.email}`}
                  className="btn btn-dark"
                  style={{ border: "1px solid rgba(255,255,255,0.25)" }}
                >
                  Email Dhaka desk
                </a>
              </div>
            </div>

            {/* Exactly ONE message-style chatbot */}
            <div>
              <AssistantPanel suggestions={site.assistant.suggestions} source="homepage_section" />
            </div>
          </div>
        </section>

        {/* -------------------------------------------------- 4. Why Rexyl Triad */}
        <section id="why">
          <div className="container">
            <div className="k">Why Rexyl</div>
            <h2>
              One partner on the ground. <span className="it">Three reasons</span> to work together.
            </h2>

            <div className="y3">
              <div>
                <b>1</b>
                <h3>Local Manufacturing Access</h3>
                <p>Direct coordination with suitable, audited apparel manufacturing partners across Bangladesh.</p>
              </div>
              <div>
                <b>2</b>
                <h3>Transparent Costing</h3>
                <p>A translucent costing approach built to be open and traceable for international buyers.</p>
              </div>
              <div>
                <b>3</b>
                <h3>Production Oversight</h3>
                <p>Rigorous inline quality follow-through led from Dhaka until goods are cleared and delivered.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ 5. Materials Section */}
        <section className="mat" id="materials">
          <div className="container">
            <div className="k">Materials</div>
            <h2>
              Imported fabrics. Imported raw materials.{" "}
              <span className="it r">Coordinated with your order.</span>
            </h2>

            <div className="mg">
              <div className="mc" role="region" aria-label="Imported clothing fabrics">
                <b>01</b>
                <h3>Imported clothing fabrics</h3>
                <p>
                  Fabrics sourced from outside Bangladesh to match your specification, coordinated with your manufacturing partner.
                </p>
                <Link href="/brief?fabric=REXYL" style={{ color: "var(--red)", fontWeight: 700, fontSize: "0.85rem", textDecoration: "none" }}>
                  Ask about fabrics →
                </Link>
              </div>
              <div className="mc" role="region" aria-label="Imported raw materials">
                <b>02</b>
                <h3>Imported raw materials</h3>
                <p>
                  Raw materials sourced to your requirements and aligned with your costing and production plan.
                </p>
                <Link href="/brief?fabric=REXYL" style={{ color: "var(--red)", fontWeight: 700, fontSize: "0.85rem", textDecoration: "none" }}>
                  Ask about raw materials →
                </Link>
              </div>
            </div>

            <p className="note" style={{ marginTop: 22 }}>
              Material availability depends on your requirements and partner assessment. Rexyl does not quote materials, prices or lead times without a confirmed brief.
            </p>
          </div>
        </section>

        {/* ----------------------------- 6. Leadership & Dhaka Business Details */}
        <section style={{ background: "var(--paper)", borderTop: "1px solid var(--line)" }}>
          <div className="container">
            <div className="k">Leadership &amp; Presence</div>
            <div className="bd" style={{ marginTop: 20 }}>
              <div className="l">
                <blockquote style={{ fontStyle: "italic", fontSize: "1.08rem", lineHeight: 1.6, color: "var(--ink)", margin: "0 0 16px" }}>
                  “{site.director.quote}”
                </blockquote>
                <p style={{ fontWeight: 700, margin: "0 0 2px" }}>{site.director.name}</p>
                <p className="small muted" style={{ margin: "0 0 20px" }}>{site.director.role}</p>

                <h3 style={{ fontSize: "1.1rem", marginBottom: 10, borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                  Business details
                </h3>
                <dl style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: "6px 12px", fontSize: "0.85rem", margin: 0 }}>
                  <dt className="muted">Company</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>Rexyl Textile Limited</dd>
                  <dt className="muted">Managing Director</dt>
                  <dd style={{ margin: 0 }}>{site.director.name}</dd>
                  <dt className="muted">Dhaka Office</dt>
                  <dd style={{ margin: 0 }}>{site.address}</dd>
                  <dt className="muted">Hours</dt>
                  <dd style={{ margin: 0 }}>{site.hours}</dd>
                  <dt className="muted">Phone</dt>
                  <dd style={{ margin: 0 }}><a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a></dd>
                  <dt className="muted">Inquiries</dt>
                  <dd style={{ margin: 0 }}><a href={`mailto:${site.email}`}>{site.email}</a></dd>
                  <dt className="muted">Focus markets</dt>
                  <dd style={{ margin: 0 }}>{site.markets.join(", ")}</dd>
                </dl>
              </div>

              <div className="r2">
                <h3>Need information for your supplier review?</h3>
                <p>
                  Tell us what you need to verify, and the Rexyl team will respond directly in writing with audited company documentation.
                </p>
                <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 10 }}>
                  <Link
                    href="/brief?notes=Supplier+compliance+review+request"
                    className="btn btn-primary btn-sm"
                  >
                    Request company verification
                  </Link>
                  <Link href="/about" className="btn btn-sm">
                    About Rexyl &amp; Operations
                  </Link>
                  <Link href="/login" className="btn btn-ghost btn-sm" style={{ color: "var(--red)", fontWeight: 700 }}>
                    Staff Desk Portal (CRM) →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ 7. Crimson Band CTA */}
        <section className="band">
          <div className="container between" style={{ gap: 24, flexWrap: "wrap" }}>
            <div>
              <h2 style={{ margin: "0 0 8px", color: "#ffffff" }}>
                Have a product in mind? <span className="it">Let’s talk.</span>
              </h2>
              <p style={{ margin: 0, color: "#ffe5e7", fontSize: "1.05rem" }}>
                Start a four-minute sourcing brief or sign in to the coordinator desk.
              </p>
            </div>
            <div className="row" style={{ gap: 12 }}>
              <Link
                href="/brief"
                className="btn"
                style={{ background: "#ffffff", color: "var(--red)", borderColor: "#ffffff", fontWeight: 700 }}
              >
                Start a sourcing brief
              </Link>
              <Link
                href="/login"
                className="btn btn-dark"
                style={{ background: "var(--ink)", borderColor: "var(--ink)", color: "#ffffff" }}
              >
                Staff Desk Login
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <AnalyticsPing event="page_view" />
    </>
  );
}
