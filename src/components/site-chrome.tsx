import Link from "next/link";
import { site, responsePromiseText } from "@/content/site";

export function SiteHeader() {
  return (
    <>
      <div className="utility">
        <div className="container between">
          <span>{site.markets.join(" · ")}</span>
          <span>{site.hours} · {responsePromiseText}</span>
        </div>
      </div>
      <header className="site-header">
        <div className="container">
          <Link href="/" className="brand" aria-label={`${site.deskName} home`}>
            <span className="brand-mark" aria-hidden="true">RX</span>
            <span>
              Rexyl <span className="muted" style={{ fontWeight: 500 }}>Sourcing Desk</span>
            </span>
          </Link>
          <nav className="nav" aria-label="Primary">
            <Link href="/how-we-communicate">How we communicate</Link>
            <Link href="/capabilities">Capabilities</Link>
            <Link href="/materials">Materials</Link>
            <Link href="/about">About</Link>
          </nav>
          <div className="nav-cta">
            <Link href="/#ask" className="btn btn-ghost btn-sm">Ask about Rexyl</Link>
            <Link href="/brief" className="btn btn-primary btn-sm">Start a brief</Link>
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Link href="/" className="brand" style={{ marginBottom: 10 }}>
              <span className="brand-mark" aria-hidden="true">RX</span>
              <span>{site.name}</span>
            </Link>
            <p className="small muted" style={{ maxWidth: "36ch" }}>
              Apparel sourcing from Bangladesh. Rexyl coordinates; partner factories manufacture.
            </p>
            <p className="small muted">{site.hours}</p>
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
              <span key={market} style={{ display: "block", padding: "3px 0", color: "var(--ink-soft)", fontSize: "0.9rem" }}>{market}</span>
            ))}
          </div>
          <div>
            <h4>Contact</h4>
            <a href={`mailto:${site.email}`}>{site.email}</a>
            <a href={`mailto:${site.infoEmail}`}>{site.infoEmail}</a>
            {site.footer.legal.map((item) => (
              <Link key={item.href} href={item.href}>{item.label}</Link>
            ))}
          </div>
        </div>
        <hr />
        <div className="between small muted">
          <span>© {new Date().getFullYear()} {site.name}. All rights reserved.</span>
          <span>{site.footer.note}</span>
        </div>
      </div>
    </footer>
  );
}
