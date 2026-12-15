"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { site } from "@/content/site";
import { RexylLogo } from "@/components/brand-logo";

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const links = [
    { label: "Home", href: "/" },
    { label: "Products", href: "/capabilities" },
    { label: "How We Work", href: "/how-we-communicate" },
    { label: "Materials", href: "/materials" },
    { label: "About", href: "/about" },
  ];

  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand" aria-label={`${site.name} home`}>
          <RexylLogo variant="dark" height={36} />
        </Link>
        <nav id="primary-nav" className={`nav ${mobileOpen ? "open" : ""}`} aria-label="Primary">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={pathname === link.href ? "is-current" : undefined}
              aria-current={pathname === link.href ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="nav-cta">
          <Link href="/brief" className="btn btn-primary btn-sm" onClick={() => setMobileOpen(false)}>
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

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link href="/" className="brand" style={{ marginBottom: 14 }}>
              <RexylLogo variant="light" height={36} />
            </Link>
            <p className="small" style={{ color: "#a5a39c", maxWidth: "36ch", marginTop: 10 }}>
              Apparel sourcing from Bangladesh for international buyers: Knits, Woven, Denim, Sweaters and imported raw materials.
            </p>
            <p className="small" style={{ color: "#85837c", marginBottom: 4 }}>{site.address}</p>
            <p className="small" style={{ color: "#85837c", marginBottom: 0 }}>{site.hours}</p>
          </div>
          <div>
            <h4>Explore</h4>
            <Link href="/capabilities">Products &amp; Sourcing</Link>
            <Link href="/how-we-communicate">Communication Standard</Link>
            <Link href="/materials">Imported Materials</Link>
            <Link href="/about">About Rexyl &amp; MD</Link>
          </div>
          <div>
            <h4>Markets</h4>
            {site.markets.map((market) => (
              <span key={market} style={{ display: "block", padding: "3px 0", color: "#c2c0b8", fontSize: "0.9rem" }}>{market}</span>
            ))}
          </div>
          <div>
            <h4>Desk Contact</h4>
            <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a>
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid rgba(255,255,255,0.12)" }}>
              <Link href="/privacy" style={{ fontSize: "0.82rem" }}>Privacy Policy</Link>
              <Link href="/terms" style={{ fontSize: "0.82rem" }}>Terms &amp; Disclaimers</Link>
              <Link href="/login" style={{ fontSize: "0.82rem", color: "#ff8a93", fontWeight: 700 }}>Staff Desk Login</Link>
            </div>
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
