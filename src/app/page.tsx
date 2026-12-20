"use client";

import { useCallback, useEffect, useRef, useState, type TransitionEvent as ReactTransitionEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { AssistantPanel } from "@/components/assistant-panel";
import { AnalyticsPing } from "@/components/analytics-ping";
import { site } from "@/content/site";
import { communicationSteps } from "@/content/communication-steps";
import { digitalProductPassport } from "@/content/insights";

const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";

const homeCategories = [
  ...site.capabilities.cards.map((category) => ({
    ...category,
    id: category.code,
    href: `/capabilities/${category.code.toLowerCase()}`,
  })),
  ...site.capabilities.additionalCards.map((category) => ({
    ...category,
    href: `/capabilities/${category.id}`,
  })),
] as const;
const heroCategories = homeCategories;
const heroCategoryCount = heroCategories.length;
const heroGalleryVisible = 4;
const heroGalleryCells = Array.from({ length: heroCategoryCount * 3 }, (_, cellIndex) => ({
  category: getHomeCategory(cellIndex % heroCategoryCount),
  categoryIndex: cellIndex % heroCategoryCount,
  cellIndex,
}));

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function normalizeGalleryPosition(position: number) {
  return heroCategoryCount + (((position % heroCategoryCount) + heroCategoryCount) % heroCategoryCount);
}

function ArrowIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none">
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getHomeCategory(index: number) {
  const category = heroCategories[index];
  if (!category) throw new RangeError("Homepage category selection is out of range.");
  return category;
}

function matchesHomeCategory(category: (typeof homeCategories)[number], query: string) {
  const terms = query
    .trim()
    .toLocaleLowerCase()
    .replace(/[-/]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return true;

  const keywords = "keywords" in category ? category.keywords : [];
  const searchableText = [
    category.name,
    category.examples,
    category.imageAlt,
    category.assessmentNotes,
    ...keywords,
  ]
    .join(" ")
    .toLocaleLowerCase()
    .replace(/[-/]/g, " ");

  return terms.every((term) => searchableText.includes(term));
}

export default function HomePage() {
  const [galleryPosition, setGalleryPosition] = useState(heroCategoryCount);
  const [gallerySnapping, setGallerySnapping] = useState(false);
  const [demoVideoLoaded, setDemoVideoLoaded] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [galleryHovered, setGalleryHovered] = useState(false);
  const [galleryFocused, setGalleryFocused] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMounted, setChatMounted] = useState(false);
  const chatLauncherRef = useRef<HTMLButtonElement>(null);
  const activeHeroSlide = galleryPosition % heroCategoryCount;
  const heroSlide = getHomeCategory(activeHeroSlide);
  const matchingCategories = homeCategories
    .map((category, index) => ({ category, index }))
    .filter(({ category }) => matchesHomeCategory(category, categorySearch));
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

  function openChat() {
    setChatMounted(true);
    setChatOpen(true);
  }

  const closeChat = useCallback(() => {
    setChatOpen(false);
    chatLauncherRef.current?.focus();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (
        galleryHovered ||
        galleryFocused ||
        document.visibilityState !== "visible" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }
      setGalleryPosition((position) => position + 1);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [galleryFocused, galleryHovered]);

  useEffect(() => {
    if (!gallerySnapping) return;
    const frame = window.requestAnimationFrame(() => setGallerySnapping(false));
    return () => window.cancelAnimationFrame(frame);
  }, [gallerySnapping]);

  function moveGalleryBy(delta: number) {
    if (gallerySnapping) return;
    setGalleryPosition((position) => {
      const next = position + delta;
      if (prefersReducedMotion() || next < 0 || next >= heroCategoryCount * 3) {
        return normalizeGalleryPosition(next);
      }
      return next;
    });
  }

  function selectGalleryCell(cellIndex: number) {
    if (gallerySnapping) return;
    setGalleryPosition((position) => {
      if (cellIndex < position || cellIndex > position + heroGalleryVisible - 1) return position;
      return prefersReducedMotion() ? normalizeGalleryPosition(cellIndex) : cellIndex;
    });
  }

  function handleGalleryTransitionEnd(event: ReactTransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") return;
    if (galleryPosition < heroCategoryCount || galleryPosition >= heroCategoryCount * 2) {
      setGallerySnapping(true);
      setGalleryPosition(normalizeGalleryPosition(galleryPosition));
    }
  }

  useEffect(() => {
    if (!chatOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") closeChat();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [chatOpen, closeChat]);

  return (
    <div className={`public-home${experimentEnabled ? " experiment-home" : ""}`}>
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
                <Link href="/capabilities" className="btn btn-ghost">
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

            <div
              className="home-hero-visual"
              role="region"
              aria-label="Featured product categories"
              aria-roledescription="carousel"
              onMouseEnter={() => setGalleryHovered(true)}
              onMouseLeave={() => setGalleryHovered(false)}
              onFocusCapture={() => setGalleryFocused(true)}
              onBlurCapture={(event) => {
                if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                  setGalleryFocused(false);
                }
              }}
            >
              <div className="home-gallery-media">
                {experimentEnabled ? (
                  <Image
                    key={heroSlide.image}
                    className="home-gallery-photo"
                    src={heroSlide.image}
                    alt={heroSlide.imageAlt}
                    fill
                    sizes="(max-width: 1000px) 100vw, 48vw"
                    fetchPriority="high"
                    preload
                  />
                ) : (
                  <img
                    key={heroSlide.image}
                    className="home-gallery-photo"
                    src={heroSlide.image}
                    alt={heroSlide.imageAlt}
                    fetchPriority="high"
                  />
                )}
                <div className="home-gallery-label">
                  <strong>{heroSlide.name}</strong>
                </div>
                <div className="home-gallery-nav" aria-label="Move between featured categories">
                  <button
                    type="button"
                    aria-label="Previous featured category"
                    onClick={() => moveGalleryBy(-1)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
                      <path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    aria-label="Next featured category"
                    onClick={() => moveGalleryBy(1)}
                  >
                    <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none">
                      <path d="M7.5 4.5 13 10l-5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                <Link
                  href={heroSlide.href}
                  className="home-gallery-action"
                  aria-label={`Explore ${heroSlide.name} sourcing`}
                >
                  <ArrowIcon />
                </Link>
              </div>
              <div className="home-gallery-controls" role="group" aria-label="Browse product categories">
                <div
                  className={`home-gallery-track${gallerySnapping ? " is-snapping" : ""}`}
                  style={{ transform: `translateX(calc(var(--gallery-step) * -${galleryPosition}))` }}
                  onTransitionEnd={handleGalleryTransitionEnd}
                >
                  {heroGalleryCells.map(({ category, categoryIndex, cellIndex }) => {
                    const isVisible =
                      cellIndex >= galleryPosition && cellIndex < galleryPosition + heroGalleryVisible;
                    const isActive = activeHeroSlide === categoryIndex;
                    return (
                      <button
                        key={cellIndex}
                        type="button"
                        tabIndex={isVisible ? 0 : -1}
                        aria-hidden={isVisible ? undefined : true}
                        aria-pressed={isVisible ? isActive : undefined}
                        aria-label={`Preview ${category.name}`}
                        onClick={() => selectGalleryCell(cellIndex)}
                      >
                        <img src={category.image} alt="" loading="eager" decoding="async" />
                        <span>{category.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="home-gallery-caption">
                <span>{heroSlide.examples}</span>
                <Link href={heroSlide.href}>
                  Discuss this category <ArrowIcon />
                </Link>
              </div>
            </div>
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
                <p className="k">Discover</p>
                <h2>What are you looking to make?</h2>
                <p>Choose a category to start a written inquiry. A Rexyl coordinator reviews every requirement.</p>
              </div>
              <Link href="/capabilities" className="home-text-link">
                View all capabilities <ArrowIcon />
              </Link>
            </div>

            {experimentEnabled ? (
              <div className="home-product-search" role="search" aria-label="Search product categories">
                <div className="home-product-search-field">
                  <label htmlFor="home-product-search">Find a product category</label>
                  <div className="home-product-search-control">
                    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none">
                      <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
                      <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                    <input
                      id="home-product-search"
                      type="search"
                      value={categorySearch}
                      onChange={(event) => setCategorySearch(event.target.value)}
                      placeholder="Try denim, polo, workwear or organic fibre"
                      autoComplete="off"
                      aria-controls="home-category-results"
                    />
                    {categorySearch ? (
                      <button
                        type="button"
                        className="home-product-search-clear"
                        aria-label="Clear product category search"
                        onClick={() => setCategorySearch("")}
                      >
                        <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none">
                          <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="home-product-search-status" aria-live="polite">
                  {categorySearch.trim()
                    ? `${matchingCategories.length} of ${homeCategories.length} categories match`
                    : `Search ${homeCategories.length} categories by product, fabric or sourcing requirement`}
                </p>
              </div>
            ) : null}

            {matchingCategories.length > 0 ? (
              <div className="pd home-category-grid" id="home-category-results">
                {matchingCategories.map(({ category, index }) => (
                  <Link
                    key={category.id}
                    href={category.href}
                    className="pc"
                    aria-label={`Explore ${category.name} sourcing`}
                  >
                    <img src={category.image} alt={category.imageAlt} loading="lazy" />
                    <div className="in2">
                      <span className="pd-badge">{String(index + 1).padStart(2, "0")} · {category.name}</span>
                      <h3>{category.name}</h3>
                      <p>{category.examples}</p>
                      <span className="home-card-action">Explore category <ArrowIcon /></span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="home-category-empty" id="home-category-results">
                No categories match that search. Try another product term or <Link href="/brief">describe your requirement</Link>.
              </p>
            )}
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
            <div className="mg">
              {site.materials.cards.map((card, index) => (
                <Link key={card.number} href="/brief?fabric=REXYL" className="mc">
                  <span className="home-material-number">0{index + 1}</span>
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
              <article className="home-video-card">
                {demoVideoLoaded ? (
                  <div className="home-video-frame">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${site.mediaDemo.video.id}?autoplay=1&rel=0`}
                      title={`${site.mediaDemo.video.title} — third-party reference from ${site.mediaDemo.video.publisher}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="home-video-trigger"
                    aria-label={`Play third-party reference video: ${site.mediaDemo.video.title} by ${site.mediaDemo.video.publisher}`}
                    onClick={() => setDemoVideoLoaded(true)}
                  >
                    <img
                      src={`https://img.youtube.com/vi/${site.mediaDemo.video.id}/hqdefault.jpg`}
                      alt=""
                      loading="lazy"
                      width="480"
                      height="360"
                    />
                    <span className="home-video-play" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
                        <path d="M8 5.7c0-.8.9-1.3 1.6-.9l10.1 5.8a1.6 1.6 0 0 1 0 2.8L9.6 19.2c-.7.4-1.6-.1-1.6-.9V5.7Z" />
                      </svg>
                    </span>
                    <span className="home-video-overlay">
                      <span>Third-party reference · {site.mediaDemo.video.publisher}</span>
                      <strong>{site.mediaDemo.video.title}</strong>
                    </span>
                  </button>
                )}
                <div className="home-video-caption">
                  <div>
                    <p className="home-media-label">Reference video</p>
                    <h3>{site.mediaDemo.video.title}</h3>
                    <p>Published by {site.mediaDemo.video.publisher}; shown only as a client-demo reference.</p>
                  </div>
                  <a
                    href={`https://www.youtube.com/watch?v=${site.mediaDemo.video.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on YouTube <ArrowIcon />
                  </a>
                </div>
              </article>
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
      <button
        ref={chatLauncherRef}
        type="button"
        className="home-chat-launcher"
        aria-label={chatOpen ? "Close Ask Rexyl chat" : "Open Ask Rexyl chat"}
        aria-expanded={chatOpen}
        aria-controls="home-chat-panel"
        onClick={() => (chatOpen ? closeChat() : openChat())}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none">
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6a7.5 7.5 0 1 1 17-3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8 11h8M8 14.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <span>Ask Rexyl</span>
      </button>
      <div
        id="home-chat-panel"
        className={`home-chat-window ${chatOpen ? "is-open" : "is-closing"}`}
        hidden={!chatMounted}
        aria-hidden={!chatOpen}
        inert={!chatOpen}
      >
        {chatMounted ? (
          <AssistantPanel
            suggestions={site.assistant.suggestions}
            source="homepage_widget"
            onClose={closeChat}
          />
        ) : null}
      </div>
      <AnalyticsPing event="page_view" />
    </div>
  );
}
