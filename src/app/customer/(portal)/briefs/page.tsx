import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerBriefDtos } from "@/lib/customer-data";
import { Badge, EmptyState } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = { title: "My briefs — Rexyl Customer Portal", robots: { index: false } };

function BriefIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 12h7M9 16h5" />
    </svg>
  );
}

export default async function CustomerBriefsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireCustomer("/customer/briefs");
  const repo = await getRepo();
  const notice = noticeFrom(await searchParams);
  const briefs = await customerBriefDtos(repo, auth);

  return (
    <>
      <div className="desk-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Buyer workspace</p>
          <h1 style={{ marginBottom: 4 }}>My briefs</h1>
          <p className="muted" style={{ margin: 0 }}>
            Your company&apos;s sourcing briefs and their current status with the desk.
          </p>
        </div>
        <Link href="/brief" className="btn btn-primary btn-sm">Start a sourcing brief</Link>
      </div>
      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}
      {briefs.length === 0 ? (
        <div className="card cp-empty-card">
          <EmptyState
            icon={<BriefIcon />}
            title="No briefs yet"
            body="Start a sourcing brief and share category, quantity, destination and timeline. Your Rexyl coordinator will review it and reply in writing — every update shows up here."
            action={<Link href="/brief" className="btn btn-primary btn-sm">Start a sourcing brief</Link>}
          />
        </div>
      ) : (
        <div className="table-wrap card" style={{ padding: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Reference</th><th>Category</th><th>Quantity</th><th>Status</th><th>Coordinator</th><th>Last update</th>
              </tr>
            </thead>
            <tbody>
              {briefs.map((brief) => (
                <tr key={brief.id}>
                  <td className="small"><Link href={`/customer/briefs/${brief.id}`} className="num" style={{ fontWeight: 700 }}>{brief.reference}</Link></td>
                  <td className="small">{brief.categoryLabel}</td>
                  <td className="small">{brief.quantityLabel}</td>
                  <td className="small"><Badge tone={brief.status === "NEEDS_INFO" ? "warn" : brief.status === "COMPLETED" ? "ok" : "info"}>{brief.statusLabel}</Badge></td>
                  <td className="small">{brief.coordinatorName ?? "Unassigned"}</td>
                  <td className="small muted">{formatDate(brief.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
