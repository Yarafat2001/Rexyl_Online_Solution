/**
 * Reference implementation of the brief state machine.
 *
 * The API, the admin desk and tests must import this module. No other copy of these
 * rules is allowed: duplicated transition logic is how briefs end up in impossible states.
 *
 * Pure TypeScript, no dependencies, no I/O.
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
  /** Human-readable description used in the admin UI and in guard errors. */
  description: string;
  guard?: (ctx: BriefContext) => { ok: true } | { ok: false; code: string; message: string };
};

const allow = () => ({ ok: true }) as const;
const deny = (code: string, message: string) => ({ ok: false, code, message }) as const;

const requireComplete = (ctx: BriefContext) =>
  ctx.completenessScore >= 80
    ? allow()
    : deny(
        "COMPLETENESS_BELOW_THRESHOLD",
        `Completeness score ${ctx.completenessScore} is below the required 80.`,
      );

const requireOwner = (ctx: BriefContext) =>
  ctx.ownerAssigned ? allow() : deny("OWNER_REQUIRED", "Assign an owner before advancing.");

const requireDecision = (ctx: BriefContext) =>
  ctx.decisionRecorded ? allow() : deny("DECISION_REQUIRED", "Record a qualification decision.");

const requireConsent = (ctx: BriefContext) =>
  ctx.consentGranted ? allow() : deny("CONSENT_REQUIRED", "The buyer has not granted consent.");

const requireCleanFiles = (ctx: BriefContext) =>
  ctx.attachmentsClean ? allow() : deny("ATTACHMENTS_NOT_CLEAN", "Files are still being scanned.");

/**
 * Allowed transitions. A missing key means "not allowed".
 * Buyer-triggered transitions never carry a staff reason; staff/system ones must.
 */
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
        return requireComplete(ctx);
      },
    },
    ABANDONED: {
      actors: ["system"],
      description: "No activity for 30 days.",
    },
  },

  SUBMITTED: {
    TRIAGE: {
      actors: ["system"],
      description: "Automatic completeness and spam assessment.",
    },
    WITHDRAWN: {
      actors: ["buyer"],
      description: "Buyer withdraws before review.",
    },
  },

  TRIAGE: {
    NEEDS_INFO: {
      actors: ["system", "staff"],
      description: "Required information is missing.",
    },
    UNDER_REVIEW: {
      actors: ["system", "staff"],
      description: "Brief is complete and queued for qualification.",
      guard: requireOwner,
    },
    SPAM_REJECTED: {
      actors: ["system", "staff"],
      description: "Automated or manual spam rejection.",
    },
  },

  NEEDS_INFO: {
    UNDER_REVIEW: {
      actors: ["buyer", "staff"],
      description: "Buyer replied or the owner supplied the missing details.",
    },
    WITHDRAWN: {
      actors: ["buyer"],
      description: "Buyer withdraws while information is outstanding.",
    },
  },

  UNDER_REVIEW: {
    NEEDS_INFO: {
      actors: ["staff"],
      description: "Owner requests specific missing details.",
    },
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
    WITHDRAWN: {
      actors: ["buyer"],
      description: "Buyer withdraws during review.",
    },
  },

  QUALIFIED: {
    SAMPLING: {
      actors: ["staff"],
      description: "Sampling plan agreed in writing.",
    },
    DECLINED: {
      actors: ["staff"],
      description: "Requirement cannot proceed after qualification.",
      guard: (ctx) =>
        ctx.declineReason
          ? allow()
          : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: {
      actors: ["buyer"],
      description: "Buyer withdraws before sampling.",
    },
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
        ctx.declineReason
          ? allow()
          : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: {
      actors: ["buyer"],
      description: "Buyer withdraws during sampling.",
    },
  },

  COSTING: {
    COMMITTED: {
      actors: ["staff"],
      description: "Terms accepted and recorded.",
      guard: (ctx) =>
        ctx.termsAccepted
          ? allow()
          : deny("TERMS_NOT_ACCEPTED", "Record acceptance of terms before committing."),
    },
    DECLINED: {
      actors: ["staff", "buyer"],
      description: "Commercial terms not agreed.",
      guard: (ctx) =>
        ctx.declineReason
          ? allow()
          : deny("DECLINE_REASON_REQUIRED", "A decline reason category is required."),
    },
    WITHDRAWN: {
      actors: ["buyer"],
      description: "Buyer withdraws before the order is committed.",
    },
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
    COMPLETED: {
      actors: ["staff"],
      description: "Shipped with final QC and documents recorded.",
    },
  },

  COMPLETED: {
    ARCHIVED: { actors: ["system"], description: "Retention period elapsed." },
  },
  DECLINED: {
    ARCHIVED: { actors: ["system"], description: "Retention period elapsed." },
  },
  WITHDRAWN: {
    ARCHIVED: { actors: ["system"], description: "Retention period elapsed." },
  },
  ABANDONED: {
    ARCHIVED: { actors: ["system"], description: "Retention period elapsed." },
  },
  SPAM_REJECTED: {
    ARCHIVED: { actors: ["system"], description: "Retention period elapsed." },
  },
  ARCHIVED: {},
};

export type TransitionResult =
  | { allowed: true; from: Stage; to: Stage }
  | { allowed: false; code: string; message: string };

/**
 * Single entry point for every transition. The API calls this inside the submit or
 * transition transaction; the admin UI calls it to disable impossible actions.
 */
export function canTransition(
  from: Stage,
  to: Stage,
  actor: ActorType,
  ctx: BriefContext,
): TransitionResult {
  const rule = TRANSITIONS[from]?.[to];

  if (!rule) {
    return {
      allowed: false,
      code: "TRANSITION_NOT_ALLOWED",
      message: `Cannot move from ${from} to ${to}.`,
    };
  }

  if (!rule.actors.includes(actor)) {
    return {
      allowed: false,
      code: "ACTOR_NOT_PERMITTED",
      message: `A ${actor} cannot perform ${from} → ${to}.`,
    };
  }

  if ((actor === "staff" || actor === "system") && !ctx.reason && from !== "DRAFT") {
    // Submit/triage/system timers pass a reason; this protects manual staff actions.
    if (actor === "staff") {
      return {
        allowed: false,
        code: "REASON_REQUIRED",
        message: "Staff transitions require a written reason.",
      };
    }
  }

  const guard = rule.guard?.(ctx);
  if (guard && !guard.ok) {
    return { allowed: false, code: guard.code, message: guard.message };
  }

  return { allowed: true, from, to };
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

/**
 * SLA windows in business hours, measured from the event that starts the clock.
 * Values must match docs/03 §3 and be configurable per environment.
 */
export const SLA_BUSINESS_HOURS = {
  /** Human review after submission. */
  SUBMITTED: 8,
  /** Response after a missing-information request. */
  NEEDS_INFO: 8,
  /** Qualification decision after a complete brief. */
  UNDER_REVIEW: 16,
} as const;
