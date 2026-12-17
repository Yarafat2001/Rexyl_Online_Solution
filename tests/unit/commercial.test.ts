import { describe, expect, it } from "vitest";
import { COMMERCIAL_STAGES, PIPELINE_META, assertPipelineIntegrity, STAGE_TO_COMMERCIAL, weightedValue } from "@/domain/commercial";
import { STAGES } from "@/domain/stages";
import { can, PERMISSIONS, recordDenial, ROLE_PERMISSIONS, STAFF_ROLES } from "@/domain/permissions";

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
  it("gives the MD every permission", () => {
    for (const permission of PERMISSIONS) expect(can("MD", permission)).toBe(true);
  });

  it("keeps value and administration away from a viewer", () => {
    expect(can("VIEWER", "value.read")).toBe(false);
    expect(can("VIEWER", "user.manage")).toBe(false);
    expect(can("VIEWER", "settings.write")).toBe(false);
  });

  it("lets finance read value but not write briefs", () => {
    expect(can("FINANCE", "value.read")).toBe(true);
    expect(can("FINANCE", "brief.write")).toBe(false);
  });

  it("maps DPP permissions to the approved staff roles", () => {
    for (const permission of ["dpp.read", "dpp.write", "dpp.verify", "dpp.publish", "dpp.restricted.read"] as const) {
      expect(can("MD", permission)).toBe(true);
      expect(can("LEAD", permission)).toBe(true);
    }
    expect(can("COORDINATOR", "dpp.read")).toBe(true);
    expect(can("COORDINATOR", "dpp.write")).toBe(true);
    expect(can("COORDINATOR", "dpp.verify")).toBe(false);
    expect(can("COORDINATOR", "dpp.restricted.read")).toBe(false);
    for (const role of ["FINANCE", "VIEWER"] as const) {
      expect(can(role, "dpp.read")).toBe(true);
      expect(can(role, "dpp.write")).toBe(false);
      expect(can(role, "dpp.restricted.read")).toBe(false);
    }
  });

  it("only references known permissions", () => {
    const known = new Set<string>(PERMISSIONS);
    for (const role of STAFF_ROLES) {
      for (const permission of ROLE_PERMISSIONS[role]) {
        expect(known.has(permission), `${role} → ${permission}`).toBe(true);
      }
    }
  });

  it("scopes a coordinator to their own records", () => {
    expect(
      recordDenial("COORDINATOR", "approve_reply", { isOwner: false, assignedTo: "someone-else", selfId: "me" }),
    ).toContain("own briefs");
    expect(
      recordDenial("COORDINATOR", "approve_reply", { isOwner: true, assignedTo: "me", selfId: "me" }),
    ).toBeNull();
  });

  it("does not let a coordinator assign work to someone else", () => {
    expect(recordDenial("COORDINATOR", "assign", { isOwner: false, assignedTo: "other", selfId: "me" })).toContain(
      "themselves",
    );
  });

  it("lets leads act across the team", () => {
    expect(recordDenial("LEAD", "merge", { isOwner: false, assignedTo: "other", selfId: "me" })).toBeNull();
  });
});
