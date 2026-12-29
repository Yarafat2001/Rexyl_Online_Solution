import type { ReactNode } from "react";
import Link from "next/link";
import type { Stage } from "@/domain/stages";
import type { Priority, SlaState } from "@/lib/types";
import { stageLabel } from "@/lib/format";

type Tone = "neutral" | "brand" | "ok" | "warn" | "danger" | "info";

export function Badge({
  tone = "neutral",
  children,
  className = "",
  dot = false,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  const cls = tone === "neutral" ? `badge ${className}`.trim() : `badge badge-${tone} ${className}`.trim();
  return (
    <span className={cls}>
      {dot ? <span className="badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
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
  if (state === "BREACHED") return <Badge tone="danger" dot className={`badge-sla ${className}`.trim()}>SLA breached</Badge>;
  if (state === "AT_RISK") return <Badge tone="warn" dot className={`badge-sla ${className}`.trim()}>SLA at risk</Badge>;
  if (state === "ON_TRACK") return <Badge tone="ok" dot className={`badge-sla ${className}`.trim()}>{hours != null ? `${hours}h left` : "On track"}</Badge>;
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

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon ? <span className="empty-icon" aria-hidden="true">{icon}</span> : null}
      <p className="empty-title">{title}</p>
      {body ? <p className="empty-body">{body}</p> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: Tone;
  href?: string;
}) {
  const toneClass = tone ? ` stat-tone-${tone}` : "";
  const content = (
    <>
      <div className="stat-label">{label}</div>
      <div
        className="stat-value num"
        style={
          tone === "danger"
            ? { color: "var(--danger)" }
            : tone === "warn"
              ? { color: "var(--warn)" }
              : tone === "ok"
                ? { color: "var(--ok)" }
                : undefined
        }
      >
        {value}
      </div>
      {hint ? <div className="small muted">{hint}</div> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={`stat stat-link${toneClass}`}>
        {content}
      </Link>
    );
  }
  return <div className={`stat${toneClass}`}>{content}</div>;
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

export function InactiveModuleBanner({
  title,
  summary,
  modules,
}: {
  title: string;
  summary: string;
  modules?: readonly string[];
}) {
  return (
    <div className="inactive-module-card" role="status">
      <div className="between" style={{ gap: 12, marginBottom: 8, alignItems: "center" }}>
        <div className="row" style={{ gap: 10 }}>
          <span className="inactive-module-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="10" cy="10" r="7.5" />
              <path d="M10 6v4l2.5 1.5" />
            </svg>
          </span>
          <strong style={{ fontSize: "0.98rem", color: "var(--ink)" }}>{title}</strong>
        </div>
        <Badge tone="neutral" dot>Inactive · Staged</Badge>
      </div>
      <p className="small muted" style={{ margin: 0 }}>{summary}</p>
      {modules && modules.length > 0 ? (
        <div className="row" style={{ marginTop: 10, gap: 6, flexWrap: "wrap" }}>
          {modules.map((item) => (
            <Badge key={item} tone="neutral">{item}</Badge>
          ))}
        </div>
      ) : null}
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
        style={{ height: 6, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: "100%",
            borderRadius: 999,
            background: clamped >= 80 ? "var(--ok)" : clamped >= 50 ? "var(--ink)" : "var(--red)",
            transition: "width 180ms ease-out",
          }}
        />
      </div>
    </div>
  );
}
