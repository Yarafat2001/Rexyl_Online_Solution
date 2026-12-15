import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { STAGES, STAGE_LABELS, type Stage } from "@/domain/stages";
import { can } from "@/domain/permissions";
import { EmptyState, SlaBadge, StageBadge } from "@/components/ui";
import type { SlaState } from "@/lib/types";
import { slaState, hoursRemaining } from "@/lib/sla";
import { buyerTypeLabel, formatDate, relativeTime, requirementSummary } from "@/lib/format";
import { single } from "@/lib/notices";

export const metadata: Metadata = { title: "Briefs — Rexyl Desk", robots: { index: false } };

export default async function BriefsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const q = single(params, "q") ?? "";
  const stage = single(params, "stage") as Stage | undefined;
  const mine = params.mine === "1";
  const repo = await getRepo();

  const validStage = stage && (STAGES as readonly string[]).includes(stage) ? stage : undefined;
  const result = await repo.listBriefs({
    search: q || undefined,
    stage: validStage,
    ownerId: mine ? staff.id : undefined,
    limit: 200,
  });
  const mayExport = can(staff.role, "export.run");

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Records</p>
          <h1 style={{ marginBottom: 4 }}>Briefs</h1>
          <p className="muted num" style={{ margin: 0 }}>{result.total} brief{result.total === 1 ? "" : "s"} match your view.</p>
        </div>
        <div className="row">
          {mayExport ? (
            <a href="/api/desk/export" className="btn btn-sm">Export CSV</a>
          ) : null}
          <Link href="/desk/queue" className="btn btn-sm">Open queue</Link>
        </div>
      </div>

      <form method="get" className="card card-flat" style={{ marginBottom: 16, padding: 14 }}>
        <div className="row" style={{ alignItems: "end" }}>
          <div className="field" style={{ marginBottom: 0, flex: "1 1 220px" }}>
            <label className="label" htmlFor="q">Search</label>
            <input id="q" name="q" className="input" defaultValue={q} placeholder="Reference, company, contact or email" />
          </div>
          <div className="field" style={{ marginBottom: 0, minWidth: 170 }}>
            <label className="label" htmlFor="stage">Stage</label>
            <select id="stage" name="stage" className="select" defaultValue={validStage ?? ""}>
              <option value="">All stages</option>
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
            </select>
          </div>
          <label className="check" style={{ marginBottom: 0, whiteSpace: "nowrap" }}>
            <input type="checkbox" name="mine" value="1" defaultChecked={mine} />
            <span className="small">Only mine</span>
          </label>
          <button className="btn btn-primary btn-sm" type="submit">Apply</button>
          <Link href="/desk/briefs" className="btn btn-ghost btn-sm">Reset</Link>
        </div>
      </form>

      {result.items.length === 0 ? (
        <EmptyState title="No briefs found." body="Try a different search or clear the filters." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Company / contact</th>
                <th scope="col">Requirement</th>
                <th scope="col">Stage</th>
                <th scope="col">SLA</th>
                <th scope="col">Owner</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((brief) => {
                const state: SlaState = slaState(brief.slaDueAt, brief.submittedAt);
                return (
                  <tr key={brief.id}>
                    <td>
                      <Link href={`/desk/briefs/${brief.id}`} style={{ fontWeight: 600 }}>{brief.companyName ?? "Unknown company"}</Link>
                      <div className="small muted num">{brief.reference} · {brief.contactName ?? "No contact"}</div>
                    </td>
                    <td className="small">
                      {requirementSummary(brief.requirements)}
                      <div className="hint num">
                        Submitted {formatDate(brief.submittedAt)} · {brief.requirements.destinationCountry ?? "—"}
                        {brief.requirements.buyerType ? ` · ${buyerTypeLabel(brief.requirements.buyerType)}` : ""}
                      </div>
                    </td>
                    <td><StageBadge stage={brief.stage} /></td>
                    <td><SlaBadge state={state} hours={hoursRemaining(brief.slaDueAt)} /></td>
                    <td className="small">{brief.ownerName ?? <span style={{ color: "var(--danger)" }}>Unassigned</span>}</td>
                    <td className="small muted num">{relativeTime(brief.lastActivityAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
