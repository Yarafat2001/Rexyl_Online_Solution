import { describe, expect, it } from "vitest";
import {
  canTransition,
  HAPPY_PATH,
  nextStages,
  QUALIFY_COMPLETENESS_THRESHOLD,
  STAGES,
  TERMINAL_STAGES,
  type BriefContext,
} from "@/domain/stages";

function context(patch: Partial<BriefContext> = {}): BriefContext {
  return {
    completenessScore: 100,
    ownerAssigned: true,
    decisionRecorded: true,
    consentGranted: true,
    attachmentsClean: true,
    sampleApproved: true,
    termsAccepted: true,
    productionStarted: true,
    reason: "Reviewed and recorded.",
    ...patch,
  };
}

describe("brief state machine", () => {
  it("has the 16 documented stages", () => {
    expect(STAGES).toHaveLength(16);
    expect(new Set(STAGES).size).toBe(16);
  });

  it("allows the documented happy path for staff", () => {
    const path = HAPPY_PATH.slice(1);
    let from = HAPPY_PATH[0]!;
    for (const to of path) {
      const result = canTransition(from, to, "staff", context());
      expect(result, `${from} → ${to}`).toMatchObject({ allowed: true });
      from = to;
    }
  });

  it("requires privacy consent to submit", () => {
    const result = canTransition("DRAFT", "SUBMITTED", "buyer", context({ consentGranted: false }));
    expect(result).toMatchObject({ allowed: false, code: "CONSENT_REQUIRED" });
  });

  it("requires the submission completeness threshold", () => {
    const result = canTransition("DRAFT", "SUBMITTED", "buyer", context({ completenessScore: 49 }));
    expect(result).toMatchObject({ allowed: false, code: "COMPLETENESS_BELOW_SUBMIT_THRESHOLD" });
  });

  it("prevents a buyer from qualifying their own brief", () => {
    const result = canTransition("UNDER_REVIEW", "QUALIFIED", "buyer", context());
    expect(result).toMatchObject({ allowed: false, code: "ACTOR_NOT_PERMITTED" });
  });

  it("requires 80% completeness before qualification", () => {
    const result = canTransition(
      "UNDER_REVIEW",
      "QUALIFIED",
      "staff",
      context({ completenessScore: QUALIFY_COMPLETENESS_THRESHOLD - 1 }),
    );
    expect(result).toMatchObject({ allowed: false, code: "COMPLETENESS_BELOW_THRESHOLD" });
  });

  it("requires an owner before qualification", () => {
    const result = canTransition("UNDER_REVIEW", "QUALIFIED", "staff", context({ ownerAssigned: false }));
    expect(result).toMatchObject({ allowed: false, code: "OWNER_REQUIRED" });
  });

  it("requires a recorded decision before qualification", () => {
    const result = canTransition("UNDER_REVIEW", "QUALIFIED", "staff", context({ decisionRecorded: false }));
    expect(result).toMatchObject({ allowed: false, code: "DECISION_REQUIRED" });
  });

  it("requires a reason category to decline", () => {
    const result = canTransition("UNDER_REVIEW", "DECLINED", "staff", context({ declineReason: undefined }));
    expect(result).toMatchObject({ allowed: false, code: "DECLINE_REASON_REQUIRED" });
  });

  it("records a decline with a reason category", () => {
    const result = canTransition(
      "UNDER_REVIEW",
      "DECLINED",
      "staff",
      context({ declineReason: "CAPABILITY_MISMATCH" }),
    );
    expect(result).toMatchObject({ allowed: true });
  });

  it("requires sample approval before costing", () => {
    const result = canTransition("SAMPLING", "COSTING", "staff", context({ sampleApproved: false }));
    expect(result).toMatchObject({ allowed: false, code: "SAMPLE_NOT_APPROVED" });
  });

  it("requires accepted terms before commitment", () => {
    const result = canTransition("COSTING", "COMMITTED", "staff", context({ termsAccepted: false }));
    expect(result).toMatchObject({ allowed: false, code: "TERMS_NOT_ACCEPTED" });
  });

  it("requires confirmed production start", () => {
    const result = canTransition(
      "COMMITTED",
      "IN_PRODUCTION",
      "staff",
      context({ productionStarted: false }),
    );
    expect(result).toMatchObject({ allowed: false, code: "PRODUCTION_NOT_STARTED" });
  });

  it("requires a written reason for staff transitions", () => {
    const result = canTransition("TRIAGE", "UNDER_REVIEW", "staff", context({ reason: "" }));
    expect(result).toMatchObject({ allowed: false, code: "REASON_REQUIRED" });
  });

  it("lets the buyer withdraw while the brief is still pre-commitment", () => {
    expect(canTransition("UNDER_REVIEW", "WITHDRAWN", "buyer", context())).toMatchObject({ allowed: true });
    expect(canTransition("SAMPLING", "WITHDRAWN", "buyer", context())).toMatchObject({ allowed: true });
    expect(canTransition("COSTING", "WITHDRAWN", "buyer", context())).toMatchObject({ allowed: true });
    expect(canTransition("COMMITTED", "WITHDRAWN", "buyer", context())).toMatchObject({
      allowed: false,
      code: "TRANSITION_NOT_ALLOWED",
    });
  });

  it("has no staff moves out of terminal stages", () => {
    for (const stage of TERMINAL_STAGES) {
      expect(nextStages(stage, "staff")).toEqual([]);
    }
  });

  it("does not allow skipping review", () => {
    expect(canTransition("SUBMITTED", "UNDER_REVIEW", "staff", context())).toMatchObject({
      allowed: false,
      code: "TRANSITION_NOT_ALLOWED",
    });
  });
});
