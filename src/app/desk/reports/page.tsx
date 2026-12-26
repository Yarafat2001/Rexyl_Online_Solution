import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { STAGES, STAGE_LABELS } from "@/domain/stages";
import { Badge, Stat } from "@/components/ui";
import { formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Reports — Rexyl Desk", robots: { index: false } };

function percent(part: number, whole: number): string {
  if (whole === 0) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

export default async function ReportsPage() {
  const staff = await requireStaff();
  const repo = await getRepo();
  const [briefs, queue, pipeline, analytics] = await Promise.all([
    repo.listBriefs({ limit: 500 }),
    repo.deskQueue(500),
    repo.pipeline(),
    repo.getAnalyticsSummary(),
  ]);
  const mayValue = can(staff.role, "value.read");
  const mayExport = can(staff.role, "export.run");
  const all = briefs.items;

  const submitted = all.filter((brief) => brief.submittedAt);
  const qualifiedStages = ["QUALIFIED", "SAMPLING", "COSTING", "COMMITTED", "IN_PRODUCTION", "COMPLETED"];
  const qualified = all.filter((brief) => qualifiedStages.includes(brief.stage));
  const completed = all.filter((brief) => brief.stage === "COMPLETED");
  const declined = all.filter((brief) => brief.stage === "DECLINED");

  const responded = submitted.filter((brief) => brief.firstResponseAt);
  const responseHours = responded.map((brief) =>
    (new Date(brief.firstResponseAt as string).getTime() - new Date(brief.submittedAt as string).getTime()) / 3_600_000,
  );
  const median = responseHours.length === 0 ? null : [...responseHours].sort((a, b) => a - b)[Math.floor(responseHours.length / 2)];

  const sources = new Map<string, { total: number; qualified: number }>();
  for (const brief of all) {
    const key = brief.source ?? "direct";
    const row = sources.get(key) ?? { total: 0, qualified: 0 };
    row.total += 1;
    if (qualifiedStages.includes(brief.stage)) row.qualified += 1;
    sources.set(key, row);
  }

  const declines = new Map<string, number>();
  for (const brief of declined) {
    const key = brief.declineReason ?? "UNRECORDED";
    declines.set(key, (declines.get(key) ?? 0) + 1);
  }

  const owners = new Map<string, { name: string; open: number; value: number }>();
  for (const brief of queue) {
    const key = brief.ownerId ?? "unassigned";
    const row = owners.get(key) ?? { name: brief.ownerName ?? "Unassigned", open: 0, value: 0 };
    row.open += 1;
    row.value += brief.estimatedValue ?? 0;
    owners.set(key, row);
  }

  const buckets = [
    { label: "Below submission threshold", count: all.filter((brief) => brief.completenessScore < 50).length, tone: "danger" as const },
    { label: "Submittable, not qualifiable", count: all.filter((brief) => brief.completenessScore >= 50 && brief.completenessScore < 80).length, tone: "warn" as const },
    { label: "Qualifiable", count: all.filter((brief) => brief.completenessScore >= 80).length, tone: "ok" as const },
  ];

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Evidence</p>
          <h1 style={{ marginBottom: 4 }}>Reports</h1>
          <p className="muted" style={{ margin: 0 }}>Computed from the same brief records the desk works from. No separate reporting store.</p>
        </div>
        <div className="row">
          {mayExport ? <a href="/api/desk/export" className="btn btn-sm">Export CSV</a> : null}
          <Badge tone="info">{all.length} records</Badge>
        </div>
      </div>

      <div className="stat-grid" style={{ marginBottom: 22 }}>
        <Stat label="Submitted" value={submitted.length} />
        <Stat label="Qualified+" value={qualified.length} hint={`${percent(qualified.length, submitted.length)} of submitted`} />
        <Stat label="Completed" value={completed.length} hint={`${percent(completed.length, submitted.length)} of submitted`} />
        <Stat label="Declined" value={declined.length} hint={`${percent(declined.length, submitted.length)} of submitted`} />
        <Stat label="Median first response" value={median == null ? "—" : `${median.toFixed(1)} h`} hint="Elapsed hours, not business hours" />
        <Stat label="SLA at risk" value={queue.filter((brief) => brief.slaState === "AT_RISK").length} tone="warn" />
        <Stat label="SLA breached" value={queue.filter((brief) => brief.slaState === "BREACHED").length} tone="danger" />
        <Stat label="Weighted pipeline" value={mayValue ? formatMoney(pipeline.reduce((sum, row) => sum + row.weightedValue, 0)) : "Restricted"} />
      </div>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="funnel-title">
          <h2 id="funnel-title" style={{ fontSize: "1.1rem" }}>Stage funnel</h2>
          <div className="table-wrap">
<table className="table">
            <thead><tr><th scope="col">Stage</th><th scope="col">Now</th><th scope="col">Share of submitted</th></tr></thead>
            <tbody>
              {STAGES.filter((stage) => stage !== "DRAFT").map((stage) => {
                const count = all.filter((brief) => brief.stage === stage).length;
                return (
                  <tr key={stage}>
                    <td className="small">{STAGE_LABELS[stage]}</td>
                    <td className="small">{count}</td>
                    <td className="small muted">{percent(count, submitted.length)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
</div>
        </section>

        <section className="card" aria-labelledby="sources-title">
          <h2 id="sources-title" style={{ fontSize: "1.1rem" }}>Sources</h2>
          <div className="table-wrap">
<table className="table">
            <thead><tr><th scope="col">Source</th><th scope="col">Briefs</th><th scope="col">Qualified</th><th scope="col">Rate</th></tr></thead>
            <tbody>
              {[...sources.entries()].sort((a, b) => b[1].total - a[1].total).map(([source, row]) => (
                <tr key={source}>
                  <td className="small">{source}</td>
                  <td className="small">{row.total}</td>
                  <td className="small">{row.qualified}</td>
                  <td className="small muted">{percent(row.qualified, row.total)}</td>
                </tr>
              ))}
              {sources.size === 0 ? <tr><td colSpan={4} className="small muted">No briefs yet.</td></tr> : null}
            </tbody>
          </table>
</div>
        </section>

        <section className="card" aria-labelledby="quality-title">
          <h2 id="quality-title" style={{ fontSize: "1.1rem" }}>Intake quality</h2>
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {buckets.map((bucket) => (
              <li key={bucket.label} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                <span className="small">{bucket.label}</span>
                <Badge tone={bucket.tone}>{bucket.count}</Badge>
              </li>
            ))}
          </ul>
          <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>Submission needs 50%. Qualification needs 80% and a recorded PROCEED decision.</p>
        </section>

        <section className="card" aria-labelledby="declines-title">
          <h2 id="declines-title" style={{ fontSize: "1.1rem" }}>Decline reasons</h2>
          {declines.size === 0 ? <p className="small muted">No declines recorded.</p> : (
            <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {[...declines.entries()].sort((a, b) => b[1] - a[1]).map(([reason, count]) => (
                <li key={reason} className="between" style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <span className="small">{reason.replaceAll("_", " ").toLowerCase()}</span>
                  <Badge>{count}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="workload-title">
          <h2 id="workload-title" style={{ fontSize: "1.1rem" }}>Owner workload</h2>
          <div className="table-wrap">
<table className="table">
            <thead><tr><th scope="col">Owner</th><th scope="col">Open briefs</th><th scope="col">Open value</th></tr></thead>
            <tbody>
              {[...owners.values()].sort((a, b) => b.open - a.open).map((row) => (
                <tr key={row.name}>
                  <td className="small">{row.name}</td>
                  <td className="small">{row.open}</td>
                  <td className="small">{mayValue ? formatMoney(row.value) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
</div>
        </section>

        <section className="card" aria-labelledby="sla-title">
          <h2 id="sla-title" style={{ fontSize: "1.1rem" }}>Response health</h2>
          <div className="stack" style={{ gap: 10 }}>
            {(["BREACHED", "AT_RISK", "ON_TRACK", "NONE"] as const).map((state) => {
              const count = queue.filter((brief) => brief.slaState === state).length;
              return (
                <div className="between" key={state} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                  <span className="small">{state.replaceAll("_", " ").toLowerCase()}</span>
                  <Badge tone={state === "BREACHED" ? "danger" : state === "AT_RISK" ? "warn" : state === "ON_TRACK" ? "ok" : "neutral"}>{count}</Badge>
                </div>
              );
            })}
          </div>
          <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
            Response commitments remain subject to Managing Director approval. This report measures the configured 8/16 business-hour windows.
          </p>
        </section>

        <section className="card card-accent" aria-labelledby="analytics-title" style={{ gridColumn: "1 / -1" }}>
          <div className="between" style={{ marginBottom: 12 }}>
            <h2 id="analytics-title" style={{ fontSize: "1.1rem", marginBottom: 0 }}>Site &amp; assistant engagement</h2>
            <span className="small muted num">
              Assistant sessions: {analytics.assistantSessions} · Questions: {analytics.assistantQuestions} · Fallback rate: {Math.round(analytics.assistantFallbackRate * 100)}%
            </span>
          </div>
          <div className="stat-grid">
            <Stat label="Page views" value={analytics.pageViews} />
            <Stat label="Category views" value={analytics.categoryViews} />
            <Stat label="Briefs started" value={analytics.formStarts} />
            <Stat label="Briefs submitted" value={analytics.formSubmits} hint={`Assistant opens: ${analytics.assistantOpens}`} />
          </div>
        </section>
      </div>
    </>
  );
}
