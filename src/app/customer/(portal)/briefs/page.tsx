import { DismissibleNotice } from "@/components/dismissible-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import { customerBriefDtos } from "@/lib/customer-data";
import { Badge } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { noticeFrom } from "@/lib/notices";

export const metadata: Metadata = { title: "My briefs — Rexyl Customer Portal", robots: { index: false } };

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
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Customer portal</p>
          <h1 style={{ marginBottom: 4 }}>My briefs</h1>
          <p className="muted" style={{ margin: 0 }}>Your authorized sourcing briefs and their current status.</p>
        </div>
        <Link href="/brief" className="btn btn-sm">Start a new inquiry</Link>
      </div>
      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 18 }} />
      ) : null}
      {briefs.length === 0 ? (
        <div className="card"><p className="small muted" style={{ margin: 0 }}>No briefs are linked to your account yet.</p></div>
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
                  <td className="small"><Badge tone={brief.status === "NEEDS_INFO" ? "warn" : "info"}>{brief.statusLabel}</Badge></td>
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
