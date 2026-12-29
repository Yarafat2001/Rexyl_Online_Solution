"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { site } from "@/content/site";
import { RexylLogo } from "@/components/brand-logo";

const INLINE_SEARCH_MEDIA = "(min-width: 1261px)";

type HeaderSearchItem = {
  id: string;
  name: string;
  examples: string;
  image: string;
  href: string;
  haystack: string;
};

const headerSearchItems: HeaderSearchItem[] = [
  {
    id: "cat-knit",
    name: "Garments (KNIT)",
    examples: "Trousers, sweatshirt, fleece / mid-layer, T-shirt, polo shirts, knits, base layers, headwear",
    image: "/products/knit/trousers/1002366/see-in-3d.png",
    href: "/catalogue?category=cat-knit",
    haystack: "knit garments trousers sweatshirt fleece mid-layer t-shirt polo shirts knits underwear base layers headwear",
  },
  {
    id: "cat-woven",
    name: "Garments (WOVEN)",
    examples: "Jackets, shirts, blouses, vests, overalls, dress, apron, skirts",
    image: "/products/woven/jackets/1001774/black-001.png",
    href: "/catalogue?category=cat-woven",
    haystack: "woven garments jackets shirts blouses vests overalls dress apron skirts",
  },
  {
    id: "cat-workwear",
    name: "Garments (WORKWEAR)",
    examples: "Workwear jackets, trousers, sweatshirt, fleece / mid-layer, T-shirt, polo shirts",
    image: "/products/workwear/jackets/1001774/black-001.png",
    href: "/catalogue?category=cat-workwear",
    haystack: "workwear garments jackets trousers sweatshirt fleece mid-layer t-shirt polo shirts",
  },
  {
    id: "cat-terry-towel",
    name: "Terry Towel",
    examples: "Towels and commercial hospitality terry textiles",
    image: "/products/terry-towel/towels/1000407/black-001.png",
    href: "/catalogue?category=cat-terry-towel",
    haystack: "terry towel towels hospitality bath hand gym",
  },
];

