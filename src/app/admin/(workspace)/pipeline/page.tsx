import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { COMMERCIAL_STAGES, PIPELINE_META } from "@/domain/commercial";
import { Badge, InactiveModuleBanner, Stat } from "@/components/ui";
import { formatMoney, relativeTime } from "@/lib/format";

export const metadata: Metadata = { title: "Pipeline — Rexyl Admin", robots: { index: false, follow: false } };

const ACTIVE_COLUMNS = ["NEW", "QUALIFYING", "QUALIFIED", "SAMPLING", "COSTING", "COMMITTED", "PRODUCTION"] as const;

export default async function PipelinePage() {
  const staff = await requireStaff("/admin/pipeline");
  const repo = await getRepo();
  const [pipeline, briefs] = await Promise.all([
    repo.pipeline(),
    repo.listBriefs({ limit: 500 }),
  ]);
  const financeActive = config.flags.finance;
  const canViewValue = can(staff.role, "value.read") && financeActive;

  const open = briefs.items.filter((brief) => !["WON", "LOST", "DORMANT", "ARCHIVED"].includes(brief.commercialStage));
  const totalOpen = open.reduce((sum, brief) => sum + (brief.estimatedValue ?? 0), 0);
  const weighted = pipeline.reduce((sum, row) => sum + row.weightedValue, 0);

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Pipeline</h1>
          <p className="muted" style={{ margin: 0 }}>
            Operational sourcing stage board. Columns track the canonical sourcing brief lifecycle.
          </p>
        </div>
        <Link href="/admin/briefs" className="btn btn-sm">Table view</Link>
      </div>

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Open briefs" value={open.length} />
        <Stat
          label="Open value"
          value={!financeActive ? "Inactive" : canViewValue ? formatMoney(totalOpen) : "Restricted"}
          hint={!financeActive ? "Finance staged" : undefined}
        />
        <Stat
          label="Weighted forecast"
          value={!financeActive ? "Inactive" : canViewValue ? formatMoney(weighted) : "Restricted"}
          hint={!financeActive ? "Linked to finance" : "Probability applied per stage"}
        />
        <Stat label="Completed · all time" value={pipeline.find((row) => row.code === "WON")?.briefCount ?? 0} tone="ok" />
      </div>

      {!financeActive ? (
        <div style={{ marginBottom: 18 }}>
          <InactiveModuleBanner
            title="Commercial value & weighted revenue forecasting are inactive"
            summary="The operational stage board below remains active for brief progression. Monetary value projections and weighted financial forecasting are interconnected with Finance and staged for future activation."
            modules={["Open Pipeline Value", "Weighted Revenue Forecast", "Stage Probabilities"]}
          />
        </div>
      ) : !can(staff.role, "value.read") ? (
        <div className="callout" style={{ marginBottom: 16 }}>
          <p className="small" style={{ margin: 0 }}>Your role sees operational stages only. Commercial value is restricted to Super Admin (MD/CEO).</p>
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
                <Link key={brief.id} href={`/admin/briefs/${brief.id}`} className="kanban-card" style={{ display: "block", color: "inherit", textDecoration: "none" }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>{brief.companyName ?? "Unknown"}</div>
                  <div className="small muted num">{brief.reference}</div>
                  {canViewValue ? (
                    <div className="small num" style={{ marginTop: 4 }}>
                      {formatMoney(brief.estimatedValue, brief.currency)}
                    </div>
                  ) : null}
                  <div className="hint num" style={{ marginTop: 4 }}>{brief.ownerName ?? "Unassigned"} · {relativeTime(brief.lastActivityAt)}</div>
                </Link>
              ))}
              {columnBriefs.length === 0 ? <p className="hint" style={{ margin: 0 }}>Empty</p> : null}
            </div>
          );
        })}
      </div>

      <div className="grid grid-2" style={{ marginTop: 22 }}>
        {financeActive ? (
          <section className="card" aria-labelledby="stage-weight-title">
            <h2 id="stage-weight-title" style={{ fontSize: "1.05rem" }}>Stage probabilities</h2>
            <p className="small muted">Forecast weights are configuration for pipeline planning. Commercial commitments require Managing Director sign-off.</p>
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
        ) : (
          <section className="card card-flat" aria-labelledby="stage-weight-inactive">
            <div className="between" style={{ marginBottom: 8 }}>
              <h2 id="stage-weight-inactive" style={{ fontSize: "1.05rem", marginBottom: 0 }}>Financial forecasting</h2>
              <Badge tone="neutral" dot>Inactive</Badge>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Stage probability weights and monetary value forecasts are deactivated until Finance is enabled (<code>FINANCE_ENABLED=true</code>). Operational stage counts remain live above.
            </p>
          </section>
        )}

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
                    <span className="small num">{rows.length} brief{rows.length === 1 ? "" : "s"}</span>
                  </div>
                  <span className="small muted num">{canViewValue ? formatMoney(rows.reduce((sum, b) => sum + (b.estimatedValue ?? 0), 0)) : "—"}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </>
  );
}
