/**
 * Staff roles and permissions.
 *
 * Two assignable roles only:
 *  - MD    — Super Admin (MD/CEO): full access, including finance, value data,
 *            audit logs, user/role management and settings.
 *  - ADMIN — Admin: operational desk work only. Confidential/finance areas are
 *            restricted to Super Admin; finance is not operational yet.
 *
 * The API enforces this server-side on every endpoint; the UI hides actions it
 * cannot perform, but hiding is never the control.
 */

export const STAFF_ROLES = ["MD", "ADMIN"] as const;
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
  "quotation.write",
  "invoice.manage",
  "invoice.mark_paid",
  "document.read",
  "document.write",
  "dpp.read",
  "dpp.write",
  "dpp.verify",
  "dpp.publish",
  "dpp.restricted.read",
  "catalogue.read",
  "catalogue.category.write",
  "catalogue.category.delete",
  "catalogue.brand.manage",
  "catalogue.filter.manage",
  "catalogue.request.submit",
  "catalogue.request.review",
  "catalogue.product.write",
  "catalogue.product.delete",
  "catalogue.report.read",
  "audit.read",
  "settings.write",
  "user.manage",
  "staff.invite",
  "erasure.manage",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Readonly<Record<StaffRole, readonly Permission[]>> = {
  MD: [...PERMISSIONS],
  ADMIN: [
    "brief.read", "brief.write", "brief.transition", "brief.assign", "brief.decline", "brief.merge",
    "company.read", "company.write", "company.merge",
    "contact.read", "contact.write", "contact.merge",
    "activity.read", "activity.write", "task.read", "task.write",
    "campaign.read", "campaign.write",
    "template.read", "template.write", "knowledge.read",
    "report.read", "export.run",
    "document.read", "document.write",
    "dpp.read", "dpp.write",
    "catalogue.read", "catalogue.product.write", "catalogue.request.submit", "catalogue.report.read",
  ],
};

export type RoleDirectoryEntry = {
  code: StaffRole | "PUBLIC_BUYER";
  title: string;
  brdLabel: string;
  pdfLabel?: string;
  scopeSummary: string;
  demoEmail?: string;
};

/**
 * Invitation policy.
 * A Super Admin (MD) may invite either role. Admin cannot invite staff.
 */
export const INVITABLE_ROLES: Readonly<Record<StaffRole, readonly StaffRole[]>> = {
  MD: STAFF_ROLES,
  ADMIN: [],
};

export function canInviteStaff(actorRole: StaffRole): boolean {
  return can(actorRole, "staff.invite");
}

export function invitableRoles(actorRole: StaffRole): readonly StaffRole[] {
  return INVITABLE_ROLES[actorRole] ?? [];
}

export function canAssignRole(actorRole: StaffRole, targetRole: StaffRole): boolean {
  return canInviteStaff(actorRole) && invitableRoles(actorRole).includes(targetRole);
}

/** Only Super Admin (MD/CEO) may confirm payment. */
export function canMarkInvoicePaid(role: StaffRole): boolean {
  return role === "MD";
}

/** Finance is not operational yet; all finance routes/actions are Super Admin only. */
export function canAccessFinance(role: StaffRole): boolean {
  return role === "MD";
}

/** Buyer portal approval is available to Super Admin (MD) and Admin. */
export function canApproveBuyerAccess(role: StaffRole): boolean {
  return role === "MD" || role === "ADMIN";
}

export const ROLE_DIRECTORY: readonly RoleDirectoryEntry[] = [
  {
    code: "MD",
    title: "Super Admin (MD / CEO)",
    pdfLabel: "Super Admin",
    brdLabel: "Managing Director",
    scopeSummary: "Full access: pipeline, value & analytics, finance, catalogue governance (categories, brands, filters, approvals), user/role management, knowledge/content approval, audit logs, and settings.",
    demoEmail: "md@rexyl.net",
  },
  {
    code: "ADMIN",
    title: "Admin",
    pdfLabel: "Operations Admin",
    brdLabel: "Desk Admin",
    scopeSummary: "Operational desk & catalogue work: triage, briefs, companies, contacts, replies, buyer access approval, products/SKUs/images, category requests, documents, DPP drafts and reports. Finance, category structure, brands, filters, audit logs, user management and settings are restricted to Super Admin.",
    demoEmail: "admin@rexyl.net",
  },
  {
    code: "PUBLIC_BUYER",
    title: "Public Buyer (No Account)",
    pdfLabel: "Customer (portal after approval)",
    brdLabel: "Prospective Buyer",
    scopeSummary: "Explores categories, submits a brief, and accesses the portal after admin approval.",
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
  if (role === "MD" || role === "ADMIN") return null;
  return "Your role cannot perform this action.";
}
