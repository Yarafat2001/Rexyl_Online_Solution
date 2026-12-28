import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { RexylLogo } from "@/components/brand-logo";
import { currentStaff } from "@/lib/auth";
import { site } from "@/content/site";
import { noticeFrom } from "@/lib/notices";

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

  return (
    <main className="login-page admin-login-page" id="main">
      <div className="login-wrap admin-login-wrap">
        <div className="login-header">
          <Link href="/" className="brand">
            <RexylLogo variant="dark" height={36} />
          </Link>
          <div className="row">
            <Link href="/" className="btn btn-ghost btn-sm">Public website</Link>
            <Link href="/customer/login" className="btn btn-sm">Buyer Portal →</Link>
          </div>
        </div>

        <div className="admin-login-card">
          <aside className="admin-access" aria-labelledby="access-model-title">
            <div className="admin-access-head">
              <div>
                <p className="login-eyebrow">Access model</p>
                <h2 id="access-model-title">Two roles. One secure desk.</h2>
              </div>
              <span className="admin-shield" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 9.7 4.1-1.3 7-5.3 7-9.7V6l-7-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
            </div>
            <p className="admin-access-sub">Clear boundaries keep sensitive work with the MD.</p>

            <div className="login-role-grid">
              {ACCESS_ROLES.map((role) => (
                <article
                  key={role.code}
                  className={`login-role-card${role.primary ? " is-primary" : ""}`}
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

            <p className="admin-access-note">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3 5 6v5c0 4.4 2.9 8.4 7 9.7 4.1-1.3 7-5.3 7-9.7V6l-7-3Z" />
              </svg>
              <span>Role checked at every sign-in.</span>
            </p>
          </aside>

          <section className="admin-auth" aria-labelledby="admin-login-title">
            <p className="login-eyebrow">Internal workspace</p>
            <h1 id="admin-login-title">Rexyl Admin Console</h1>
            <p className="admin-auth-lead">For Rexyl Super Admin (MD/CEO) and Admin staff only.</p>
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
              <LoginForm />
            </Suspense>
          </section>
        </div>

        <p className="small muted login-footnote">
          {site.name} · Admin console at <code>/admin</code> · Every admin action is attributed and recorded.
        </p>
      </div>
    </main>
  );
}
