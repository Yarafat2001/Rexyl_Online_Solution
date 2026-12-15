"use client";

import { useState } from "react";
import Link from "next/link";
import { site } from "@/content/site";
import { RexylLogo } from "@/components/brand-logo";

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand" aria-label={`${site.name} home`}>
          <RexylLogo variant="dark" height={36} />
        </Link>
        <nav className={`nav ${mobileOpen ? "open" : ""}`} aria-label="Primary">
          <Link href="/#products" onClick={() => setMobileOpen(false)}>Products</Link>
          <Link href="/how-we-communicate" onClick={() => setMobileOpen(false)}>How We Work</Link>
          <Link href="/#materials" onClick={() => setMobileOpen(false)}>Materials</Link>
          <Link href="/about" onClick={() => setMobileOpen(false)}>About</Link>
          <Link href="/desk" onClick={() => setMobileOpen(false)}>Staff Desk</Link>
        </nav>
        <div className="nav-cta">
          <Link href="/#ask" className="btn btn-ghost btn-sm" onClick={() => setMobileOpen(false)}>
            Ask Rexyl
          </Link>
          <Link href="/brief" className="btn btn-primary btn-sm" onClick={() => setMobileOpen(false)}>
            Start a Brief
          </Link>
          <button
            type="button"
            className="mobile-toggle"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? "✕" : "☰"}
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
            <Link href="/#products">Products &amp; Sourcing</Link>
            <Link href="/how-we-communicate">Communication Standard</Link>
            <Link href="/#materials">Imported Materials</Link>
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
