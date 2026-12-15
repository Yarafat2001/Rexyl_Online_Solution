import Link from "next/link";
import { site } from "@/content/site";
import { RexylLogo } from "@/components/brand-logo";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container">
        <Link href="/" className="brand" aria-label={`${site.name} home`}>
          <RexylLogo variant="dark" height={34} />
        </Link>
        <nav className="nav" aria-label="Primary">
          <Link href="/how-we-communicate">Communication</Link>
          <Link href="/capabilities">Capabilities</Link>
          <Link href="/materials">Materials</Link>
          <Link href="/about">About</Link>
        </nav>
        <div className="nav-cta">
          <Link href="/#ask" className="btn btn-ghost btn-sm">Ask Rexyl</Link>
          <Link href="/brief" className="btn btn-primary btn-sm">Start a brief</Link>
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
            <p className="small" style={{ color: "#a5a39c", maxWidth: "36ch" }}>
              Apparel sourcing from Bangladesh for international brands. Rexyl coordinates; manufacturing partners produce.
            </p>
            <p className="small" style={{ color: "#85837c", marginBottom: 4 }}>{site.address}</p>
            <p className="small" style={{ color: "#85837c", marginBottom: 0 }}>{site.hours}</p>
          </div>
          <div>
            <h4>Explore</h4>
            {site.footer.explore.map((item) => (
              <Link key={item.href} href={item.href}>{item.label}</Link>
            ))}
          </div>
          <div>
            <h4>Markets</h4>
            {site.markets.map((market) => (
              <span key={market} style={{ display: "block", padding: "3px 0", color: "#c2c0b8", fontSize: "0.9rem" }}>{market}</span>
            ))}
          </div>
          <div>
            <h4>Contact</h4>
            <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <a href={`tel:${site.phone.replace(/\s+/g, "")}`}>{site.phone}</a>
            {site.footer.legal.map((item) => (
              <Link key={item.href} href={item.href}>{item.label}</Link>
            ))}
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
