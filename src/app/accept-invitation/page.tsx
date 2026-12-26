import type { Metadata } from "next";
import Link from "next/link";
import { RexylLogo } from "@/components/brand-logo";
import { noticeFrom } from "@/lib/notices";
import { sha256 } from "@/lib/crypto";
import { getRepo } from "@/lib/repo-index";
import { acceptInvitationAction } from "@/app/accept-invitation/actions";

export const metadata: Metadata = {
  title: "Accept staff invitation — Rexyl Sourcing Desk",
  robots: { index: false, follow: false },
};

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const notice = noticeFrom(params);
  const repo = await getRepo();
  const invitation = token ? await repo.getInvitationByTokenHash(sha256(token)) : null;

  const invalidReason = !token
    ? "This invitation link is missing a token."
    : !invitation
      ? "This invitation link is invalid."
      : invitation.revokedAt
        ? "This invitation has been revoked."
        : invitation.acceptedAt
          ? "This invitation has already been accepted. You can sign in instead."
          : new Date(invitation.expiresAt).getTime() <= Date.now()
            ? "This invitation has expired. Ask an administrator for a new invitation."
            : null;

  return (
    <main className="login-page" id="main">
      <div className="login-wrap" style={{ maxWidth: 560 }}>
        <div className="login-header">
          <Link href="/" className="brand">
            <RexylLogo variant="dark" height={36} />
          </Link>
          <Link href="/admin/login" className="btn btn-sm">Admin sign in →</Link>
        </div>
        <div className="card login-panel">
          <p className="eyebrow" style={{ marginBottom: 8 }}>Internal Desk Access</p>
          <h1 style={{ fontSize: "1.6rem", marginBottom: 6 }}>Accept your staff invitation</h1>
          {notice ? (
            <div
              className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"}
              role="status"
              style={{ marginBottom: 16 }}
            >
              {notice.message}
            </div>
          ) : null}

          {invalidReason ? (
            <>
              <p className="small muted" style={{ marginBottom: 16 }}>{invalidReason}</p>
              <Link href="/admin/login" className="btn btn-primary">Go to admin sign in</Link>
            </>
          ) : invitation ? (
            <>
              <p className="small muted" style={{ marginBottom: 16 }}>
                Invitation for <strong>{invitation.fullName}</strong> ({invitation.email}) with the{" "}
                <strong>{invitation.role}</strong> role. Choose a password of at least 10 characters. The
                invitation expires {new Date(invitation.expiresAt).toISOString().slice(0, 16).replace("T", " ")} UTC.
              </p>
              <form action={acceptInvitationAction} className="stack" style={{ gap: 12 }}>
                <input type="hidden" name="token" value={token} />
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="invite-password">New password</label>
                  <input
                    id="invite-password"
                    name="password"
                    type="password"
                    className="input"
                    minLength={10}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="invite-confirm">Confirm password</label>
                  <input
                    id="invite-confirm"
                    name="confirmPassword"
                    type="password"
                    className="input"
                    minLength={10}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary">Activate staff account</button>
              </form>
            </>
          ) : null}
        </div>
        <p className="small muted login-footnote">
          Staff accounts are invitation-only. Public registration is not available.
        </p>
      </div>
    </main>
  );
}
