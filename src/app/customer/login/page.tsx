import type { Metadata } from "next";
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
  if (auth) redirect("/customer/dashboard");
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
          <Link href="/login" className="btn btn-sm">Staff sign in →</Link>
        </div>
        <div className="card login-panel">
          <p className="eyebrow" style={{ marginBottom: 8 }}>Customer Portal</p>
          <h1 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Sign in to your sourcing workspace</h1>
          <p className="small muted" style={{ marginBottom: 18 }}>
            Use the verified email from your inquiry. We will send a secure, single-use link. Customers sign in separately from Rexyl staff.
          </p>
          {notice ? (
            <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 14 }}>
              {notice.message}
            </div>
          ) : null}
          {error === "invalid" ? (
            <div className="callout callout-danger" role="alert" style={{ marginBottom: 14 }}>
              That sign-in link is invalid, expired or already used. Request a new one below.
            </div>
          ) : null}
          {error === "rate_limited" ? (
            <div className="callout callout-danger" role="alert" style={{ marginBottom: 14 }}>
              Too many attempts. Please wait a few minutes and try again.
            </div>
          ) : null}
          <CustomerLoginForm />
        </div>
        <p className="small muted login-footnote">
          New buyer? <Link href="/brief">Start an inquiry</Link>. A customer workspace is created automatically after a valid inquiry.
        </p>
      </div>
    </main>
  );
}
