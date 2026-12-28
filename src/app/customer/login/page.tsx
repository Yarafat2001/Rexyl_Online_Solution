import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RexylLogo } from "@/components/brand-logo";
import { CustomerLoginForm } from "@/components/customer-login-form";
import { currentCustomer, isLocalPreviewMode } from "@/lib/customer-auth";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = {
  title: "Customer sign in — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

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
  const localMode = isLocalPreviewMode(await headers());

  return (
    <main className="login-page" id="main">
      <div className="login-wrap" style={{ maxWidth: 560 }}>
        <div className="login-header">
          <Link href="/" className="brand">
            <RexylLogo variant="dark" height={36} />
          </Link>
          <Link href="/brief" className="btn btn-sm">Start a brief →</Link>
        </div>
        <div className="card login-panel">
          <h1 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Buyer portal sign in</h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            {localMode
              ? "Enter the business email used on your approved sourcing brief to generate a secure, single-use sign-in link."
              : "Enter the business email used on your approved sourcing brief. We will email you a secure, single-use link to open your workspace."}
          </p>
          {localMode ? (
            <div className="callout" role="status" style={{ marginBottom: 14 }}>
              <strong style={{ display: "block", marginBottom: 4 }}>Demo mode</strong>
              <p className="small" style={{ margin: 0 }}>
                Email delivery isn&apos;t configured on this computer, so sign-in links appear on screen instead of in
                your inbox.
              </p>
              <details style={{ marginTop: 8 }}>
                <summary className="small" style={{ cursor: "pointer", fontWeight: 600, color: "var(--ink)" }}>
                  Demo operator: how to approve a buyer
                </summary>
                <p className="small" style={{ margin: "6px 0 0" }}>
                  Sign in to <Link href="/admin/login">Admin</Link> → Briefs → open the buyer&apos;s brief → click{" "}
                  <strong>Approve Buyer Access</strong>, then open or copy the single-use link shown on that brief page.
                </p>
              </details>
            </div>
          ) : null}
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
            <CustomerLoginForm localMode={localMode} />
          </Suspense>
        </div>
        <p className="small muted login-footnote">
          New buyer? <Link href="/brief">Submit a sourcing brief</Link>. Once approved by the Rexyl desk, you will receive an email link to set up your profile.
        </p>
      </div>
    </main>
  );
}