function searchHeaderItems(query: string): HeaderSearchItem[] {
  const terms = query
    .trim()
    .toLowerCase()
    .replace(/[-/]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (terms.length === 0) return headerSearchItems;
  return headerSearchItems.filter((item) => terms.every((term) => item.haystack.includes(term)));
}

function SearchIcon({ size = 17 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 16 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon({ size = 15 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" aria-hidden="true" focusable="false">
      <path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true" focusable="false">
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchSuggestions({
  results,
  query,
  idPrefix,
  activeIndex,
  onActive,
  onSelect,
  onViewAll,
}: {
  results: HeaderSearchItem[];
  query: string;
  idPrefix: string;
  activeIndex: number;
  onActive: (index: number) => void;
  onSelect: (item: HeaderSearchItem) => void;
  onViewAll: () => void;
}) {
  const trimmed = query.trim();
  return (
    <div className="header-search-panel" id={`${idPrefix}-panel`} role="listbox" aria-label="Product category suggestions">
      <div className="header-search-panel-head">
        <span>{trimmed ? "Matching categories" : "Browse categories"}</span>
        <span className="num">
          {results.length} {results.length === 1 ? "category" : "categories"}
        </span>
      </div>
      {results.length > 0 ? (
        <div className="header-search-results">
          {results.map((item, index) => (
            <button
              key={item.id}
              id={`${idPrefix}-option-${index}`}
              type="button"
              role="option"
              aria-selected={activeIndex === index}
              className={`header-search-option${activeIndex === index ? " is-active" : ""}`}
              onMouseEnter={() => onActive(index)}
              onFocus={() => onActive(index)}
              onClick={() => onSelect(item)}
            >
              <img src={item.image} alt="" />
              <span className="header-search-option-copy">
                <strong>{item.name}</strong>
                <span>{item.examples}</span>
              </span>
              <ArrowRightIcon />
            </button>
          ))}
        </div>
      ) : (
        <div className="header-search-empty">
          <strong>No matching categories</strong>
          <span>
            Try “denim”, “polo” or “workwear”, or press Enter to search all products.
          </span>
        </div>
      )}
      <div className="header-search-panel-foot">
        <span>{trimmed ? "Enter opens the full results" : "Type to filter categories"}</span>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={onViewAll}>
          View all products <ArrowRightIcon />
        </button>
      </div>
    </div>
  );
}

function HeaderSearch({ onOpen }: { onOpen: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [inlineOpen, setInlineOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl K");
  const inlineRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const overlayInputRef = useRef<HTMLInputElement>(null);

  const results = searchHeaderItems(query);
  const activePrefix = overlayOpen ? "header-search-overlay" : "header-search-inline";

  function closeSearch(returnFocus = false) {
    setInlineOpen(false);
    setOverlayOpen(false);
    setActiveIndex(-1);
    if (!returnFocus) return;
    if (window.matchMedia(INLINE_SEARCH_MEDIA).matches) {
      inlineInputRef.current?.focus();
      inlineInputRef.current?.select();
    } else {
      triggerRef.current?.focus();
    }
  }

  useEffect(() => {
    setInlineOpen(false);
    setOverlayOpen(false);
    setActiveIndex(-1);
  }, [pathname]);

  useEffect(() => {
    if (typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)) {
      setShortcutLabel("⌘K");
    }
  }, []);

  useEffect(() => {
    if (!overlayOpen) return;
    const frame = window.requestAnimationFrame(() => overlayInputRef.current?.focus());
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
    };
  }, [overlayOpen]);

  useEffect(() => {
    if (!inlineOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!inlineRef.current?.contains(event.target as Node)) setInlineOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [inlineOpen]);

  useEffect(() => {
    if (!overlayOpen) return;
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (target === overlayRef.current || (!overlayRef.current?.contains(target) && !triggerRef.current?.contains(target))) {
        setOverlayOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeSearch(true);
      if (event.key !== "Tab" || !overlayRef.current) return;
      const focusable = Array.from(
        overlayRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [overlayOpen]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      const target = event.target as HTMLElement | null;
      const editing =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (editing && target !== inlineInputRef.current && target !== overlayInputRef.current) return;
      event.preventDefault();
      if (window.matchMedia(INLINE_SEARCH_MEDIA).matches) {
        setOverlayOpen(false);
        setInlineOpen(true);
        inlineInputRef.current?.focus();
        inlineInputRef.current?.select();
      } else if (overlayOpen) {
        overlayInputRef.current?.focus();
        overlayInputRef.current?.select();
      } else {
        onOpen();
        setQuery("");
        setActiveIndex(-1);
        setOverlayOpen(true);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [onOpen, overlayOpen]);

  useEffect(() => {
    if (activeIndex < 0) return;
    const element = document.getElementById(`${activePrefix}-option-${activeIndex}`);
    element?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, activePrefix]);

  function updateQuery(value: string) {
    setQuery(value);
    setActiveIndex(-1);
  }

  function openOverlay() {
    onOpen();
    setInlineOpen(false);
    setQuery("");
    setActiveIndex(-1);
    setOverlayOpen(true);
  }

  function goToItem(item: HeaderSearchItem) {
    closeSearch();
    router.push(item.href);
  }

  function runFullSearch() {
    const trimmed = query.trim();
    if (!trimmed) {
      inlineInputRef.current?.focus();
      overlayInputRef.current?.focus();
      return;
    }
    closeSearch();
    router.push(`/catalogue?q=${encodeURIComponent(trimmed)}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeIndex >= 0 && results[activeIndex]) {
      goToItem(results[activeIndex]!);
      return;
    }
    runFullSearch();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>, openPanel: () => void) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (overlayOpen) closeSearch(true);
      else {
        setInlineOpen(false);
        inlineInputRef.current?.blur();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openPanel();
      if (results.length === 0) return;
      setActiveIndex((index) => (index < results.length - 1 ? index + 1 : 0));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      openPanel();
      if (results.length === 0) return;
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1));
      return;
    }
    if (event.key === "Enter" && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault();
      goToItem(results[activeIndex]!);
    }
  }

  function viewAll() {
    const queryString = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    closeSearch();
    router.push(`/catalogue${queryString}`);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="header-search-trigger"
        aria-label="Search products"
        aria-expanded={overlayOpen}
        aria-controls="header-search-overlay"
        onClick={() => {
          if (overlayOpen) closeSearch(true);
          else openOverlay();
        }}
      >
        <SearchIcon size={18} />
      </button>

      <div
        ref={inlineRef}
        className={`header-search-modern${inlineOpen ? " is-open" : ""}${query.trim() ? " has-query" : ""}`}
      >
        <form className="header-search-form" role="search" aria-label="Search Rexyl products" onSubmit={submit}>
          <label htmlFor="header-product-search" className="sr-only">
            Search products
          </label>
          <span className="header-search-icon" aria-hidden="true">
            <SearchIcon />
          </span>
          <input
            ref={inlineInputRef}
            id="header-product-search"
            type="search"
            role="combobox"
            aria-expanded={inlineOpen}
            aria-controls="header-search-inline-panel"
            aria-autocomplete="list"
            aria-activedescendant={
              inlineOpen && activeIndex >= 0 ? `header-search-inline-option-${activeIndex}` : undefined
            }
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            onFocus={() => setInlineOpen(true)}
            onClick={() => setInlineOpen(true)}
            onKeyDown={(event) => handleKeyDown(event, () => setInlineOpen(true))}
            placeholder="Search products"
            autoComplete="off"
            spellCheck={false}
          />
          {query ? (
            <button
              type="button"
              className="header-search-clear"
              aria-label="Clear search"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery("");
                setActiveIndex(-1);
                inlineInputRef.current?.focus();
                setInlineOpen(true);
              }}
            >
              <CloseIcon size={13} />
            </button>
          ) : (
            <kbd className="header-search-kbd" aria-hidden="true">
              {shortcutLabel}
            </kbd>
          )}
        </form>
        {inlineOpen ? (
          <SearchSuggestions
            results={results}
            query={query}
            idPrefix="header-search-inline"
            activeIndex={activeIndex}
            onActive={setActiveIndex}
            onSelect={goToItem}
            onViewAll={viewAll}
          />
        ) : null}
      </div>

      {overlayOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={overlayRef}
              id="header-search-overlay"
              className="header-search-overlay"
              role="dialog"
              aria-modal="true"
              aria-label="Search Rexyl products"
            >
              <div className="container">
                <div className="header-search-overlay-row">
                  <form className="header-search-form" role="search" onSubmit={submit}>
                    <label htmlFor="header-search-overlay-input" className="sr-only">
                      Search products
                    </label>
                    <span className="header-search-icon" aria-hidden="true">
                      <SearchIcon size={19} />
                    </span>
                    <input
                      ref={overlayInputRef}
                      id="header-search-overlay-input"
                      type="search"
                      role="combobox"
                      aria-expanded="true"
                      aria-controls="header-search-overlay-panel"
                      aria-autocomplete="list"
                      aria-activedescendant={
                        activeIndex >= 0 ? `header-search-overlay-option-${activeIndex}` : undefined
                      }
                      value={query}
                      onChange={(event) => updateQuery(event.target.value)}
                      onKeyDown={(event) => handleKeyDown(event, () => undefined)}
                      placeholder="Search products, fabrics or categories…"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {query ? (
                      <button
                        type="button"
                        className="header-search-clear"
                        aria-label="Clear search"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setQuery("");
                          setActiveIndex(-1);
                          overlayInputRef.current?.focus();
                        }}
                      >
                        <CloseIcon size={14} />
                      </button>
                    ) : null}
                  </form>
                  <button type="button" className="header-search-close" onClick={() => closeSearch(true)}>
                    Close
                  </button>
                </div>
                <SearchSuggestions
                  results={results}
                  query={query}
                  idPrefix="header-search-overlay"
                  activeIndex={activeIndex}
                  onActive={setActiveIndex}
                  onSelect={goToItem}
                  onViewAll={viewAll}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

const socialProfiles = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M5.25 8.7h3.3V19h-3.3V8.7Zm1.65-1.4a1.9 1.9 0 1 1 0-3.8 1.9 1.9 0 0 1 0 3.8ZM10.7 8.7h3.16v1.4h.05c.44-.84 1.52-1.72 3.13-1.72 3.35 0 3.97 2.2 3.97 5.06V19h-3.3v-4.93c0-1.18-.02-2.7-1.65-2.7-1.65 0-1.9 1.29-1.9 2.61V19h-3.3V8.7Z" />
      </svg>
    ),
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="17.6" cy="6.5" r="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    label: "Facebook",
    href: "https://www.facebook.com/",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M13.55 21v-8.15h2.74l.41-3.18h-3.15v-2.03c0-.92.27-1.55 1.58-1.55h1.69V3.25A22.2 22.2 0 0 0 14.36 3c-2.44 0-4.11 1.49-4.11 4.23v2.44H7.5v3.18h2.75V21h3.3Z" />
      </svg>
    ),
  },
  {
    label: "YouTube",
    href: "https://www.youtube.com/",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M23.2 7.1a3 3 0 0 0-2.1-2.12C19.25 4.47 12 4.47 12 4.47s-7.25 0-9.1.5A3 3 0 0 0 .8 7.1 31.3 31.3 0 0 0 .3 12c0 1.65.17 3.3.5 4.9a3 3 0 0 0 2.1 2.12c1.85.51 9.1.51 9.1.51s7.25 0 9.1-.51a3 3 0 0 0 2.1-2.12c.33-1.6.5-3.25.5-4.9s-.17-3.3-.5-4.9ZM9.7 15.45v-6.9l5.95 3.45-5.95 3.45Z" />
      </svg>
    ),
  },
] as const;

export function BackToTop() {
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (pathname?.startsWith("/admin") || pathname?.startsWith("/desk")) {
      setVisible(false);
      return;
    }
    const update = () => {
      const scrollY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      setVisible(scrollY > 200);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [pathname]);

  if (pathname?.startsWith("/admin") || pathname?.startsWith("/desk")) return null;

  const scrollToTop = () => {
    const isReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: isReduced ? "auto" : "smooth" });
    if (document.documentElement) {
      document.documentElement.scrollTo({ top: 0, behavior: isReduced ? "auto" : "smooth" });
    }
  };

  return (
    <button
      type="button"
      className={`back-to-top${visible ? " is-visible" : ""}`}
      aria-label="Back to top"
      title="Back to top"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      onClick={scrollToTop}
    >
      <svg
        viewBox="0 0 20 20"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M10 15.5V4.5m0 0-4.5 4.5M10 4.5l4.5 4.5" />
      </svg>
    </button>
  );
}

function SocialLinks() {
  return (
    <ul className="footer-social-list" aria-label="Social media">
      {socialProfiles.map(({ label, href, icon }) => (
        <li key={label}>
          <a
            className="footer-social-link"
            href={href}
            target="_blank"
            rel="noreferrer"
            aria-label={label}
            title={label}
          >
            {icon}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SiteHeader({ variant = "default" }: { variant?: "default" | "glass" }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";
  const links = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/catalogue" },
    { label: "How We Work", href: "/how-we-communicate" },
    { label: "Materials", href: "/materials" },
    ...(experimentEnabled
      ? [{ label: "Insights", href: "/insights" }]
      : []),
    { label: "About", href: "/about" },
  ];

  return (
    <header className={`site-header${variant === "glass" ? " site-header-glass" : ""}${experimentEnabled ? " site-header-experiment" : ""}`}>
      <div className="container">
        <Link href="/" className="brand" aria-label={`${site.name} home`}>
          <RexylLogo variant="dark" height={36} />
        </Link>
        <nav id="primary-nav" className={`nav ${mobileOpen ? "open" : ""}`} aria-label="Primary">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={pathname === link.href || pathname.startsWith(`${link.href}/`) ? "is-current" : undefined}
              aria-current={pathname === link.href || pathname.startsWith(`${link.href}/`) ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/customer/login"
            className="mobile-nav-buyer"
            onClick={() => setMobileOpen(false)}
          >
            Buyer sign in
          </Link>
          <Link
            href="/brief"
            className="mobile-nav-inquiry btn btn-primary btn-sm"
            onClick={() => setMobileOpen(false)}
          >
            Start an inquiry
          </Link>
        </nav>
        <HeaderSearch onOpen={() => setMobileOpen(false)} />
        <div className="nav-cta">
          <Link href="/customer/login" className="btn btn-sm header-buyer-login">
            Buyer sign in
          </Link>
          <Link href="/brief" className="btn btn-primary btn-sm header-inquiry" onClick={() => setMobileOpen(false)}>
            Start an inquiry
          </Link>
          <button
            type="button"
            className="mobile-toggle"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="primary-nav"
            onClick={() => setMobileOpen((o) => !o)}
          >
            <span className={`menu-icon${mobileOpen ? " is-open" : ""}`} aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ buyerPortal = false }: { buyerPortal?: boolean } = {}) {
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1") {
    return <ExperimentFooter buyerPortal={buyerPortal} />;
  }

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link href="/" className="brand" aria-label={`${site.name} home`}>
              <RexylLogo variant="light" height={36} />
            </Link>
            <p className="footer-summary">
              Apparel sourcing from Bangladesh for international buyers: Knits, Woven, Denim, Sweaters and imported raw materials.
            </p>
            <p className="footer-meta">{site.address}</p>
            <p className="footer-meta">{site.hours}</p>
          </div>
          <nav className="footer-column footer-explore" aria-label="Footer explore">
            <h4>Explore</h4>
            {buyerPortal ? (
              <>
                <Link href="/customer/dashboard">Buyer Dashboard</Link>
                <Link href="/customer/briefs">My Briefs</Link>
                <Link href="/customer/messages">Messages</Link>
              </>
            ) : null}
            <Link href="/catalogue">Product Catalogue</Link>
            <Link href="/capabilities">Sourcing Guide</Link>
            <Link href="/how-we-communicate">Communication Standard</Link>
            <Link href="/materials">Imported Materials</Link>
            <Link href="/about">About Rexyl &amp; MD</Link>
          </nav>
          <div className="footer-column">
            <h4>Markets</h4>
            <ul className="footer-markets-list">
              {site.markets.map((market) => <li key={market}>{market}</li>)}
            </ul>
          </div>
          <div className="footer-column">
            <h4>Desk Contact</h4>
            <div className="footer-contact-links">
              <a href={`mailto:${site.email}`}>{site.email}</a>
              <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>
              <a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a>
            </div>
            <div className="footer-legal">
              <Link href="/privacy">Privacy Policy</Link>
              <Link href="/terms">Terms &amp; Disclaimers</Link>
              {buyerPortal ? (
                <Link href="/customer/profile">Profile &amp; Security</Link>
              ) : (
                <Link href="/customer/login">Buyer sign in</Link>
              )}
            </div>
          </div>
          <div className="footer-column">
            <h4>Social</h4>
            <SocialLinks />
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getUTCFullYear()} {site.name}. All rights reserved.</span>
          <span>{site.footer.note}</span>
        </div>
      </div>
    </footer>
  );
}

function ExperimentFooter({ buyerPortal = false }: { buyerPortal?: boolean }) {
  const links = buyerPortal
    ? [
        { label: "Buyer dashboard", href: "/customer/dashboard" },
        { label: "My briefs", href: "/customer/briefs" },
        { label: "Messages", href: "/customer/messages" },
        { label: "Profile & security", href: "/customer/profile" },
        { label: "Product catalogue", href: "/catalogue" },
        { label: "How we communicate", href: "/how-we-communicate" },
        { label: "About", href: "/about" },
      ]
    : [
        { label: "Product catalogue", href: "/catalogue" },
        { label: "How we communicate", href: "/how-we-communicate" },
        { label: "Capabilities", href: "/capabilities" },
        { label: "Materials", href: "/materials" },
        { label: "Insights", href: "/insights" },
        { label: "About", href: "/about" },
        { label: "Buyer sign in", href: "/customer/login" },
      ];

  return (
    <footer className="footer experiment-footer">
      <div className="container">
        <div className="experiment-footer-grid">
          <div>
            <Link href="/" className="brand" aria-label={`${site.name} home`}>
              <RexylLogo variant="light" height={36} />
            </Link>
            <p className="experiment-footer-description">
              Apparel sourcing from Bangladesh for international buyers: Knits, Woven, Denim, Sweaters and imported raw materials.
            </p>
            <div className="experiment-footer-social">
              <h2>Social</h2>
              <SocialLinks />
            </div>
          </div>
          <nav aria-label="Footer links">
            <h2>Explore</h2>
            {links.map((link) => (
              <Link href={link.href} key={link.href}>{link.label}</Link>
            ))}
          </nav>
          <address>
            <h2>Contact</h2>
            <p>{site.address}</p>
            <p>{site.hours}</p>
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>
            <a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a>
          </address>
        </div>
        <div className="experiment-footer-bottom">
          <span>© {new Date().getUTCFullYear()} {site.name}. All rights reserved.</span>
          <nav aria-label="Legal">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
