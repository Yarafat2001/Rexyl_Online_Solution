import { DismissibleNotice } from "@/components/dismissible-notice";
import dynamic from "next/dynamic";
import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { Badge, EmptyState } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { formatDateTime } from "@/lib/format";
import { logActivityAction } from "@/app/admin/actions";
import { noticeFrom, single } from "@/lib/notices";

const ActivitiesChart = dynamic(
  () => import("@/components/activities-chart").then((mod) => mod.ActivitiesChart),
  {
    loading: () => (
      <section className="card" style={{ marginBottom: 16 }}>
        <div className="skel skel-sub" style={{ width: "30%", marginBottom: 12 }} />
        <div className="skel" style={{ height: 220, borderRadius: "var(--radius-sm)" }} />
      </section>
    ),
  },
);

export const metadata: Metadata = { title: "Activities — Rexyl Admin", robots: { index: false, follow: false } };

const ACTIVITY_TYPES = ["NOTE", "CALL", "EMAIL", "MEETING", "WHATSAPP", "LINKEDIN", "SAMPLE"] as const;
const DATE_PARAM_RE = /^\d{4}-\d{2}-\d{2}$/;

function dhakaDateKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}

function buildActivitiesHref(params: {
  type?: string;
  q?: string;
  from?: string;
  to?: string;
  owner?: string;
}): string {
  const search = new URLSearchParams();
  if (params.type && params.type !== "ALL") search.set("type", params.type);
  if (params.q) search.set("q", params.q);
  if (params.from) search.set("from", params.from);
  if (params.to) search.set("to", params.to);
  if (params.owner) search.set("owner", params.owner);
  const qs = search.toString();
  return qs ? `/admin/activities?${qs}` : "/admin/activities";
}

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff("/admin/activities");
  const params = await searchParams;
  const typeFilter = single(params, "type") ?? "ALL";
  const q = (single(params, "q") ?? "").trim();
  const rawFrom = (single(params, "from") ?? "").trim();
  const rawTo = (single(params, "to") ?? "").trim();
  const from = DATE_PARAM_RE.test(rawFrom) ? rawFrom : "";
  const to = DATE_PARAM_RE.test(rawTo) ? rawTo : "";
  const owner = (single(params, "owner") ?? "").trim();
  const notice = noticeFrom(params);

  const repo = await getRepo();
  const [activities, briefs, companies, people] = await Promise.all([
    repo.listActivities({ limit: 250 }),
    repo.listBriefs({ limit: 150 }),
    repo.listCompanies(),
    repo.listStaff(),
  ]);

  const briefMap = new Map(briefs.items.map((b) => [b.id, b]));
  const companyMap = new Map(companies.map((c) => [c.id, c]));

  const qLower = q.toLowerCase();
  const filtered = activities.filter((activity) => {
    if (typeFilter !== "ALL" && activity.type !== typeFilter) return false;
    if (owner === "unassigned" && activity.ownerId !== null) return false;
    if (owner && owner !== "unassigned" && activity.ownerId !== owner) return false;
    if (from || to) {
      const day = dhakaDateKey(activity.occurredAt);
      if (from && day < from) return false;
      if (to && day > to) return false;
    }
    if (qLower) {
      const brief = activity.briefId ? briefMap.get(activity.briefId) : undefined;
      const company = activity.companyId ? companyMap.get(activity.companyId) : undefined;
      const haystack = [
        activity.subject,
        activity.body,
        activity.type,
        activity.ownerName,
        brief?.reference,
        company?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });

  const hasFilters = typeFilter !== "ALL" || Boolean(q) || Boolean(from) || Boolean(to) || Boolean(owner);
  const mayWrite = can(staff.role, "activity.write");

  return (
    <>
      <div className="desk-head">
        <div>
          <h1 style={{ marginBottom: 4 }}>Activities</h1>
          <p className="muted" style={{ margin: 0 }}>
            Centralised calls, meetings, sample updates and notes across all briefs and buyer accounts.
          </p>
        </div>
        <Badge tone="info">{filtered.length} logged</Badge>
      </div>

      {notice ? (
        <DismissibleNotice message={notice.message} tone={notice.tone === "error" ? "error" : "ok"} style={{ marginBottom: 16 }} />
      ) : null}

      <div className="tabs" role="navigation" aria-label="Activity type filter">
        <Link
          href={buildActivitiesHref({ q, from, to, owner })}
          aria-current={typeFilter === "ALL" ? "page" : undefined}
        >
          All
        </Link>
        {ACTIVITY_TYPES.map((type) => (
          <Link
            key={type}
            href={buildActivitiesHref({ type, q, from, to, owner })}
            aria-current={typeFilter === type ? "page" : undefined}
          >
            {type}
          </Link>
        ))}
      </div>

      <form method="get" className="card card-flat activities-filter-card" style={{ marginBottom: 16 }}>
        {typeFilter !== "ALL" ? <input type="hidden" name="type" value={typeFilter} /> : null}
        <div className="row activities-filter-row" style={{ alignItems: "end" }}>
          <div className="field activities-filter-search" style={{ marginBottom: 0, flex: "1 1 220px" }}>
            <label className="label" htmlFor="q">Search</label>
            <input
              id="q"
              name="q"
              type="search"
              className="input"
              defaultValue={q}
              placeholder="Subject, note, brief, company or owner"
            />
          </div>
          <div className="field activities-filter-date" style={{ marginBottom: 0, minWidth: 145 }}>
            <label className="label" htmlFor="from">From date</label>
            <input id="from" name="from" type="date" className="input" defaultValue={from} />
          </div>
          <div className="field activities-filter-date" style={{ marginBottom: 0, minWidth: 145 }}>
            <label className="label" htmlFor="to">To date</label>
            <input id="to" name="to" type="date" className="input" defaultValue={to} />
          </div>
          <div className="field activities-filter-owner" style={{ marginBottom: 0, minWidth: 170 }}>
            <label className="label" htmlFor="owner">Owner</label>
            <select id="owner" name="owner" className="select" defaultValue={owner}>
              <option value="">Anyone</option>
              <option value="unassigned">Unassigned / system</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>{person.fullName}</option>
              ))}
            </select>
          </div>
          <div className="activities-filter-actions">
            <button className="btn btn-primary btn-sm" type="submit">Apply</button>
            <Link href="/admin/activities" className="btn btn-ghost btn-sm">Reset</Link>
          </div>
        </div>
      </form>

      <div className="desk-grid activities-desk-grid">
        <div>
          <ActivitiesChart
            activities={filtered.map((activity) => ({
              type: activity.type,
              occurredAt: activity.occurredAt,
            }))}
          />
          {filtered.length === 0 ? (
            <EmptyState
              title={hasFilters ? "No matching activities." : "No activities logged yet."}
              body={
                hasFilters
                  ? "Try adjusting your search, date range, owner, or activity type filter."
                  : "Log calls, sample updates, or buyer meetings here or directly on any brief or company record."
              }
              action={hasFilters ? <Link href="/admin/activities" className="btn btn-sm">Clear filters</Link> : undefined}
            />
          ) : (
            <div className="table-wrap activities-table-wrap">
              <table className="table activities-table">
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
                        <td className="muted num activities-when">
                          {formatDateTime(activity.occurredAt)}
                        </td>
                        <td className="activities-type-cell">
                          <Badge tone={activity.type === "SAMPLE" ? "brand" : "neutral"}>{activity.type}</Badge>
                        </td>
                        <td className="activities-summary-cell">
                          {activity.subject ? <strong className="activities-summary-title">{activity.subject}</strong> : null}
                          {activity.body ? <p className="muted activities-summary-body">{activity.body}</p> : null}
                          {!activity.subject && !activity.body ? <span className="muted">—</span> : null}
                        </td>
                        <td className="activities-record-cell">
                          {brief ? (
                            <Link href={`/admin/briefs/${brief.id}`} className="num" style={{ fontWeight: 600 }}>
                              {brief.reference}
                            </Link>
                          ) : null}
                          {brief && company ? <span className="muted"> · </span> : null}
                          {company ? (
                            <Link href={`/admin/companies/${company.id}`}>{company.name}</Link>
                          ) : null}
                          {!brief && !company ? "—" : null}
                        </td>
                        <td className="activities-owner-cell">{activity.ownerName ?? "—"}</td>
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
            <section className="card">
              <h2 style={{ fontSize: "1.05rem" }}>Log activity</h2>
              <form action={logActivityAction}>
                <input type="hidden" name="returnTo" value="/admin/activities" />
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
                <PendingButton pendingText="Logging…">Log activity</PendingButton>
              </form>
            </section>
          </aside>
        ) : null}
      </div>
    </>
  );
}
