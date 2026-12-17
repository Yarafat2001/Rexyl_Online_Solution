import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { RexylLogo } from "@/components/brand-logo";
import { currentStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { ROLE_DIRECTORY } from "@/domain/permissions";
import { Badge } from "@/components/ui";
import { site } from "@/content/site";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = {
  title: "Sign in — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await currentStaff();
  if (staff) redirect("/desk");
  const notice = noticeFrom(await searchParams);

  const isMemory = config.isProduction ? false : (await getRepo()).kind === "memory";

  return (
    <main className="login-page" id="main">
      <div className="login-wrap">
        <div className="login-header">
          <Link href="/" className="brand">
            <RexylLogo variant="dark" height={36} />
          </Link>
          <Link href="/brief" className="btn btn-sm">
            Public Buyer Portal →
          </Link>
        </div>

        <div className="login-grid">
          {/* Left: Sign In Card */}
          <div className="card login-panel">
            <p className="eyebrow" style={{ marginBottom: 8 }}>Internal Desk Access</p>
            <h1 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Sign in to Rexyl CRM</h1>
            <p className="small muted" style={{ marginBottom: 18 }}>
              Internal sourcing desk for coordinators, managers, finance auditors, and administrators.
            </p>
            {notice ? (
              <div
                className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"}
                role="status"
                style={{ marginBottom: 14 }}
              >
                {notice.message}
              </div>
            ) : null}
            <Suspense fallback={<p className="small muted">Loading login controls…</p>}>
              <LoginForm isMemoryAdapter={isMemory} />
            </Suspense>
            <p className="small muted" style={{ marginTop: 14, marginBottom: 0 }}>
              Customers sign in separately through the <Link href="/customer/login">customer portal</Link>. Staff accounts are invitation-only.
            </p>
            {process.env.NEXT_PUBLIC_EXPERIMENT === "1" ? (
              <p className="small" style={{ marginTop: 10, marginBottom: 0 }}>
                <Link href="/customer/login">Approved buyer? Access the Buyer Portal →</Link>
              </p>
            ) : null}
          </div>

          {/* Right: BRD Role Architecture Directory */}
          <div className="card login-panel login-roles">
            <div className="between" style={{ marginBottom: 8 }}>
              <p className="eyebrow" style={{ margin: 0 }}>BRD Access Directory</p>
              <Badge tone="brand">BRD v1.0 MVP</Badge>
            </div>
            <h2 style={{ fontSize: "1.2rem", marginBottom: 8 }}>Who accesses what?</h2>
            <p className="small muted" style={{ marginBottom: 14 }}>
              Rexyl enforces distinct access for external buyers and four internal desk roles:
            </p>

            <div className="stack" style={{ gap: 10 }}>
              {ROLE_DIRECTORY.map((dir) => (
                <div
                  key={dir.code}
                  style={{
                    padding: 10,
                    background: "var(--paper)",
                    borderLeft: dir.code === "MD" ? "3px solid var(--red)" : "3px solid var(--ink)",
                  }}
                >
                  <div className="between" style={{ marginBottom: 2 }}>
                    <strong style={{ fontSize: "0.85rem" }}>{dir.title}</strong>
                    <Badge tone={dir.code === "PUBLIC_BUYER" ? "info" : "neutral"}>
                      {dir.code}
                    </Badge>
                  </div>
                  <p className="small muted" style={{ margin: 0, fontSize: "0.78rem" }}>
                    {dir.scopeSummary}
                  </p>
                  {isMemory && dir.demoEmail ? (
                    <span className="small" style={{ fontSize: "0.74rem", color: "var(--red)", fontWeight: 600 }}>
                      Demo: {dir.demoEmail}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="between" style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--line)", fontSize: "0.8rem" }}>
              <span className="muted">{site.address.split(",")[0]}</span>
              <span className="muted">{site.hours.split("·")[0]?.trim()}</span>
            </div>
          </div>
        </div>

        <p className="small muted login-footnote">
          {site.name} · Every desk interaction is strictly attributed and audited.
        </p>
      </div>
    </main>
  );
}
