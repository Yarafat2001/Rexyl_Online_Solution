import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { Badge, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { logActivityAction } from "@/app/desk/actions";
import { noticeFrom, single } from "@/lib/notices";

export const metadata: Metadata = { title: "Activities — Rexyl Desk", robots: { index: false } };

const ACTIVITY_TYPES = ["NOTE", "CALL", "EMAIL", "MEETING", "WHATSAPP", "LINKEDIN", "SAMPLE"] as const;

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const typeFilter = single(params, "type") ?? "ALL";
  const notice = noticeFrom(params);

  const repo = await getRepo();
  const [activities, briefs, companies] = await Promise.all([
    repo.listActivities({ limit: 150 }),
    repo.listBriefs({ limit: 150 }),
    repo.listCompanies(),
  ]);

  const briefMap = new Map(briefs.items.map((b) => [b.id, b]));
  const companyMap = new Map(companies.map((c) => [c.id, c]));

  const filtered = typeFilter === "ALL"
    ? activities
    : activities.filter((a) => a.type === typeFilter);

  const mayWrite = can(staff.role, "activity.write");

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>CRM Log</p>
          <h1 style={{ marginBottom: 4 }}>Activities</h1>
          <p className="muted" style={{ margin: 0 }}>
            Centralised calls, meetings, sample updates and notes across all briefs and buyer accounts.
          </p>
        </div>
        <Badge tone="info" >{filtered.length} logged</Badge>
      </div>

      {notice ? (
        <div className={notice.tone === "error" ? "callout callout-danger" : "callout callout-ok"} role="status" style={{ marginBottom: 16 }}>
          <p className="small" style={{ margin: 0 }}>{notice.message}</p>
        </div>
      ) : null}

      <div className="tabs" role="navigation" aria-label="Activity type filter">
        <Link href="/desk/activities" aria-current={typeFilter === "ALL" ? "page" : undefined}>All</Link>
        {ACTIVITY_TYPES.map((type) => (
          <Link
            key={type}
            href={`/desk/activities?type=${type}`}
            aria-current={typeFilter === type ? "page" : undefined}
          >
            {type}
          </Link>
        ))}
      </div>

      <div className="desk-grid">
        <div>
          {filtered.length === 0 ? (
            <EmptyState
              title="No activities logged yet."
              body="Log calls, sample updates, or buyer meetings here or directly on any brief or company record."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Type</th>
                    <th scope="col">Summary</th>
                    <th scope="col">Record</th>
                    <th scope="col">By</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((activity) => {
                    const brief = activity.briefId ? briefMap.get(activity.briefId) : undefined;
                    const company = activity.companyId ? companyMap.get(activity.companyId) : undefined;
                    return (
                      <tr key={activity.id}>
                        <td className="small muted num" style={{ whiteSpace: "nowrap" }}>
                          {formatDateTime(activity.occurredAt)}
                        </td>
                        <td>
                          <Badge tone={activity.type === "SAMPLE" ? "brand" : "neutral"}>{activity.type}</Badge>
                        </td>
                        <td>
                          {activity.subject ? <strong className="small" style={{ display: "block" }}>{activity.subject}</strong> : null}
                          {activity.body ? <p className="small muted" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{activity.body}</p> : null}
                          {!activity.subject && !activity.body ? <span className="small muted">—</span> : null}
                        </td>
                        <td className="small">
                          {brief ? (
                            <Link href={`/desk/briefs/${brief.id}`} className="num" style={{ fontWeight: 600 }}>
                              {brief.reference}
                            </Link>
                          ) : null}
                          {brief && company ? <span className="muted"> · </span> : null}
                          {company ? (
                            <Link href={`/desk/companies/${company.id}`}>{company.name}</Link>
                          ) : null}
                          {!brief && !company ? "—" : null}
                        </td>
                        <td className="small">{activity.ownerName ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {mayWrite ? (
          <aside>
            <section className="card card-accent">
              <h2 style={{ fontSize: "1.05rem" }}>Log activity</h2>
              <form action={logActivityAction}>
                <input type="hidden" name="returnTo" value="/desk/activities" />
                <div className="field">
                  <label className="label" htmlFor="act-brief">Brief (optional if company chosen)</label>
                  <select id="act-brief" name="briefId" className="select" defaultValue="">
                    <option value="">None</option>
                    {briefs.items.map((b) => (
                      <option key={b.id} value={b.id}>{b.reference} · {b.companyName ?? "Unknown"}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor="act-company">Company (optional if brief chosen)</label>
                  <select id="act-company" name="companyId" className="select" defaultValue="">
                    <option value="">None</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-2">
                  <div className="field">
                    <label className="label" htmlFor="act-type">Type</label>
                    <select id="act-type" name="type" className="select" defaultValue="CALL">
                      {ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="act-direction">Direction</label>
                    <select id="act-direction" name="direction" className="select" defaultValue="OUTBOUND">
                      <option value="INTERNAL">Internal</option>
                      <option value="OUTBOUND">Outbound</option>
                      <option value="INBOUND">Inbound</option>
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="act-subject">Subject</label>
                  <input id="act-subject" name="subject" className="input" maxLength={200} placeholder="e.g. Confirmed fabric swatch dispatch" />
                </div>
                <div className="field">
                  <label className="label" htmlFor="act-body">Note</label>
                  <textarea id="act-body" name="body" className="textarea" maxLength={20000} placeholder="Key decisions, quantities, or next steps." />
                </div>
                <button className="btn btn-primary btn-sm" type="submit">Log activity</button>
              </form>
            </section>
          </aside>
        ) : null}
      </div>
    </>
  );
}
