"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import { PriorityBadge, SlaBadge, StageBadge } from "@/components/ui";
import { formatDateTime, relativeTime } from "@/lib/format";
import type { Priority, SlaState } from "@/lib/types";
import type { Stage } from "@/domain/stages";

export type QueueTableRow = {
  id: string;
  companyId: string | null;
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

type QuickFilter = "ALL" | "BREACHED" | "AT_RISK" | "UNASSIGNED";

export function QueueTable({ rows }: { rows: QueueTableRow[] }) {
  const [query, setQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("ALL");
  const deferred = useDeferredValue(query);

  const counts = useMemo(() => {
    let breached = 0;
    let atRisk = 0;
    let unassigned = 0;
    for (const row of rows) {
      if (row.slaState === "BREACHED") breached += 1;
      if (row.slaState === "AT_RISK") atRisk += 1;
      if (!row.ownerName) unassigned += 1;
    }
    return { breached, atRisk, unassigned };
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = deferred.trim().toLowerCase();
    return rows.filter((row) => {
      if (quickFilter === "BREACHED" && row.slaState !== "BREACHED") return false;
      if (quickFilter === "AT_RISK" && row.slaState !== "AT_RISK") return false;
      if (quickFilter === "UNASSIGNED" && row.ownerName) return false;
      if (!needle) return true;
      return [row.companyName, row.reference, row.contactName, row.ownerName, row.stage]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle));
    });
  }, [rows, deferred, quickFilter]);

  const pills: Array<{ id: QuickFilter; label: string; count: number; tone?: string }> = [
    { id: "ALL", label: "All open", count: rows.length },
    { id: "BREACHED", label: "SLA breached", count: counts.breached, tone: "danger" },
    { id: "AT_RISK", label: "At risk", count: counts.atRisk, tone: "warn" },
    { id: "UNASSIGNED", label: "Unassigned", count: counts.unassigned, tone: "brand" },
  ];

  return (
    <>
      <div className="queue-toolbar">
        <div className="queue-pills" role="group" aria-label="Quick triage filters">
          {pills.map((pill) => (
            <button
              key={pill.id}
              type="button"
              className={`queue-pill${quickFilter === pill.id ? " is-active" : ""}${pill.tone ? ` tone-${pill.tone}` : ""}`}
              aria-pressed={quickFilter === pill.id}
              onClick={() => setQuickFilter(pill.id)}
            >
              <span>{pill.label}</span>
              <span className="num queue-pill-count">{pill.count}</span>
            </button>
          ))}
        </div>
        <div className="queue-search-row">
          <div className="field" style={{ marginBottom: 0, minWidth: 220, flex: "1 1 260px", maxWidth: 380 }}>
            <label className="sr-only" htmlFor="queue-search">Quick search</label>
            <input
              id="queue-search"
              type="search"
              className="input"
              placeholder="Filter company, ref, contact or owner…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <span className="small muted num" aria-live="polite" style={{ whiteSpace: "nowrap" }}>
            {filtered.length} / {rows.length} brief{rows.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty">
          <p style={{ fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
            {query ? `No briefs match “${query}”.` : "No briefs match this filter."}
          </p>
          <p style={{ margin: "0 0 10px" }}>Try clearing the search or switching quick filter.</p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setQuery("");
              setQuickFilter("ALL");
            }}
          >
            Reset quick filters
          </button>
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
                    <Link href={`/admin/briefs/${brief.id}`} prefetch={true} style={{ fontWeight: 600 }}>
                      {brief.companyName ?? "Unknown company"}
                    </Link>
                    {brief.companyId ? (
                      <Link href={`/admin/companies/${brief.companyId}`} prefetch={true} className="adm-company-inline-link">
                        Company →
                      </Link>
                    ) : null}
                    <div className="small muted num">
                      {brief.reference} · {brief.contactName ?? "No contact"}
                    </div>
                  </td>
                  <td><StageBadge stage={brief.stage} /></td>
                  <td>
                    <SlaBadge state={brief.slaState} hours={brief.hoursRemaining} />
                    {brief.slaDueAt ? <div className="small muted num">{formatDateTime(brief.slaDueAt)}</div> : null}
                  </td>
                  <td className="small">
                    {brief.ownerName ?? <span style={{ color: "var(--danger)", fontWeight: 600 }}>Unassigned</span>}
                  </td>
                  <td><PriorityBadge priority={brief.priority} /></td>
                  <td className="small muted num">{relativeTime(brief.lastActivityAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
