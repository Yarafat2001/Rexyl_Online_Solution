import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { customerProfileView } from "@/domain/customer";
import { Badge, Callout } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CustomerProfileForm } from "@/components/customer-profile-form";

export const metadata: Metadata = { title: "Profile — Rexyl Customer Portal", robots: { index: false } };

export default async function CustomerProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/profile");
  const params = await searchParams;
  const isSetup = params.setup === "1";
  const profile = customerProfileView(auth.customer, auth.memberships);

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>{isSetup ? "Complete your buyer profile" : "Your profile"}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {isSetup
              ? "Your email is verified and your portal access is active. Confirm your details below to open your sourcing workspace."
              : "Identity and company access for your customer account."}
          </p>
        </div>
        {isSetup ? (
          <Link href="/customer/dashboard" className="btn btn-sm">Skip to dashboard →</Link>
        ) : null}
      </div>

      {isSetup ? (
        <div style={{ marginBottom: 18 }}>
          <Callout tone="ok" title="Email verified — portal activated">
            Your Rexyl buyer account is now active. Review your contact name and phone number below, then continue to your sourcing dashboard.
          </Callout>
        </div>
      ) : null}

      <div className="grid grid-2">
        <section className="card" aria-labelledby="profile-identity">
          <h2 id="profile-identity" style={{ fontSize: "1.1rem" }}>Identity</h2>
          <dl className="small" style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: "7px 12px", margin: 0 }}>
            <dt className="muted">Full name</dt><dd style={{ margin: 0 }}>{profile.user.fullName}</dd>
            <dt className="muted">Email</dt><dd style={{ margin: 0 }}>{profile.user.email}</dd>
            <dt className="muted">Phone</dt><dd style={{ margin: 0 }}>{profile.user.phone ?? "—"}</dd>
            <dt className="muted">Email verified</dt>
            <dd style={{ margin: 0 }}>
              {profile.user.emailVerifiedAt ? (
                <Badge tone="ok">Verified {formatDate(profile.user.emailVerifiedAt)}</Badge>
              ) : (
                <Badge tone="warn">Not verified</Badge>
              )}
            </dd>
          </dl>
          {process.env.NEXT_PUBLIC_EXPERIMENT === "1" ? (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
              <CustomerProfileForm name={profile.user.fullName} phone={profile.user.phone} isSetup={isSetup} />
            </div>
          ) : null}
        </section>

        <section className="card" aria-labelledby="profile-memberships">
          <h2 id="profile-memberships" style={{ fontSize: "1.1rem" }}>Company access</h2>
          {profile.memberships.length === 0 ? (
            <p className="small muted" style={{ margin: 0 }}>No active company memberships.</p>
          ) : (
            <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {profile.memberships.map((membership) => (
                <li key={membership.companyId} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <span className="small">{membership.companyName ?? membership.companyId}</span>
                  <Badge tone="neutral">{membership.role}</Badge>
                </li>
              ))}
            </ul>
          )}
          <p className="hint" style={{ marginTop: 12, marginBottom: 0 }}>
            Access is limited to records belonging to your company. Internal notes, supplier information and staff workload are never shown here.
          </p>
        </section>
      </div>
    </>
  );
}
