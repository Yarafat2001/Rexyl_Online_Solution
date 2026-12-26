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
  title: "Admin Sign In — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await currentStaff();
  if (staff) redirect("/admin");
  const notice = noticeFrom(await searchParams);

  const isMemory = config.isProduction ? false : (await getRepo()).kind === "memory";

  return (
    <main className="login-page" id="main">
      <div className="login-wrap">
        <div className="login-header">
          <Link href="/" className="brand">
            <RexylLogo variant="dark" height={36} />
          </Link>
          <div className="row">
            <Link href="/" className="btn btn-ghost btn-sm">Public website</Link>
            <Link href="/customer/login" className="btn btn-sm">Buyer Portal →</Link>
          </div>
        </div>

        <div className="login-grid">
          <div className="card login-panel">
            <h1 style={{ fontSize: "1.65rem", marginBottom: 6 }}>Rexyl Admin Console</h1>
            <p className="small muted" style={{ marginBottom: 18 }}>
              Dedicated internal workspace separated from the public website. Authorized Super Admin (MD/CEO) and Admin staff only.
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
            <Suspense fallback={<p className="small muted">Loading sign-in controls…</p>}>
              <LoginForm isMemoryAdapter={isMemory} />
            </Suspense>
          </div>

          <div className="card login-panel login-roles">
            <div className="between" style={{ marginBottom: 10 }}>
              <h2 style={{ fontSize: "1.15rem", margin: 0 }}>Two-Role Access Model</h2>
              <Badge tone="brand">Strict RBAC</Badge>
            </div>
            <p className="small muted" style={{ marginBottom: 14 }}>
              Internal admin access is streamlined to two roles. Confidential financial, governance and audit controls remain strictly at the Super Admin (MD/CEO) tier.
            </p>

            <div className="stack" style={{ gap: 10 }}>
              {ROLE_DIRECTORY.map((dir) => (
                <div
                  key={dir.code}
                  className="role-summary-item"
                >
                  <div className="between" style={{ marginBottom: 4 }}>
                    <strong style={{ fontSize: "0.88rem" }}>{dir.title}</strong>
                    <Badge tone={dir.code === "MD" ? "brand" : dir.code === "PUBLIC_BUYER" ? "info" : "neutral"}>
                      {dir.code === "MD" ? "Super Admin" : dir.code === "ADMIN" ? "Admin" : "Buyer"}
                    </Badge>
                  </div>
                  <p className="small muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                    {dir.scopeSummary}
                  </p>
                  {isMemory && dir.demoEmail ? (
                    <span className="small num" style={{ display: "inline-block", marginTop: 4, fontSize: "0.75rem", color: "var(--red)", fontWeight: 600 }}>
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
          {site.name} · Admin console at <code>/admin</code> · Every action is attributed and audited.
        </p>
      </div>
    </main>
  );
}
