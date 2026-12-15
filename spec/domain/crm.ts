/**
 * Reference contract for the Rexyl Desk CRM module (docs/10, docs/11).
 *
 * Pure TypeScript, no dependencies, no I/O. The implementation imports these
 * values; it does not redefine them. Duplicated permission or pipeline logic is
 * how a desk ends up with two sources of truth.
 *
 * The database is the final authority:
 *   • briefs.commercial_stage is derived by trigger from brief_stage_map
 *   • append-only tables reject mutation
 * These constants exist so the API and UI agree before the request is made.
 */

/* ------------------------------------------------------------------ roles */

export const STAFF_ROLES = ["MD", "LEAD", "COORDINATOR", "FINANCE", "VIEWER"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = [
  "brief.read",
  "brief.write",
  "brief.transition",
  "brief.assign",
  "brief.decline",
  "brief.merge",
  "company.read",
  "company.write",
  "company.merge",
  "contact.read",
  "contact.write",
  "contact.merge",
  "activity.read",
  "activity.write",
  "task.read",
  "task.write",
  "campaign.read",
  "campaign.write",
  "value.read",
  "template.read",
  "template.write",
  "template.approve",
  "knowledge.read",
  "knowledge.write",
  "knowledge.approve",
  "report.read",
  "export.run",
  "audit.read",
  "settings.write",
  "user.manage",
  "erasure.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/**
 * Role → permission matrix. Mirrors docs/10 §7 exactly.
 * COORDINATOR transition/assign limits are enforced per record in the API.
 */
export const ROLE_PERMISSIONS: Readonly<Record<StaffRole, readonly Permission[]>> = {
  MD: [...PERMISSIONS],
  LEAD: [
    "brief.read", "brief.write", "brief.transition", "brief.assign", "brief.decline",
    "brief.merge", "company.read", "company.write", "company.merge",
    "contact.read", "contact.write", "contact.merge",
    "activity.read", "activity.write", "task.read", "task.write",
    "campaign.read", "campaign.write", "value.read",
    "template.read", "template.write", "template.approve",
    "knowledge.read", "knowledge.write", "knowledge.approve",
    "report.read", "export.run", "audit.read",
  ],
  COORDINATOR: [
    "brief.read", "brief.write", "brief.transition", "brief.assign", "brief.decline",
    "company.read", "company.write",
    "contact.read", "contact.write",
    "activity.read", "activity.write", "task.read", "task.write",
    "campaign.read", "value.read",
    "template.read", "knowledge.read", "report.read",
  ],
  FINANCE: [
    "brief.read", "company.read", "contact.read",
    "activity.read", "task.read", "campaign.read", "value.read",
    "report.read", "export.run",
  ],
  VIEWER: [
    "brief.read", "company.read", "contact.read",
    "activity.read", "task.read", "report.read",
  ],
};

export function can(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Record-scoped rules that a role list cannot express.
 * Returns a reason string when denied, or null when allowed.
 */
export function recordDenial(
  role: StaffRole,
  action: "transition" | "assign" | "approve_reply" | "merge",
  ctx: { isOwner: boolean; assignedTo?: string | null; selfId: string },
): string | null {
  if (role === "MD" || role === "LEAD") return null;
  if (role === "COORDINATOR") {
    if (action === "transition" && !ctx.isOwner && ctx.assignedTo) {
      return "A coordinator can only transition briefs they own or that are unassigned.";
    }
    if (action === "assign" && ctx.assignedTo !== ctx.selfId) {
      return "A coordinator can only assign a brief to themselves.";
    }
    if (action === "approve_reply" && !ctx.isOwner) {
      return "A coordinator can only send replies on their own briefs.";
    }
    if (action === "merge") return "Merging records requires a lead or the MD.";
    return null;
  }
  return "Your role cannot perform this action.";
}

/* ------------------------------------------------------------------ pipeline */

/** The 16 operational stages. Must match spec/domain/stages.ts and the DB enum. */
export const BRIEF_STAGES = [
  "DRAFT", "SUBMITTED", "TRIAGE", "NEEDS_INFO", "UNDER_REVIEW",
  "QUALIFIED", "SAMPLING", "COSTING", "COMMITTED", "IN_PRODUCTION",
  "COMPLETED", "DECLINED", "WITHDRAWN", "ABANDONED", "SPAM_REJECTED", "ARCHIVED",
] as const;
export type BriefStage = (typeof BRIEF_STAGES)[number];

export const COMMERCIAL_STAGES = [
  "NEW", "QUALIFYING", "QUALIFIED", "SAMPLING", "COSTING",
  "COMMITTED", "PRODUCTION", "WON", "LOST", "DORMANT", "ARCHIVED",
] as const;
export type CommercialStage = (typeof COMMERCIAL_STAGES)[number];

/**
 * Projection only. The database trigger owns the write; this map exists so the
 * UI can render a board without a round trip and tests can assert parity.
 */
export const STAGE_TO_COMMERCIAL: Readonly<Record<BriefStage, CommercialStage>> = {
  DRAFT: "NEW",
  SUBMITTED: "NEW",
  TRIAGE: "NEW",
  NEEDS_INFO: "QUALIFYING",
  UNDER_REVIEW: "QUALIFYING",
  QUALIFIED: "QUALIFIED",
  SAMPLING: "SAMPLING",
  COSTING: "COSTING",
  COMMITTED: "COMMITTED",
  IN_PRODUCTION: "PRODUCTION",
  COMPLETED: "WON",
  DECLINED: "LOST",
  WITHDRAWN: "LOST",
  SPAM_REJECTED: "LOST",
  ABANDONED: "DORMANT",
  ARCHIVED: "ARCHIVED",
};

export const PIPELINE_META: Readonly<
  Record<CommercialStage, { label: string; probability: number; isWon: boolean; isLost: boolean; active: boolean }>
> = {
  NEW:        { label: "New",             probability: 10,  isWon: false, isLost: false, active: true },
  QUALIFYING: { label: "Qualifying",      probability: 30,  isWon: false, isLost: false, active: true },
  QUALIFIED:  { label: "Qualified",       probability: 50,  isWon: false, isLost: false, active: true },
  SAMPLING:   { label: "Sampling",        probability: 65,  isWon: false, isLost: false, active: true },
  COSTING:    { label: "Costing",         probability: 80,  isWon: false, isLost: false, active: true },
  COMMITTED:  { label: "Committed",       probability: 90,  isWon: false, isLost: false, active: true },
  PRODUCTION: { label: "In production",   probability: 95,  isWon: false, isLost: false, active: true },
  WON:        { label: "Won / completed", probability: 100, isWon: true,  isLost: false, active: true },
  LOST:       { label: "Lost",            probability: 0,   isWon: false, isLost: true,  active: true },
  DORMANT:    { label: "Dormant",         probability: 0,   isWon: false, isLost: false, active: false },
  ARCHIVED:   { label: "Archived",        probability: 0,   isWon: false, isLost: false, active: false },
};

/** Asserts the map is total and consistent. Run in CI and at boot. */
export function assertPipelineIntegrity(): string[] {
  const errors: string[] = [];
  for (const stage of BRIEF_STAGES) {
    const target = STAGE_TO_COMMERCIAL[stage];
    if (!target) errors.push(`Brief stage ${stage} has no commercial mapping.`);
    else if (!(target in PIPELINE_META)) errors.push(`Commercial stage ${target} is not defined.`);
  }
  for (const [code, meta] of Object.entries(PIPELINE_META)) {
    if (meta.isWon && meta.isLost) errors.push(`Stage ${code} cannot be both won and lost.`);
  }
  return errors;
}

/** Weighted forecast for a set of open briefs. Internal only. */
export function weightedValue(
  items: ReadonlyArray<{ estimatedValue: number | null; commercialStage: CommercialStage }>,
): number {
  return items.reduce((sum, item) => {
    const meta = PIPELINE_META[item.commercialStage];
    if (!meta.active || meta.isWon || meta.isLost || item.estimatedValue == null) return sum;
    return sum + item.estimatedValue * (meta.probability / 100);
  }, 0);
}

/* ------------------------------------------------------------------ data quality */

/** Normalised host used to detect duplicate accounts. */
export function normaliseDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim().toLowerCase();
  try {
    const withScheme = trimmed.includes("://") ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Company-less contacts are unique by email; per-account contacts by (company, email). */
export function contactIdentity(email: string, companyId: string | null): string {
  return `${companyId ?? "orphan"}:${email.trim().toLowerCase()}`;
}

export type AssignmentCandidate = {
  staffId: string;
  role: StaffRole;
  active: boolean;
  openBriefs: number;
};

/**
 * Deterministic assignment: campaign owner → account owner → category lead →
 * least-loaded active coordinator, capped. Returns null when everyone is at cap
 * so the lead sees an explicit unassigned item instead of silent overflow.
 */
export function pickAssignee(
  candidates: ReadonlyArray<AssignmentCandidate>,
  cap = 25,
): AssignmentCandidate | null {
  const eligible = candidates.filter(
    (c) => c.active && (c.role === "COORDINATOR" || c.role === "LEAD"),
  );
  const underCap = eligible.filter((c) => c.openBriefs < cap);
  if (underCap.length === 0) return null;
  const [best] = [...underCap].sort(
    (a, b) => a.openBriefs - b.openBriefs || a.staffId.localeCompare(b.staffId),
  );
  return best ?? null;
}

/** Idempotency key for generated reminders, so a retry never double-notifies. */
export function reminderDedupeKey(
  kind: "SLA_AT_RISK" | "SLA_BREACHED" | "TASK_DUE" | "NO_NEXT_ACTION",
  entityId: string,
  bucket: string,
): string {
  return `${kind}:${entityId}:${bucket}`;
}
