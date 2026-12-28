import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { RexylLogo } from "@/components/brand-logo";
import { currentStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { site } from "@/content/site";
import { noticeFrom } from "@/lib/notices";
import { DEMO_BUYER, DEMO_STAFF } from "@/lib/demo-accounts";
import { isLoopbackAppUrl, isLoopbackHostHeaders } from "@/lib/customer-auth";

export const metadata: Metadata = {
  title: "Admin Sign In — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

const ACCESS_ROLES = [
  {
    code: "MD",
    label: "Super Admin",
    title: "MD / CEO",
    points: ["Everything in the desk", "Finance & order value", "Users, roles & settings", "Full audit history"],
    primary: true,
  },
  {
    code: "ADMIN",
    label: "Admin",
    title: "Desk operations",
    points: ["Briefs & buyer approvals", "Catalogue & documents", "DPP drafts", "Reports"],
    primary: false,
  },
] as const;

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await currentStaff();
  if (staff) redirect("/admin");
  const notice = noticeFrom(await searchParams);

  const repo = await getRepo();
  const hdrs = await headers();
  const showTestCredentials =
    repo.kind === "memory" && isLoopbackHostHeaders(hdrs) && isLoopbackAppUrl(config.appUrl);
  const testCredentials = showTestCredentials
    ? {
        staff: DEMO_STAFF.map((account) => ({ ...account })),
        buyer: {
          email: DEMO_BUYER.email,
          password: DEMO_BUYER.password,
          companyName: DEMO_BUYER.companyName,
        },
      }
    : null;

  return (
    <main className="login-page admin-login-page" id="main">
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

        <div className="login-grid admin-login-grid">
          <div className="card login-panel login-panel-admin">
            <div className="login-panel-head">
              <p className="login-eyebrow">Internal workspace</p>
              <h1 style={{ fontSize: "1.65rem", marginBottom: 6 }}>Rexyl Admin Console</h1>
              <p className="small muted" style={{ margin: 0 }}>
                For Rexyl Super Admin (MD/CEO) and Admin staff only.
              </p>
            </div>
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
              <LoginForm testCredentials={testCredentials} />
            </Suspense>
          </div>

          <aside className="card login-panel login-access" aria-labelledby="access-model-title">
            <div className="login-access-top">
              <div>
                <p className="login-eyebrow">Access model</p>
                <h2 id="access-model-title">Two roles. One secure desk.</h2>
              </div>
              <span className="login-access-badge">Strict access</span>
            </div>
            <p className="login-access-sub">Clear boundaries keep sensitive work with the MD.</p>

            <div className="login-access-visual" aria-hidden="true">
              <span className="login-visual-grid" />
              <span className="login-visual-ring ring-one" />
              <span className="login-visual-ring ring-two" />
              <span className="login-visual-beam" />
              <div className="login-visual-core">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 9.7 4.1-1.3 7-5.3 7-9.7V6l-7-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <strong>Rexyl Desk</strong>
                <span>Role checked at sign-in</span>
              </div>
              <span className="login-visual-pill pill-md">MD</span>
              <span className="login-visual-pill pill-admin">Admin</span>
            </div>

            <div className="login-role-grid">
              {ACCESS_ROLES.map((role, index) => (
                <article
                  key={role.code}
                  className={`login-role-card${role.primary ? " is-primary" : ""}`}
                  style={{ animationDelay: `${160 + index * 140}ms` }}
                >
                  <div className="login-role-head">
                    <span className="login-role-icon" aria-hidden="true">
                      {role.primary ? (
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 8l4 3 4-6 4 6 4-3-2 10H6L4 8Z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="4" y="7" width="16" height="12" rx="2" />
                          <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 12h16" />
                        </svg>
                      )}
                    </span>
                    <div>
                      <p className="login-role-code">{role.label}</p>
                      <h3>{role.title}</h3>
                    </div>
                  </div>
                  <ul className="login-role-points">
                    {role.points.map((point) => (
                      <li key={point}>
                        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m3 8.5 3 3 7-7" />
                        </svg>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <p className="login-access-note">
              <span className="login-access-note-dot" aria-hidden="true" />
              <span>
                Buyers sign in separately at the <Link href="/customer/login">Buyer Portal</Link>.
              </span>
            </p>
          </aside>
        </div>

        <p className="small muted login-footnote">
          {site.name} · Admin console at <code>/admin</code> · Every admin action is attributed and recorded.
        </p>
      </div>
    </main>
  );
}
