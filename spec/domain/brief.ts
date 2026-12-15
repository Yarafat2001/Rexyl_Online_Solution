/**
 * Reference domain schema for the Rexyl sourcing brief.
 *
 * This file is the single source of truth for validation. The API imports it on the
 * server and the wizard imports it on the client. Do not duplicate these rules.
 *
 * Dependency: zod (v3+). This is a specification artefact, not a runnable package.
 */

import { z } from "zod";

/* ------------------------------------------------------------------ enums */

export const BUYER_TYPES = [
  "apparel_brand",
  "fashion_retailer",
  "importer",
  "wholesaler",
  "sourcing_company",
  "promotional_buyer",
  "other",
] as const;

export const CATEGORIES = [
  "knits",
  "woven",
  "denim",
  "sweaters",
  "workwear",
  "other",
] as const;

export const MATERIALS_NEEDS = [
  "imported_fabrics",
  "imported_raw_materials",
  "both",
  "not_sure",
] as const;

export const QUANTITY_BANDS = [
  "under_1000",
  "1000_5000",
  "5000_20000",
  "20000_plus",
  "not_sure",
] as const;

export const TIMELINE_BANDS = [
  "within_3_months",
  "3_6_months",
  "6_plus_months",
  "flexible",
] as const;

export const TECH_PACK_STATUSES = ["yes_tech_pack", "reference_only", "not_yet"] as const;

export const CONSENT_TYPES = ["privacy", "marketing"] as const;

