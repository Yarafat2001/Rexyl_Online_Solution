"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { site } from "@/content/site";
import { RexylLogo } from "@/components/brand-logo";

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
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 640);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  if (!visible) return null;
  return (
    <button
      type="button"
      className="back-to-top"
      aria-label="Go to top"
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="m5 14 7-7 7 7M12 7v12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function SocialLinks() {
  return (
    <>
      <ul className="footer-social-list" aria-label="Social media demo destinations">
        {socialProfiles.map(({ label, href, icon }) => (
          <li key={label}>
            <a
              className="footer-social-link"
              href={href}
              target="_blank"
              rel="noreferrer"
              aria-label={`${label} demo destination; official Rexyl profile link pending`}
              title={`${label} (demo destination)`}
            >
              {icon}
            </a>
          </li>
        ))}
      </ul>
      <p className="footer-social-note">Demo destinations — replace with Rexyl’s official profile links before launch.</p>
    </>
  );
}

export function SiteHeader({ variant = "default" }: { variant?: "default" | "glass" }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const experimentEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = searchQuery.trim();
    if (query) router.push(`/capabilities?q=${encodeURIComponent(query)}`);
  }
  const links = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/capabilities" },
    { label: "How We Work", href: "/how-we-communicate" },
    { label: "Materials", href: "/materials" },
    { label: "About", href: "/about" },
    ...(process.env.NEXT_PUBLIC_EXPERIMENT === "1"
      ? [{ label: "Insights", href: "/insights/digital-product-passport" }]
      : []),
    ...(!experimentEnabled ? [{ label: "CRM Login", href: "/login" }] : []),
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
            href="/brief"
            className="mobile-nav-inquiry btn btn-primary btn-sm"
            onClick={() => setMobileOpen(false)}
          >
            Start an inquiry
          </Link>
          {experimentEnabled ? (
            <Link
              href="/login"
              className="mobile-nav-login btn btn-primary btn-sm"
              onClick={() => setMobileOpen(false)}
            >
              CRM Login
            </Link>
          ) : null}
        </nav>
        {experimentEnabled ? (
          <form className="header-search" role="search" aria-label="Search Rexyl products" onSubmit={submitSearch}>
            <label htmlFor="header-product-search" className="sr-only">Search products</label>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="m16 16 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              id="header-product-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search products"
              autoComplete="off"
            />
          </form>
        ) : null}
        <div className="nav-cta">
          {experimentEnabled ? (
            <>
              <Link href="/brief" className="btn btn-sm header-inquiry-experimental" onClick={() => setMobileOpen(false)}>
                Start an inquiry
              </Link>
              <Link href="/login" className="btn btn-primary btn-sm header-crm-login" onClick={() => setMobileOpen(false)}>
                CRM Login
              </Link>
            </>
          ) : (
            <Link href="/brief" className="btn btn-primary btn-sm" onClick={() => setMobileOpen(false)}>
              Start an inquiry
            </Link>
          )}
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

export function SiteFooter() {
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1") {
    return <ExperimentFooter />;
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
            <Link href="/capabilities">Products &amp; Sourcing</Link>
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
              <Link href="/login">Staff Desk Login</Link>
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

function ExperimentFooter() {
  const links = [
    ...site.footer.explore,
    { label: "Insights", href: "/insights/digital-product-passport" },
    { label: "CRM Login", href: "/login" },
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
