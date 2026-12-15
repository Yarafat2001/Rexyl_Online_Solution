import type { ReactNode } from "react";
import Link from "next/link";
import type { Stage } from "@/domain/stages";
import type { Priority, SlaState } from "@/lib/types";
import { stageLabel } from "@/lib/format";

type Tone = "neutral" | "brand" | "ok" | "warn" | "danger" | "info";

export function Badge({ tone = "neutral", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
  const cls = tone === "neutral" ? `badge ${className}`.trim() : `badge badge-${tone} ${className}`.trim();
  return <span className={cls}>{children}</span>;
}

const STAGE_TONE: Record<Stage, Tone> = {
  DRAFT: "neutral",
  SUBMITTED: "info",
  TRIAGE: "info",
  NEEDS_INFO: "warn",
  UNDER_REVIEW: "brand",
  QUALIFIED: "brand",
  SAMPLING: "brand",
  COSTING: "brand",
  COMMITTED: "ok",
  IN_PRODUCTION: "ok",
  COMPLETED: "ok",
  DECLINED: "danger",
  WITHDRAWN: "neutral",
  ABANDONED: "neutral",
  SPAM_REJECTED: "danger",
  ARCHIVED: "neutral",
};

export function StageBadge({ stage, className = "" }: { stage: Stage; className?: string }) {
  return <Badge tone={STAGE_TONE[stage] ?? "neutral"} className={`badge-stage ${className}`.trim()}>{stageLabel(stage)}</Badge>;
}

export function SlaBadge({ state, hours, className = "" }: { state: SlaState; hours?: number | null; className?: string }) {
  if (state === "BREACHED") return <Badge tone="danger" className={`badge-sla ${className}`.trim()}>SLA breached</Badge>;
  if (state === "AT_RISK") return <Badge tone="warn" className={`badge-sla ${className}`.trim()}>SLA at risk</Badge>;
  if (state === "ON_TRACK") return <Badge tone="ok" className={`badge-sla ${className}`.trim()}>{hours != null ? `${hours}h left` : "On track"}</Badge>;
  return <Badge tone="neutral" className={`badge-sla ${className}`.trim()}>No SLA</Badge>;
}

const PRIORITY_TONE: Record<Priority, Tone> = {
  LOW: "neutral",
  NORMAL: "neutral",
  HIGH: "warn",
  URGENT: "danger",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={PRIORITY_TONE[priority]}>{priority.toLowerCase()}</Badge>;
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p style={{ fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>{title}</p>
      {body ? <p style={{ margin: 0 }}>{body}</p> : null}
      {action ? <div style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: Tone }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div
        className="stat-value num"
        style={tone === "danger" ? { color: "var(--danger)" } : tone === "warn" ? { color: "var(--warn)" } : undefined}
      >
        {value}
      </div>
      {hint ? <div className="small muted">{hint}</div> : null}
    </div>
  );
}

export function Callout({ tone = "warn", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  const cls = tone === "ok" ? "callout callout-ok" : tone === "danger" ? "callout callout-danger" : "callout";
  return (
    <div className={cls}>
      {title ? <strong style={{ display: "block", marginBottom: 4 }}>{title}</strong> : null}
      <div className="small" style={{ margin: 0 }}>{children}</div>
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  const displayValue = Math.round(clamped);
  return (
    <div>
      <div className="between small" style={{ marginBottom: 4 }}>
        <span>{label ?? "Completeness"}</span>
        <span className="muted num">{displayValue}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Completeness"}
        style={{ height: 6, background: "var(--surface-2)", overflow: "hidden" }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: "100%",
            background: clamped >= 80 ? "var(--ok)" : clamped >= 50 ? "var(--ink)" : "var(--red)",
          }}
        />
      </div>
    </div>
  );
}
