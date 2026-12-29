import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { customerProfileView } from "@/domain/customer";
import { getRepo } from "@/lib/repo-index";
import { customerBriefDtos, customerMessageDtos } from "@/lib/customer-data";
import { Badge, Callout } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CustomerPasswordForm, CustomerProfileForm } from "@/components/customer-profile-form";

export const metadata: Metadata = { title: "Profile & Security — Rexyl Customer Portal", robots: { index: false } };

function formatMemberRole(role: string): string {
  if (role === "COMPANY_ADMIN") return "Company Admin";
  if (role === "MEMBER") return "Team Member";
  return role;
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14v2" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.5" />
    </svg>
  );
}

export default async function CustomerProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/profile");
  const params = await searchParams;
  const isSetup = params.setup === "1";
  const repo = await getRepo();

  const [briefs, messages] = await Promise.all([
    customerBriefDtos(repo, auth),
    customerMessageDtos(repo, auth),
  ]);

  const profile = customerProfileView(auth.customer, auth.memberships);
  const hasPassword = Boolean(auth.customer.hasPassword);
  const primaryMembership = profile.memberships[0] ?? null;
  const verified = Boolean(profile.user.emailVerifiedAt);
  const editEnabled = process.env.NEXT_PUBLIC_EXPERIMENT === "1";

  return (
    <>
      <div className="desk-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>{isSetup ? "Complete your buyer profile" : "Profile & account access"}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {isSetup
              ? "Your email is verified and portal access is active. Confirm your details and, if you like, create a password for faster sign-ins."
              : "Manage your contact details, sign-in methods and company access."}
          </p>
        </div>
        <div className="row">
          <Link href="/customer/briefs" prefetch={true} className="btn btn-sm">My briefs ({briefs.length})</Link>
          <Link href="/customer/dashboard" prefetch={true} className="btn btn-primary btn-sm">
            {isSetup ? "Open dashboard →" : "Dashboard →"}
          </Link>
        </div>
      </div>

      {isSetup ? (
        <div style={{ marginBottom: 18 }}>
          <Callout tone="ok" title="Email verified — your workspace is ready">
            Confirm your contact details below. You can also <a href="#password">create a password</a> for faster sign-ins, or keep using secure email links.
          </Callout>
        </div>
      ) : null}

      <div className="cp-account-strip" aria-label="Account summary">
        <div className="cp-account-item">
          <span className="cp-account-label">Verification</span>
          <span className="cp-account-value">{verified ? "Verified & active" : "Pending verification"}</span>
          <span className="cp-account-sub">
            {verified ? `Confirmed ${formatDate(profile.user.emailVerifiedAt)}` : "Check your inbox for the verification link"}
          </span>
        </div>
        <div className="cp-account-item">
          <span className="cp-account-label">Sign-in methods</span>
          <span className="cp-account-value">{hasPassword ? "Email link + password" : "Email link only"}</span>
          <span className="cp-account-sub">
            {hasPassword ? "Both sign-in methods are active" : "Password is optional — create one below"}
          </span>
        </div>
        <div className="cp-account-item">
          <span className="cp-account-label">Company</span>
          <span className="cp-account-value">{primaryMembership?.companyName ?? "Unassigned"}</span>
          <span className="cp-account-sub">
            {primaryMembership ? formatMemberRole(primaryMembership.role) : "No company membership"}
          </span>
        </div>
      </div>

      <div className="desk-grid">
        <div className="stack">
          <section className="card" aria-labelledby="profile-identity">
            <div className="between" style={{ marginBottom: 16 }}>
              <div>
                <h2 id="profile-identity" style={{ fontSize: "1.1rem", marginBottom: 2 }}>Identity &amp; contact details</h2>
                <p className="small muted" style={{ margin: 0 }}>Used by your Rexyl coordinator on active briefs and for sign-in emails.</p>
              </div>
              {verified ? (
                <Badge tone="ok" dot>Verified</Badge>
              ) : (
                <Badge tone="warn">Unverified</Badge>
              )}
            </div>

            {editEnabled ? (
              <>
                <div className="cp-readonly-row">
                  <div>
                    <span className="label">Business email</span>
                    <span className="cp-readonly-value">{profile.user.email}</span>
                  </div>
                  <span className="hint">Sign-in links and desk replies are sent here</span>
                </div>
                <CustomerProfileForm name={profile.user.fullName} phone={profile.user.phone} isSetup={isSetup} />
              </>
            ) : (
              <dl className="small" style={{ display: "grid", gridTemplateColumns: "130px minmax(0, 1fr)", gap: "8px 12px", margin: 0 }}>
                <dt className="muted">Full name</dt><dd style={{ margin: 0, fontWeight: 600 }}>{profile.user.fullName}</dd>
                <dt className="muted">Business email</dt><dd style={{ margin: 0 }}>{profile.user.email}</dd>
                <dt className="muted">Phone</dt><dd style={{ margin: 0 }}>{profile.user.phone ?? "Not provided"}</dd>
              </dl>
            )}
          </section>

          <section className="card" id="password" aria-labelledby="profile-security">
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <h2 id="profile-security" style={{ fontSize: "1.1rem", marginBottom: 2 }}>Sign-in &amp; security</h2>
                <p className="small muted" style={{ margin: 0 }}>
                  Your email sign-in link always works. A password is optional and gives you a faster way back in.
                </p>
              </div>
              <Badge tone={hasPassword ? "ok" : "info"}>
                {hasPassword ? "Password enabled" : "Email link only"}
              </Badge>
            </div>

            <div className="cp-method-grid">
              <div className="cp-method is-active">
                <span className="cp-method-icon"><MailIcon /></span>
                <div>
                  <strong>Email sign-in link</strong>
                  <span>Always available. We send a short-lived, one-time link to {profile.user.email}.</span>
                </div>
              </div>
              <div className={`cp-method${hasPassword ? " is-active" : ""}`}>
                <span className="cp-method-icon"><LockIcon /></span>
                <div>
                  <strong>Portal password</strong>
                  <span>
                    {hasPassword
                      ? "Active. Sign in directly with your email and password whenever you prefer."
                      : "Not set yet. Optional — create one below for direct sign-in."}
                  </span>
                </div>
              </div>
            </div>

            <div className="cp-password-panel">
              <div className="cp-password-head">
                <h3>{hasPassword ? "Change your password" : "Create a password"}</h3>
                <p className="small muted" style={{ margin: 0 }}>
                  {hasPassword
                    ? "Enter your current password, then choose a new one."
                    : "You signed in with a secure email link, so there is no current password to enter. Add a password for faster sign-ins next time."}
                </p>
              </div>
              {!hasPassword ? (
                <div className="cp-password-note">
                  <InfoIcon />
                  <span>This step is optional. You can keep signing in with email links without ever creating a password.</span>
                </div>
              ) : null}
              <CustomerPasswordForm hasPassword={hasPassword} />
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="card" aria-labelledby="profile-memberships">
            <h2 id="profile-memberships" style={{ fontSize: "1.08rem", marginBottom: 12 }}>Company access</h2>
            {profile.memberships.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>No active company memberships.</p>
            ) : (
              <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {profile.memberships.map((membership) => (
                  <li key={membership.companyId} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <strong className="small" style={{ display: "block" }}>{membership.companyName ?? membership.companyId}</strong>
                      <span className="hint">Scoped workspace access</span>
                    </div>
                    <Badge tone="brand">{formatMemberRole(membership.role)}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
              Access is isolated strictly to records belonging to your company. Internal desk notes, supplier margins and staff workload are never exposed here.
            </p>
            <Link href="/customer/messages" prefetch={true} className="cp-inline-link">
              Need a change? Message your coordinator →
            </Link>
          </section>

          <section className="card card-flat" aria-labelledby="profile-shortcuts">
            <h2 id="profile-shortcuts" style={{ fontSize: "1.05rem", marginBottom: 10 }}>Workspace shortcuts</h2>
            <div className="stack" style={{ gap: 8 }}>
              <Link href="/customer/briefs" prefetch={true} className="cp-shortcut">
                <span>Review my briefs</span>
                <span className="cp-shortcut-meta">{briefs.length} →</span>
              </Link>
              <Link href="/customer/messages" prefetch={true} className="cp-shortcut">
                <span>Open desk messages</span>
                <span className="cp-shortcut-meta">{messages.length} →</span>
              </Link>
              <Link href="/brief" className="cp-shortcut">
                <span>Start a sourcing brief</span>
                <span className="cp-shortcut-meta">→</span>
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