/* ------------------------------------------------------------------ helpers */

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} is required`)
    .max(max, `${label} is too long`);

const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid business email")
  .max(254);

const countryCode = z
  .string()
  .trim()
  .length(2, "Use a two-letter country code")
  .regex(/^[A-Z]{2}$/, "Use a two-letter country code");

/* ------------------------------------------------------------------ schemas */

/** Contact and company facts captured in step 1. */
export const contactSchema = z.object({
  fullName: trimmed(2, 120, "Full name"),
  email,
  companyName: trimmed(2, 160, "Company name"),
  countryCode,
  buyerType: z.enum(BUYER_TYPES),
  primaryMarket: trimmed(2, 80, "Primary market"),
  roleTitle: z.string().trim().max(120).optional(),
});

/** The structured requirement captured in steps 2–4. */
export const requirementsSchema = z.object({
  category: z.enum(CATEGORIES),
  /** Free text or reference. Minimum length keeps "shirt" from qualifying as a brief. */
  description: trimmed(20, 4000, "Product description"),
  materialsNeed: z.enum(MATERIALS_NEEDS),
  quantityBand: z.enum(QUANTITY_BANDS),
  quantityEstimate: z.number().int().positive().max(100_000_000).optional(),
  timelineBand: z.enum(TIMELINE_BANDS),
  techPackStatus: z.enum(TECH_PACK_STATUSES),
  destinationCountry: countryCode,
  /** Required when category is workwear; validated below. */
  complianceStandards: z.array(z.string().trim().min(2).max(80)).max(12).default([]),
  notes: z.string().trim().max(4000).optional(),
});

/**
 * Conditional rule: workwear briefs must name the standards the garment has to meet.
 * This is the only category with a mandatory compliance field.
 */
export const requirementsWithConditionals = requirementsSchema.superRefine((value, ctx) => {
  if (value.category === "workwear" && value.complianceStandards.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["complianceStandards"],
      message: "Select at least one standard for workwear",
    });
  }
  if (value.quantityBand !== "not_sure" && value.quantityEstimate === undefined) {
    // Allowed: a band is sufficient. This branch documents intent, not an error.
  }
});

/** Full payload accepted by create/autosave. Steps may be partial while drafting. */
export const briefDraftSchema = z.object({
  contact: contactSchema.partial().optional(),
  requirements: requirementsSchema.partial().optional(),
});

export const submitSchema = z.object({
  consent: z.object({
    type: z.enum(CONSENT_TYPES),
    textVersion: z.string().trim().min(1).max(32),
    granted: z.literal(true),
  }),
  turnstileToken: z.string().trim().min(1),
});

/** Admin-only transition payload. */
export const transitionSchema = z.object({
  to: z.string().trim().min(1),
  reason: z.string().trim().min(10).max(1000),
  decision: z.enum(["PROCEED", "NEEDS_INFO", "DECLINE"]).optional(),
  declineReason: z
    .enum(["capability", "quantity", "market", "timing", "compliance", "commercial", "other"])
    .optional(),
});

/* ------------------------------------------------------------------ completeness */

export const FIELD_WEIGHTS = {
  contact: 20,
  buyerType: 5,
  primaryMarket: 5,
  category: 10,
  description: 10,
  quantityBand: 10,
  timelineBand: 5,
  techPackStatus: 5,
  materialsNeed: 10,
  workwearCompliance: 10,
  attachments: 5,
  notes: 5,
} as const;

export type CompletenessInput = {
  contact?: Partial<z.infer<typeof contactSchema>>;
  requirements?: Partial<z.infer<typeof requirementsSchema>>;
  attachmentCount?: number;
};

export type CompletenessResult = {
  score: number;
  missing: string[];
  /** Submission blockers, as opposed to optional score contributors. */
  blockers: string[];
};

/**
 * Deterministic, explainable completeness. Never returns a price or lead time.
 * A score of 80 is the minimum for the desk to consider a brief complete; blockers
 * always prevent submission regardless of score.
 */
export function computeCompleteness(input: CompletenessInput): CompletenessResult {
  const { contact = {}, requirements = {}, attachmentCount = 0 } = input;
  let score = 0;
  const missing: string[] = [];
  const blockers: string[] = [];

  const has = (value: unknown) =>
    value !== undefined && value !== null && String(value).trim().length > 0;

  if (has(contact.fullName) && has(contact.email) && has(contact.companyName) && has(contact.countryCode)) {
    score += FIELD_WEIGHTS.contact;
  } else {
    missing.push("contact");
    blockers.push("contact");
  }

  if (has(contact.buyerType)) score += FIELD_WEIGHTS.buyerType;
  else {
    missing.push("buyerType");
    blockers.push("buyerType");
  }

  if (has(contact.primaryMarket)) score += FIELD_WEIGHTS.primaryMarket;
  else {
    missing.push("primaryMarket");
    blockers.push("primaryMarket");
  }

  if (has(requirements.category)) score += FIELD_WEIGHTS.category;
  else {
    missing.push("category");
    blockers.push("category");
  }

  if (has(requirements.description) && (requirements.description?.length ?? 0) >= 20) {
    score += FIELD_WEIGHTS.description;
  } else {
    missing.push("description");
    blockers.push("description");
  }

  if (has(requirements.quantityBand)) score += FIELD_WEIGHTS.quantityBand;
  else {
    missing.push("quantityBand");
    blockers.push("quantityBand");
  }

  if (has(requirements.timelineBand)) score += FIELD_WEIGHTS.timelineBand;
  else {
    missing.push("timelineBand");
    blockers.push("timelineBand");
  }

  if (has(requirements.techPackStatus)) score += FIELD_WEIGHTS.techPackStatus;
  else {
    missing.push("techPackStatus");
    blockers.push("techPackStatus");
  }

  if (has(requirements.materialsNeed)) score += FIELD_WEIGHTS.materialsNeed;
  else {
    missing.push("materialsNeed");
    blockers.push("materialsNeed");
  }

  if (requirements.category === "workwear") {
    if ((requirements.complianceStandards?.length ?? 0) > 0) {
      score += FIELD_WEIGHTS.workwearCompliance;
    } else {
      missing.push("complianceStandards");
      blockers.push("complianceStandards");
    }
  }

  if (attachmentCount > 0) score += FIELD_WEIGHTS.attachments;
  if (has(requirements.notes)) score += FIELD_WEIGHTS.notes;

  return { score: Math.min(100, score), missing, blockers };
}

/* ------------------------------------------------------------------ types */

export type Contact = z.infer<typeof contactSchema>;
export type Requirements = z.infer<typeof requirementsSchema>;
export type BriefDraft = z.infer<typeof briefDraftSchema>;
export type SubmitPayload = z.infer<typeof submitSchema>;
export type TransitionPayload = z.infer<typeof transitionSchema>;
