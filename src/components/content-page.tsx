import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { site } from "@/content/site";

export function ContentPage({
  eyebrow,
  title,
  lede,
  children,
  cta = true,
}: {
  eyebrow: string;
  title: string;
  lede: string;
  children: ReactNode;
  cta?: boolean;
}) {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <section className="section" style={{ paddingBottom: 20 }}>
          <div className="container" style={{ maxWidth: 860 }}>
            <p className="eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="lede">{lede}</p>
          </div>
        </section>
        <section className="section" style={{ paddingTop: 12 }}>
          <div className="container" style={{ maxWidth: 860 }}>{children}</div>
        </section>
        {cta ? (
          <section className="section section-alt">
            <div className="container" style={{ maxWidth: 860 }}>
              <div className="between">
                <div>
                  <h2 style={{ marginBottom: 4 }}>Have a specific requirement?</h2>
                  <p className="muted" style={{ margin: 0 }}>The brief is the fastest route to a named person and a written answer.</p>
                </div>
                <div className="row">
                  <Link href="/brief" className="btn btn-primary">Start a sourcing brief</Link>
                  <a href={`mailto:${site.email}`} className="btn">{site.email}</a>
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
