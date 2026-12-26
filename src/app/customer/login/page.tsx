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
            Enter the business email used on your approved sourcing brief. We will email you a secure, single-use link to open your workspace.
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
        </div>
        <p className="small muted login-footnote">
          New buyer? <Link href="/brief">Submit a sourcing brief</Link>. Once approved by the Rexyl desk, you will receive an email link to set up your profile.
        </p>
      </div>
    </main>
  );
}
