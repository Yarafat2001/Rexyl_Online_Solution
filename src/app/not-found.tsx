import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";

export default function NotFound() {
  return (
    <div className="public-home content-page-shell">
      <SiteHeader />
      <main className="section" id="main">
        <div className="container" style={{ maxWidth: 640 }}>
          <div className="card" style={{ textAlign: "center" }}>
            <p className="eyebrow" style={{ justifyContent: "center" }}>404</p>
            <h1 style={{ fontSize: "1.9rem" }}>This page does not exist.</h1>
            <p className="muted">The link may be old, or the brief may have been archived. Start from the homepage or the sourcing brief.</p>
            <div className="row" style={{ justifyContent: "center" }}>
              <Link href="/" className="btn">Back to home</Link>
              <Link href="/brief" className="btn btn-primary">Start a brief</Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
