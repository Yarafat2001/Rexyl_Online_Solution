/**
 * The single brief state machine.
 *
 * The API, the admin desk and the tests import this module. There is no second
 * copy of these rules: duplicated transition logic is how briefs end up in
 * impossible states. Pure TypeScript, no I/O.
 *
 * The database guards the *outcomes* (enum, parties, decline reason, derived
 * commercial stage). This module guards the *journey*.
 */

export const STAGES = [
  "DRAFT",
  "SUBMITTED",
  "TRIAGE",
  "NEEDS_INFO",
  "UNDER_REVIEW",
  "QUALIFIED",
  "SAMPLING",
  "COSTING",
  "COMMITTED",
  "IN_PRODUCTION",
  "COMPLETED",
  "DECLINED",
  "WITHDRAWN",
  "ABANDONED",
  "SPAM_REJECTED",
  "ARCHIVED",
] as const;

export type Stage = (typeof STAGES)[number];
export type ActorType = "buyer" | "staff" | "system";

export const STAGE_LABELS: Readonly<Record<Stage, string>> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  TRIAGE: "Triage",
  NEEDS_INFO: "Needs information",
  UNDER_REVIEW: "Under review",
  QUALIFIED: "Qualified",
  SAMPLING: "Sampling",
  COSTING: "Costing",
  COMMITTED: "Committed",
  IN_PRODUCTION: "In production",
  COMPLETED: "Completed",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
  ABANDONED: "Abandoned",
  SPAM_REJECTED: "Rejected (spam)",
  ARCHIVED: "Archived",
};

export const TERMINAL_STAGES: readonly Stage[] = [
  "COMPLETED",
  "DECLINED",
  "WITHDRAWN",
  "ABANDONED",
  "SPAM_REJECTED",
  "ARCHIVED",
];

/** Stages in which the buyer may still withdraw. */
export const WITHDRAWABLE_STAGES: readonly Stage[] = [
  "DRAFT",
  "SUBMITTED",
  "TRIAGE",
  "NEEDS_INFO",
  "UNDER_REVIEW",
  "QUALIFIED",
  "SAMPLING",
  "COSTING",
];

/**
 * A submission only needs the core requirement to be coherent. Qualification is
 * where a complete brief is required (>= 80). Conflating the two thresholds was
 * a defect in the first draft of the state machine.
 */
export const SUBMIT_COMPLETENESS_THRESHOLD = 50;
export const QUALIFY_COMPLETENESS_THRESHOLD = 80;

export type BriefContext = {
  completenessScore: number;
  ownerAssigned: boolean;
  decisionRecorded: boolean;
  declineReason?: string;
  consentGranted: boolean;
  attachmentsClean: boolean;
  sampleApproved: boolean;
  termsAccepted: boolean;
  productionStarted: boolean;
  /** Reason supplied by the actor for staff/system transitions. */
  reason?: string;
};

export type TransitionRule = {
  actors: readonly ActorType[];
  description: string;
  guard?: (ctx: BriefContext) => { ok: true } | { ok: false; code: string; message: string };
};

const allow = () => ({ ok: true }) as const;
const deny = (code: string, message: string) => ({ ok: false, code, message }) as const;

const requireSubmittable = (ctx: BriefContext) =>
  ctx.completenessScore >= SUBMIT_COMPLETENESS_THRESHOLD
    ? allow()
    : deny(
        "COMPLETENESS_BELOW_SUBMIT_THRESHOLD",
        `Completeness score ${ctx.completenessScore} is below the required ${SUBMIT_COMPLETENESS_THRESHOLD}.`,
      );

const requireComplete = (ctx: BriefContext) =>
  ctx.completenessScore >= QUALIFY_COMPLETENESS_THRESHOLD
    ? allow()
    : deny(
        "COMPLETENESS_BELOW_THRESHOLD",
        `Completeness score ${ctx.completenessScore} is below the required ${QUALIFY_COMPLETENESS_THRESHOLD}.`,
      );

const requireOwner = (ctx: BriefContext) =>
  ctx.ownerAssigned ? allow() : deny("OWNER_REQUIRED", "Assign an owner before advancing.");

const requireDecision = (ctx: BriefContext) =>
  ctx.decisionRecorded ? allow() : deny("DECISION_REQUIRED", "Record a qualification decision.");

const requireConsent = (ctx: BriefContext) =>
  ctx.consentGranted ? allow() : deny("CONSENT_REQUIRED", "The buyer has not granted privacy consent.");

const requireCleanFiles = (ctx: BriefContext) =>
  ctx.attachmentsClean ? allow() : deny("ATTACHMENTS_NOT_CLEAN", "Files are still being scanned.");

