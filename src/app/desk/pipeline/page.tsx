import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { COMMERCIAL_STAGES, PIPELINE_META } from "@/domain/commercial";
import { Badge, Stat } from "@/components/ui";
import { formatMoney, relativeTime } from "@/lib/format";

export const metadata: Metadata = { title: "Pipeline — Rexyl Desk", robots: { index: false } };

const ACTIVE_COLUMNS = ["NEW", "QUALIFYING", "QUALIFIED", "SAMPLING", "COSTING", "COMMITTED", "PRODUCTION"] as const;

export default async function PipelinePage() {
  const staff = await requireStaff();
  const repo = await getRepo();
  const [pipeline, briefs] = await Promise.all([
    repo.pipeline(),
    repo.listBriefs({ limit: 500 }),
  ]);
  const canViewValue = can(staff.role, "value.read");

  const open = briefs.items.filter((brief) => !["WON", "LOST", "DORMANT", "ARCHIVED"].includes(brief.commercialStage));
  const totalOpen = open.reduce((sum, brief) => sum + (brief.estimatedValue ?? 0), 0);
  const weighted = pipeline.reduce((sum, row) => sum + row.weightedValue, 0);

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Commercial view</p>
          <h1 style={{ marginBottom: 4 }}>Pipeline</h1>
          <p className="muted" style={{ margin: 0 }}>
            A projection of the brief stage — never a second status. Columns follow the canonical sourcing brief lifecycle.
          </p>
        </div>
        <Link href="/desk/briefs" className="btn btn-sm">Table view</Link>
      </div>

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Open briefs" value={open.length} />
        <Stat label="Open value" value={canViewValue ? formatMoney(totalOpen) : "Restricted"} />
        <Stat label="Weighted forecast" value={canViewValue ? formatMoney(weighted) : "Restricted"} hint="Probability applied per stage" />
        <Stat label="Won · all time" value={pipeline.find((row) => row.code === "WON")?.briefCount ?? 0} />
      </div>

      {!canViewValue ? (
        <div className="callout" style={{ marginBottom: 16 }}>
          <p className="small" style={{ margin: 0 }}>Your role can see activity, not commercial value. Ask the MD or a lead for a value export.</p>
        </div>
      ) : null}

      <div className="kanban">
        {ACTIVE_COLUMNS.map((code) => {
          const meta = PIPELINE_META[code];
          const columnBriefs = open.filter((brief) => brief.commercialStage === code);
          return (
            <div className="kanban-col" key={code}>
              <h3>{meta.label} <span className="muted num">· {columnBriefs.length}</span></h3>
              {columnBriefs.map((brief) => (
                <Link key={brief.id} href={`/desk/briefs/${brief.id}`} className="kanban-card" style={{ display: "block", color: "inherit", textDecoration: "none" }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>{brief.companyName ?? "Unknown"}</div>
                  <div className="small muted num">{brief.reference}</div>
                  <div className="small num" style={{ marginTop: 4 }}>
                    {canViewValue ? formatMoney(brief.estimatedValue, brief.currency) : "—"}
                  </div>
                  <div className="hint num" style={{ marginTop: 2 }}>{relativeTime(brief.lastActivityAt)}</div>
                </Link>
              ))}
              {columnBriefs.length === 0 ? <p className="hint" style={{ margin: 0 }}>Empty</p> : null}
            </div>
          );
        })}
      </div>

      <div className="grid grid-2" style={{ marginTop: 22 }}>
        <section className="card" aria-labelledby="stage-weight-title">
          <h2 id="stage-weight-title" style={{ fontSize: "1.05rem" }}>Stage probabilities</h2>
          <p className="small muted">Forecast weights are configuration for pipeline planning. Response-time and commercial value commitments require Managing Director sign-off.</p>
          <div className="table-wrap">
<table className="table">
            <thead><tr><th scope="col">Stage</th><th scope="col">Probability</th><th scope="col">Value</th><th scope="col">Weighted</th></tr></thead>
            <tbody>
              {pipeline.filter((row) => row.isPipelineActive || row.briefCount > 0).map((row) => (
                <tr key={row.code}>
                  <td className="small">{row.label}</td>
                  <td className="small num">{row.probability}%</td>
                  <td className="small num">{canViewValue ? formatMoney(row.totalValue) : "—"}</td>
                  <td className="small num">{canViewValue ? formatMoney(row.weightedValue) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        </section>

        <section className="card" aria-labelledby="won-lost-title">
          <h2 id="won-lost-title" style={{ fontSize: "1.05rem" }}>Closed and dormant</h2>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {(["WON", "LOST", "DORMANT", "ARCHIVED"] as const).map((code) => {
              const rows = briefs.items.filter((brief) => brief.commercialStage === code);
              return (
                <li key={code} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <div className="row">
                    <Badge tone={code === "WON" ? "ok" : code === "LOST" ? "danger" : "neutral"}>
                      {COMMERCIAL_STAGES.includes(code) ? PIPELINE_META[code].label : code}
                    </Badge>
                    <span className="small">{rows.length} brief{rows.length === 1 ? "" : "s"}</span>
                  </div>
                  <span className="small muted">{canViewValue ? formatMoney(rows.reduce((sum, b) => sum + (b.estimatedValue ?? 0), 0)) : "—"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
