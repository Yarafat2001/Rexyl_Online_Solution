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

  return (
    <>
      <div className="desk-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>{isSetup ? "Complete your buyer profile" : "Profile & account access"}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {isSetup
              ? "Your email is verified and portal access is active. Confirm your details and optionally set a password for future sign-ins."
              : "Manage your buyer identity, password for future sign-ins, and company access scope."}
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
          <Callout tone="ok" title="Email verified — portal activated">
            Your activation link is single-use. Confirm your contact details below and set a personal password so you can sign back in anytime at <code>/customer/login</code> after signing out.
          </Callout>
        </div>
      ) : null}

      {/* Account Overview KPI Strip */}
      <div className="cp-kpi-grid" aria-label="Account summary">
        <div className="cp-kpi-card">
          <span className="cp-kpi-label">Verification</span>
          <span className="cp-kpi-value">
            {profile.user.emailVerifiedAt ? "Verified & Active" : "Pending verification"}
          </span>
          <span className="cp-kpi-sub">
            {profile.user.emailVerifiedAt ? `Confirmed ${formatDate(profile.user.emailVerifiedAt)}` : "Click activation link"}
          </span>
        </div>

        <div className="cp-kpi-card">
          <span className="cp-kpi-label">Future sign-in</span>
          <span className="cp-kpi-value">
            {hasPassword ? "Password + Email Link" : "Email Link Only"}
          </span>
          <span className="cp-kpi-sub">
            {hasPassword ? "Direct sign-in ready after sign-out" : "Set a password below for 1-step login"}
          </span>
        </div>

        <div className="cp-kpi-card">
          <span className="cp-kpi-label">Active company</span>
          <span className="cp-kpi-value">{primaryMembership?.companyName ?? "Unassigned"}</span>
          <span className="cp-kpi-sub">
            {primaryMembership ? formatMemberRole(primaryMembership.role) : "No company membership"}
          </span>
        </div>

        <div className="cp-kpi-card">
          <span className="cp-kpi-label">Sourcing activity</span>
          <span className="cp-kpi-value num">
            {briefs.length} {briefs.length === 1 ? "brief" : "briefs"} · {messages.length} {messages.length === 1 ? "message" : "messages"}
          </span>
          <span className="cp-kpi-sub">
            <Link href="/customer/messages" prefetch={true}>Open correspondence →</Link>
          </span>
        </div>
      </div>

      <div className="desk-grid">
        <div className="stack">
          <section className="card" aria-labelledby="profile-identity">
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <h2 id="profile-identity" style={{ fontSize: "1.1rem", marginBottom: 2 }}>Identity &amp; contact details</h2>
                <p className="small muted" style={{ margin: 0 }}>Shared with your assigned Rexyl coordinator on active briefs.</p>
              </div>
              {profile.user.emailVerifiedAt ? (
                <Badge tone="ok" dot>Verified</Badge>
              ) : (
                <Badge tone="warn">Unverified</Badge>
              )}
            </div>

            <dl className="small" style={{ display: "grid", gridTemplateColumns: "130px minmax(0, 1fr)", gap: "8px 12px", margin: "0 0 16px" }}>
              <dt className="muted">Full name</dt><dd style={{ margin: 0, fontWeight: 600 }}>{profile.user.fullName}</dd>
              <dt className="muted">Business email</dt><dd style={{ margin: 0 }}>{profile.user.email}</dd>
              <dt className="muted">Phone</dt><dd style={{ margin: 0 }}>{profile.user.phone ?? "Not provided"}</dd>
            </dl>

            {process.env.NEXT_PUBLIC_EXPERIMENT === "1" ? (
              <div style={{ paddingTop: 16, borderTop: "1px solid var(--line)" }}>
                <CustomerProfileForm name={profile.user.fullName} phone={profile.user.phone} isSetup={isSetup} />
              </div>
            ) : null}
          </section>

          <section className="card" aria-labelledby="profile-security">
            <div className="between" style={{ marginBottom: 10 }}>
              <div>
                <h2 id="profile-security" style={{ fontSize: "1.1rem", marginBottom: 2 }}>Sign-in &amp; future portal access</h2>
                <p className="small muted" style={{ margin: 0 }}>
                  Choose how you sign back in after signing out or switching devices.
                </p>
              </div>
              <Badge tone={hasPassword ? "ok" : "info"}>
                {hasPassword ? "Password enabled" : "Magic link active"}
              </Badge>
            </div>

            <div className="callout" style={{ marginBottom: 16 }}>
              <strong style={{ display: "block", marginBottom: 4 }}>How future sign-ins work</strong>
              <p className="small" style={{ margin: 0 }}>
                Your initial activation email link is single-use for security. After signing out, return to{" "}
                <Link href="/customer/login"><code>/customer/login</code></Link> and either sign in directly with the password you set below,
                or request a fresh one-time sign-in link to <strong>{profile.user.email}</strong>.
              </p>
            </div>

            <CustomerPasswordForm hasPassword={hasPassword} />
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
          </section>

          <section className="card card-flat" aria-labelledby="profile-shortcuts">
            <h2 id="profile-shortcuts" style={{ fontSize: "1.05rem", marginBottom: 10 }}>Workspace shortcuts</h2>
            <div className="stack" style={{ gap: 8 }}>
              <Link
                href="/customer/briefs"
                prefetch={true}
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: "space-between", background: "var(--surface)", borderColor: "var(--line-strong)" }}
              >
                <span>Review my briefs</span>
                <span className="num">{briefs.length} →</span>
              </Link>
              <Link
                href="/customer/messages"
                prefetch={true}
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: "space-between", background: "var(--surface)", borderColor: "var(--line-strong)" }}
              >
                <span>Open desk messages</span>
                <span className="num">{messages.length} →</span>
              </Link>
              <Link
                href="/brief"
                className="btn btn-ghost btn-sm"
                style={{ justifyContent: "space-between", background: "var(--surface)", borderColor: "var(--line-strong)" }}
              >
                <span>Submit another sourcing brief</span>
                <span>→</span>
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