/** A missing key means "not allowed". */
export const TRANSITIONS: Readonly<Record<Stage, Partial<Record<Stage, TransitionRule>>>> = {
  DRAFT: {
    SUBMITTED: {
      actors: ["buyer"],
      description: "Buyer submits the completed brief.",
      guard: (ctx) => {
        const consent = requireConsent(ctx);
        if (!consent.ok) return consent;
        const clean = requireCleanFiles(ctx);
        if (!clean.ok) return clean;
        return requireSubmittable(ctx);
      },
    },
    ABANDONED: { actors: ["system"], description: "No activity for 30 days." },
  },

  SUBMITTED: {
    TRIAGE: { actors: ["system", "staff"], description: "Automatic completeness and spam assessment." },
    WITHDRAWN: { actors: ["buyer"], description: "Buyer withdraws before review." },
  },

  TRIAGE: {
    NEEDS_INFO: { actors: ["system", "staff"], description: "Required information is missing." },
    UNDER_REVIEW: {
      actors: ["system", "staff"],
      description: "Brief is complete and queued for qualification.",
      guard: requireOwner,
    },
    SPAM_REJECTED: { actors: ["system", "staff"], description: "Automated or manual spam rejection." },
  },

  NEEDS_INFO: {
    UNDER_REVIEW: {
      actors: ["buyer", "staff"],
      description: "Buyer replied or the owner supplied the missing details.",
    },
    WITHDRAWN: { actors: ["buyer"], description: "Buyer withdraws while information is outstanding." },
  },

  UNDER_REVIEW: {
    NEEDS_INFO: { actors: ["staff"], description: "Owner requests specific missing details." },
    QUALIFIED: {
      actors: ["staff"],
      description: "Owner records PROCEED.",
      guard: (ctx) => {
        const complete = requireComplete(ctx);
        if (!complete.ok) return complete;
        const owner = requireOwner(ctx);
        if (!owner.ok) return owner;
        return requireDecision(ctx);
      },
    },
    DECLINED: {
      actors: ["staff"],
      description: "Owner records DECLINE with a reason category.",
      guard: (ctx) =>
        ctx.declineReason
          ? requireDecision(ctx)
          : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: { actors: ["buyer"], description: "Buyer withdraws during review." },
  },

  QUALIFIED: {
    SAMPLING: { actors: ["staff"], description: "Sampling plan agreed in writing." },
    DECLINED: {
      actors: ["staff"],
      description: "Requirement cannot proceed after qualification.",
      guard: (ctx) =>
        ctx.declineReason ? allow() : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: { actors: ["buyer"], description: "Buyer withdraws before sampling." },
  },

  SAMPLING: {
    COSTING: {
      actors: ["staff"],
      description: "Sample approved; costing basis can be discussed.",
      guard: (ctx) =>
        ctx.sampleApproved
          ? allow()
          : deny("SAMPLE_NOT_APPROVED", "Record sample approval before moving to costing."),
    },
    DECLINED: {
      actors: ["staff", "buyer"],
      description: "Sampling cannot continue.",
      guard: (ctx) =>
        ctx.declineReason ? allow() : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: { actors: ["buyer"], description: "Buyer withdraws during sampling." },
  },

  COSTING: {
    COMMITTED: {
      actors: ["staff"],
      description: "Terms accepted and recorded.",
      guard: (ctx) =>
        ctx.termsAccepted ? allow() : deny("TERMS_NOT_ACCEPTED", "Record acceptance of terms before committing."),
    },
    DECLINED: {
      actors: ["staff", "buyer"],
      description: "Commercial terms not agreed.",
      guard: (ctx) =>
        ctx.declineReason ? allow() : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: { actors: ["buyer"], description: "Buyer withdraws before the order is committed." },
  },

  COMMITTED: {
    IN_PRODUCTION: {
      actors: ["staff"],
      description: "Production started at the partner factory.",
      guard: (ctx) =>
        ctx.productionStarted
          ? allow()
          : deny("PRODUCTION_NOT_STARTED", "Confirm production start before advancing."),
    },
  },

  IN_PRODUCTION: {
    COMPLETED: { actors: ["staff"], description: "Shipped with final QC and documents recorded." },
  },

  COMPLETED: { ARCHIVED: { actors: ["system"], description: "Retention period elapsed." } },
  DECLINED: { ARCHIVED: { actors: ["system"], description: "Retention period elapsed." } },
  WITHDRAWN: { ARCHIVED: { actors: ["system"], description: "Retention period elapsed." } },
  ABANDONED: { ARCHIVED: { actors: ["system"], description: "Retention period elapsed." } },
  SPAM_REJECTED: { ARCHIVED: { actors: ["system"], description: "Retention period elapsed." } },
  ARCHIVED: {},
};

export type TransitionResult =
  | { allowed: true; from: Stage; to: Stage }
  | { allowed: false; code: string; message: string };

export function canTransition(
  from: Stage,
  to: Stage,
  actor: ActorType,
  ctx: BriefContext,
): TransitionResult {
  const rule = TRANSITIONS[from]?.[to];
  if (!rule) {
    return { allowed: false, code: "TRANSITION_NOT_ALLOWED", message: `Cannot move from ${from} to ${to}.` };
  }
  if (!rule.actors.includes(actor)) {
    return {
      allowed: false,
      code: "ACTOR_NOT_PERMITTED",
      message: `A ${actor} cannot perform ${from} → ${to}.`,
    };
  }
  if (actor === "staff" && !ctx.reason && from !== "DRAFT") {
    return { allowed: false, code: "REASON_REQUIRED", message: "Staff transitions require a written reason." };
  }
  const guard = rule.guard?.(ctx);
  if (guard && !guard.ok) {
    return { allowed: false, code: guard.code, message: guard.message };
  }
  return { allowed: true, from, to };
}

/** Legal next stages for the desk UI. Terminal system-only transitions are hidden. */
export function nextStages(from: Stage, actor: ActorType): Stage[] {
  const row = TRANSITIONS[from];
  return (Object.keys(row) as Stage[]).filter((to) => row[to]?.actors.includes(actor));
}

/** Stage order used by the admin stepper. Terminal branches are excluded. */
export const HAPPY_PATH: readonly Stage[] = [
  "SUBMITTED",
  "TRIAGE",
  "NEEDS_INFO",
  "UNDER_REVIEW",
  "QUALIFIED",
  "SAMPLING",
  "COSTING",
  "COMMITTED",
  "IN_PRODUCTION",
  "COMPLETED",
];

/** SLA windows in business hours. Mirrors `sla_policies` seed and docs/03. */
export const SLA_BUSINESS_HOURS = {
  SUBMITTED: 8,
  NEEDS_INFO: 8,
  UNDER_REVIEW: 16,
} as const;
