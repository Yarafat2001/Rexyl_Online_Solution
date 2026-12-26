import { describe, expect, it } from "vitest";
import { COMMERCIAL_STAGES, PIPELINE_META, assertPipelineIntegrity, STAGE_TO_COMMERCIAL, weightedValue } from "@/domain/commercial";
import { STAGES } from "@/domain/stages";
import {
  can,
  canAccessFinance,
  canApproveBuyerAccess,
  canInviteStaff,
  canMarkInvoicePaid,
  invitableRoles,
  PERMISSIONS,
  recordDenial,
  ROLE_PERMISSIONS,
  STAFF_ROLES,
} from "@/domain/permissions";

describe("commercial projection", () => {
  it("maps every brief stage to a defined commercial stage", () => {
    expect(Object.keys(STAGE_TO_COMMERCIAL).sort()).toEqual([...STAGES].sort());
    expect(assertPipelineIntegrity(STAGE_TO_COMMERCIAL)).toEqual([]);
  });

  it("defines every commercial stage once", () => {
    expect(Object.keys(PIPELINE_META).sort()).toEqual([...COMMERCIAL_STAGES].sort());
    expect(new Set(COMMERCIAL_STAGES).size).toBe(COMMERCIAL_STAGES.length);
  });

  it("applies stage probability to weighted value", () => {
    const value = weightedValue([
      { estimatedValue: 100_000, commercialStage: "QUALIFIED" },
      { estimatedValue: 100_000, commercialStage: "COMMITTED" },
      { estimatedValue: 100_000, commercialStage: "WON" },
      { estimatedValue: null, commercialStage: "SAMPLING" },
    ]);
    expect(value).toBe(50_000 + 90_000);
  });
});

describe("staff permissions", () => {
  it("exposes only two assignable roles: MD (Super Admin) and ADMIN (Admin)", () => {
    expect([...STAFF_ROLES]).toEqual(["MD", "ADMIN"]);
  });

  it("gives the MD every permission", () => {
    for (const permission of PERMISSIONS) expect(can("MD", permission)).toBe(true);
  });

  it("keeps confidential, finance and administration areas away from Admin", () => {
    const restricted = [
      "value.read",
      "quotation.write",
      "invoice.manage",
      "invoice.mark_paid",
      "audit.read",
      "user.manage",
      "settings.write",
      "staff.invite",
      "erasure.manage",
      "knowledge.write",
      "knowledge.approve",
      "template.approve",
      "dpp.verify",
      "dpp.publish",
      "dpp.restricted.read",
      "catalogue.category.write",
      "catalogue.category.delete",
      "catalogue.brand.manage",
      "catalogue.filter.manage",
      "catalogue.request.review",
      "catalogue.product.delete",
    ] as const;
    for (const permission of restricted) expect(can("ADMIN", permission), permission).toBe(false);
  });

  it("lets Admin handle operational desk work including buyer approval", () => {
    const operational = [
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
      "template.read",
      "template.write",
      "knowledge.read",
      "report.read",
      "export.run",
      "document.read",
      "document.write",
      "dpp.read",
      "dpp.write",
      "catalogue.read",
      "catalogue.product.write",
      "catalogue.request.submit",
      "catalogue.report.read",
    ] as const;
    for (const permission of operational) expect(can("ADMIN", permission), permission).toBe(true);
    expect(canApproveBuyerAccess("ADMIN")).toBe(true);
    expect(canApproveBuyerAccess("MD")).toBe(true);
  });

  it("restricts finance to Super Admin (MD/CEO) and marks it non-operational for Admin", () => {
    expect(canAccessFinance("MD")).toBe(true);
    expect(canAccessFinance("ADMIN")).toBe(false);
    expect(canMarkInvoicePaid("MD")).toBe(true);
    expect(canMarkInvoicePaid("ADMIN")).toBe(false);
  });

  it("limits staff invitations and role assignment to Super Admin (MD/CEO)", () => {
    expect(canInviteStaff("MD")).toBe(true);
    expect(canInviteStaff("ADMIN")).toBe(false);
    expect([...invitableRoles("MD")]).toEqual(["MD", "ADMIN"]);
    expect([...invitableRoles("ADMIN")]).toEqual([]);
  });

  it("maps DPP permissions to the approved staff roles", () => {
    for (const permission of ["dpp.read", "dpp.write", "dpp.verify", "dpp.publish", "dpp.restricted.read"] as const) {
      expect(can("MD", permission)).toBe(true);
    }
    expect(can("ADMIN", "dpp.read")).toBe(true);
    expect(can("ADMIN", "dpp.write")).toBe(true);
    expect(can("ADMIN", "dpp.verify")).toBe(false);
    expect(can("ADMIN", "dpp.publish")).toBe(false);
    expect(can("ADMIN", "dpp.restricted.read")).toBe(false);
  });

  it("only references known permissions", () => {
    const known = new Set<string>(PERMISSIONS);
    for (const role of STAFF_ROLES) {
      for (const permission of ROLE_PERMISSIONS[role]) {
        expect(known.has(permission), `${role} → ${permission}`).toBe(true);
      }
    }
  });

  it("does not scope the two active roles to their own records", () => {
    expect(
      recordDenial("ADMIN", "approve_reply", { isOwner: false, assignedTo: "someone-else", selfId: "me" }),
    ).toBeNull();
    expect(
      recordDenial("ADMIN", "assign", { isOwner: false, assignedTo: "other", selfId: "me" }),
    ).toBeNull();
    expect(
      recordDenial("MD", "merge", { isOwner: false, assignedTo: "other", selfId: "me" }),
    ).toBeNull();
  });
});
