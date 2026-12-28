import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RexylLogo } from "@/components/brand-logo";
import { CustomerLoginForm } from "@/components/customer-login-form";
import { currentCustomer } from "@/lib/customer-auth";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = {
  title: "Customer sign in — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

const BUYER_POINTS = [
  {
    title: "Track every brief",
    body: "See status, questions and next steps at a glance.",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 4h14v16H5z" />
        <path d="M8 9h8M8 13h6M8 17h4" />
      </svg>
    ),
  },
  {
    title: "One written record",
    body: "Messages and shared documents stay together.",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16v10H9l-5 4V6Z" />
        <path d="M8 10h8M8 13h5" />
      </svg>
    ),
  },
  {
    title: "A named desk contact",
    body: "Know exactly who to ask and what happens next.",
    icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5 20c0-3.3 3.1-5.6 7-5.6s7 2.3 7 5.6" />
      </svg>
    ),
  },
] as const;

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await currentCustomer();
  if (auth && (process.env.NEXT_PUBLIC_EXPERIMENT !== "1" || auth.customer.status === "APPROVED")) {
    redirect("/customer/dashboard");
  }
  const params = await searchParams;
  const notice = noticeFrom(params);
  const error = typeof params.error === "string" ? params.error : null;

  return (
    <main className="login-page buyer-login-page" id="main">
      <div className="login-wrap buyer-login-wrap">
        <div className="login-header">
          <Link href="/" className="brand">
            <RexylLogo variant="dark" height={36} />
          </Link>
          <div className="row">
            <Link href="/" className="btn btn-ghost btn-sm">Public website</Link>
            <Link href="/brief" className="btn btn-sm">Start a brief →</Link>
          </div>
        </div>

        <div className="buyer-login-grid">
          <aside className="buyer-login-aside" aria-label="Buyer portal overview">
            <p className="login-eyebrow">Buyer Portal</p>
            <h2>Your sourcing workspace, in one place.</h2>
            <p className="buyer-login-lead">
              Follow every brief, message and document from one calm, organised place.
            </p>
            <ul className="buyer-login-points">
              {BUYER_POINTS.map((point, index) => (
                <li key={point.title} style={{ animationDelay: `${140 + index * 110}ms` }}>
                  <span className="buyer-login-point-icon" aria-hidden="true">{point.icon}</span>
                  <span>
                    <strong>{point.title}</strong>
                    <span>{point.body}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="buyer-login-trust">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 9.7 4.1-1.3 7-5.3 7-9.7V6l-7-3Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>Private access for approved buyers.</span>
            </p>
          </aside>

          <section className="card login-panel buyer-login-card" aria-labelledby="buyer-login-title">
            <p className="login-eyebrow">Welcome back</p>
            <h1 id="buyer-login-title">Buyer portal sign in</h1>
            <p className="small muted buyer-login-intro">
              Use the business email linked to your Rexyl brief.
            </p>

            {notice ? (
              <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 14 }}>
                {notice.message}
              </div>
            ) : null}
            {error === "invalid" ? (
              <div className="callout callout-danger" role="alert" style={{ marginBottom: 14 }}>
                That sign-in link is invalid, expired or already used. Request a fresh link below.
              </div>
            ) : null}
            {error === "pending" ? (
              <div className="callout" role="status" style={{ marginBottom: 14 }}>
                Your buyer portal access is still pending Rexyl desk review. We will email your activation link once approved.
              </div>
            ) : null}
            {error === "rate_limited" ? (
              <div className="callout callout-danger" role="alert" style={{ marginBottom: 14 }}>
                Too many attempts. Please wait a few minutes and try again.
              </div>
            ) : null}

            <Suspense fallback={<p className="small muted">Loading sign-in form…</p>}>
              <CustomerLoginForm />
            </Suspense>

            <p className="buyer-login-signup">
              New to Rexyl? <Link href="/brief">Start a sourcing brief →</Link>
            </p>
          </section>
        </div>

        <p className="small muted login-footnote">
          Rexyl Textile Limited · Buyer Portal
        </p>
      </div>
    </main>
  );
}
