/**
 * Staff roles and permissions.
 *
 * Mirrors docs/10 §7. The API enforces this server-side on every endpoint; the
 * UI hides actions it cannot perform, but hiding is never the control.
 */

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
    "report.read", "export.run", "audit.read",
  ],
  VIEWER: ["brief.read", "company.read", "contact.read", "activity.read", "task.read", "report.read"],
};

export type RoleDirectoryEntry = {
  code: StaffRole | "PUBLIC_BUYER";
  title: string;
  brdLabel: string;
  scopeSummary: string;
  demoEmail?: string;
};

export const ROLE_DIRECTORY: readonly RoleDirectoryEntry[] = [
  {
    code: "MD",
    title: "Managing Director / Website Admin",
    brdLabel: "Administrator / MD",
    scopeSummary: "Full CRM pipeline, user/role access management, AI knowledge & site content approval, audit logs, and CSV exports.",
    demoEmail: "md@rexyl.net",
  },
  {
    code: "LEAD",
    title: "Sourcing Lead",
    brdLabel: "Sourcing Manager / Team",
    scopeSummary: "Full desk triage, brief assignment across coordinators, stage transitions, buyer replies, reports, and exports.",
    demoEmail: "lead@rexyl.net",
  },
  {
    code: "COORDINATOR",
    title: "Business Coordinator",
    brdLabel: "Sourcing Coordinator",
    scopeSummary: "Intake triage, self-assignment, requesting missing info, revising briefs, and replying in writing on owned briefs.",
    demoEmail: "coordinator@rexyl.net",
  },
  {
    code: "FINANCE",
    title: "Finance & Compliance",
    brdLabel: "Compliance / Finance Audit",
    scopeSummary: "Read-only CRM pipeline valuation, KPI analytics, CSV exports, and immutable system audit logs.",
    demoEmail: "finance@rexyl.net",
  },
  {
    code: "PUBLIC_BUYER",
    title: "Public Buyer (No Account)",
    brdLabel: "Prospective Buyer",
    scopeSummary: "Explores categories, uses the grounded message assistant, submits a brief, and tracks status via signed link.",
  },
];

export function can(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Record-scoped rules a flat role list cannot express. */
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
