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
    "report.read", "export.run",
  ],
  VIEWER: ["brief.read", "company.read", "contact.read", "activity.read", "task.read", "report.read"],
};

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
