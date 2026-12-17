"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { PriorityBadge, SlaBadge, StageBadge } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/format";
import type { Priority, SlaState } from "@/lib/types";
import type { Stage } from "@/domain/stages";

export type QueueTableRow = {
  id: string;
  companyName: string | null;
  reference: string;
  contactName: string | null;
  ownerName: string | null;
  stage: Stage;
  priority: Priority;
  slaState: SlaState;
  hoursRemaining: number | null;
  slaDueAt: string | null;
  lastActivityAt: string;
};

export function QueueTable({ rows }: { rows: QueueTableRow[] }) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const filtered = useMemo(() => {
    const needle = deferred.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      [row.companyName, row.reference, row.contactName, row.ownerName, row.stage]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    );
  }, [rows, deferred]);

  return (
    <>
      <div className="between" style={{ marginBottom: 10, gap: 12, flexWrap: "wrap" }}>
        <div className="field" style={{ marginBottom: 0, minWidth: 240, flex: "1 1 260px", maxWidth: 420 }}>
          <label className="label" htmlFor="queue-search">Quick search</label>
          <input
            id="queue-search"
            type="search"
            className="input"
            placeholder="Company, reference, contact or owner…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <span className="small muted" aria-live="polite">
          Showing {filtered.length} of {rows.length} brief{rows.length === 1 ? "" : "s"}
        </span>
      </div>
      {filtered.length === 0 ? (
        <div className="empty">
          <p style={{ fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>No briefs match “{query}”.</p>
          <p style={{ margin: 0 }}>Try a different search or clear the quick search.</p>
        </div>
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
    </>
  );
}
