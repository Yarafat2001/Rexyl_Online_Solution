import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo-index";
import { can } from "@/domain/permissions";
import { STAGES, STAGE_LABELS } from "@/domain/stages";
import { EmptyState, PriorityBadge, SlaBadge, StageBadge } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/format";
import { single } from "@/lib/notices";

export const metadata: Metadata = { title: "Queue — Rexyl Desk", robots: { index: false } };

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;
  const mine = single(params, "mine") === "1";
  const owner = single(params, "owner");
  const stage = single(params, "stage");
  const repo = await getRepo();
  const [queue, people] = await Promise.all([repo.deskQueue(200), repo.listStaff()]);

  const filtered = queue.filter((brief) => {
    if (mine && brief.ownerId !== staff.id) return false;
    if (owner && brief.ownerId !== owner) return false;
    if (stage && brief.stage !== stage) return false;
    return true;
  });

  return (
    <>
      <div className="desk-head">
        <div>
          <p className="eyebrow" style={{ marginBottom: 4 }}>Working queue</p>
          <h1 style={{ marginBottom: 4 }}>Queue</h1>
          <p className="muted" style={{ margin: 0 }}>
            {filtered.length} open brief{filtered.length === 1 ? "" : "s"} · ordered by response risk, then activity.
          </p>
        </div>
        <div className="row">
          <Link href="/desk/queue?mine=1" className={mine ? "btn btn-primary btn-sm" : "btn btn-sm"}>Only mine</Link>
          <Link href="/desk/queue" className="btn btn-sm">Everyone</Link>
        </div>
      </div>

      <form method="get" className="card card-flat" style={{ marginBottom: 16, padding: 14 }}>
        <div className="row" style={{ alignItems: "end" }}>
          <div className="field" style={{ marginBottom: 0, minWidth: 180 }}>
            <label className="label" htmlFor="stage">Stage</label>
            <select id="stage" name="stage" className="select" defaultValue={stage ?? ""}>
              <option value="">All open stages</option>
              {STAGES.filter((s) => !["DRAFT", "ARCHIVED"].includes(s)).map((s) => (
                <option key={s} value={s}>{STAGE_LABELS[s]}</option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, minWidth: 200 }}>
            <label className="label" htmlFor="owner">Owner</label>
            <select id="owner" name="owner" className="select" defaultValue={owner ?? ""}>
              <option value="">Anyone</option>
              {people.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}
            </select>
          </div>
          {mine ? <input type="hidden" name="mine" value="1" /> : null}
          <button className="btn btn-primary btn-sm" type="submit">Filter</button>
          <Link href="/desk/queue" className="btn btn-ghost btn-sm">Reset</Link>
        </div>
      </form>

      {filtered.length === 0 ? (
        <EmptyState title="No briefs match." body="Clear the filters or wait for the next submission." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Brief</th>
                <th scope="col">Stage</th>
                <th scope="col">Response window</th>
                <th scope="col">Owner</th>
                <th scope="col">Priority</th>
                <th scope="col">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((brief) => (
                <tr key={brief.id}>
                  <td>
                    <Link href={`/desk/briefs/${brief.id}`} style={{ fontWeight: 600 }}>{brief.companyName ?? "Unknown company"}</Link>
                    <div className="small muted">{brief.reference} · {brief.contactName ?? "No contact"}</div>
                  </td>
                  <td><StageBadge stage={brief.stage} /></td>
                  <td>
                    <SlaBadge state={brief.slaState} hours={brief.hoursRemaining} />
                    {brief.slaDueAt ? <div className="small muted">{formatDateTime(brief.slaDueAt)}</div> : null}
                  </td>
                  <td className="small">{brief.ownerName ?? <span style={{ color: "var(--danger)" }}>Unassigned</span>}</td>
                  <td><PriorityBadge priority={brief.priority} /></td>
                  <td className="small muted">{relativeTime(brief.lastActivityAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {can(staff.role, "brief.assign") && queue.some((b) => !b.ownerId) ? (
        <div className="callout" style={{ marginTop: 18 }}>
          <strong style={{ display: "block", marginBottom: 4 }}>Unassigned briefs</strong>
          <p className="small" style={{ margin: 0 }}>
            Every brief needs a named owner before review. Open a brief and assign it from the actions panel.
          </p>
        </div>
      ) : null}
    </>
  );
}
