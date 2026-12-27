/**
 * Brief payload, validation and completeness.
 *
 * The payload is what the buyer can express before Rexyl quotes anything. It
 * carries no price, MOQ, lead time or certification claim — `targetPrice` is a
 * buyer's own note, never a Rexyl commitment.
 */

import { z } from "zod";

export const CATEGORIES = ["KNITS", "WOVEN", "DENIM", "SWEATERS", "OTHER"] as const;
export const CATEGORY_LABELS: Readonly<Record<(typeof CATEGORIES)[number], string>> = {
  KNITS: "Knits",
  WOVEN: "Woven",
  DENIM: "Denim",
  SWEATERS: "Sweaters",
  OTHER: "Other / not sure",
};

export const QUANTITY_BANDS = ["UNDER_1000", "1000_5000", "5000_10000", "10000_25000", "OVER_25000"] as const;
export const QUANTITY_LABELS: Readonly<Record<(typeof QUANTITY_BANDS)[number], string>> = {
  UNDER_1000: "Under 1,000 pieces",
  "1000_5000": "1,000 – 5,000 pieces",
  "5000_10000": "5,000 – 10,000 pieces",
  "10000_25000": "10,000 – 25,000 pieces",
  OVER_25000: "Over 25,000 pieces",
};

export const TIMELINES = ["URGENT", "STANDARD", "FLEXIBLE"] as const;
export const TIMELINE_LABELS: Readonly<Record<(typeof TIMELINES)[number], string>> = {
  URGENT: "Within 4–6 weeks",
  STANDARD: "6–12 weeks",
  FLEXIBLE: "Flexible / planning ahead",
};

export const FABRIC_SOURCING = ["BUYER", "REXYL", "UNDECIDED"] as const;
export const FABRIC_LABELS: Readonly<Record<(typeof FABRIC_SOURCING)[number], string>> = {
  BUYER: "Buyer supplies fabric",
  REXYL: "Rexyl coordinates fabric",
  UNDECIDED: "Not decided yet",
};

export const BUYER_TYPES = [
  "APPAREL_BRAND",
  "FASHION_RETAILER",
  "IMPORTER",
  "WHOLESALER",
  "SOURCING_COMPANY",
  "PROMOTIONAL_BUYER",
  "OTHER",
] as const;

export const BUYER_TYPE_LABELS: Readonly<Record<(typeof BUYER_TYPES)[number], string>> = {
  APPAREL_BRAND: "Apparel brand",
  FASHION_RETAILER: "Fashion retailer",
  IMPORTER: "Importer",
  WHOLESALER: "Wholesaler",
  SOURCING_COMPANY: "Sourcing company",
  PROMOTIONAL_BUYER: "Promotional / corporate buyer",
  OTHER: "Other",
};

const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a two-letter country code.");

export const requirementsSchema = z.object({
  category: z.enum(CATEGORIES).optional(),
  categories: z.array(z.string().trim().min(1).max(120)).max(40).optional(),
  buyerType: z.enum(BUYER_TYPES).optional(),
  quantityBand: z.enum(QUANTITY_BANDS).optional(),
  destinationCountry: countryCode.optional(),
  timeline: z.enum(TIMELINES).optional(),
  fabricSourcing: z.enum(FABRIC_SOURCING).optional(),
  techPackReady: z.boolean().optional(),
  sampleRequired: z.boolean().optional(),
  targetPrice: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(4000).optional(),
}).superRefine((value, ctx) => {
  // A description, when provided, must be useful. Empty drafts stay valid.
  if (value.notes !== undefined && value.notes.length > 0 && value.notes.length < 20) {
    ctx.addIssue({
      code: "custom",
      path: ["notes"],
      message: "Please describe the product in at least 20 characters.",
    });
  }
});

export type Requirements = z.infer<typeof requirementsSchema>;

export const contactSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your name.").max(120),
  email: z.email("Enter a valid email address.").max(254),
  phone: z.string().trim().max(40).optional(),
  roleTitle: z.string().trim().max(120).optional(),
});

export const companySchema = z.object({
  name: z.string().trim().min(2, "Please enter your company name.").max(200),
  website: z.string().trim().max(253).optional(),
  countryCode: countryCode.optional(),
});

/**
 * Consent is captured at *submission*, not at draft creation. A draft is a
 * buyer's private working copy; recording consent to process it before they
 * press submit would make the record misleading.
 */
export const consentSchema = z.object({
  privacy: z.literal(true, { message: "Privacy consent is required to submit." }),
  marketing: z.boolean().optional(),
});

export const draftCreateSchema = z.object({
  contact: contactSchema,
  company: companySchema,
  requirements: requirementsSchema.default({}),
  marketingConsent: z.boolean().optional(),
  source: z.string().trim().max(200).optional(),
  campaign: z
    .object({
      utmSource: z.string().trim().max(120).optional(),
      utmMedium: z.string().trim().max(120).optional(),
      utmCampaign: z.string().trim().max(160).optional(),
    })
    .optional(),
});

export type DraftCreateInput = z.infer<typeof draftCreateSchema>;

export const draftPatchSchema = z.object({
  requirements: requirementsSchema,
  company: companySchema.partial().optional(),
  contact: contactSchema.partial().optional(),
  consent: z.object({ marketing: z.boolean().optional() }).optional(),
});

export const submitSchema = z.object({
  confirm: z.literal(true),
  privacyConsent: z.literal(true, { message: "Privacy consent is required to submit." }),
  marketingConsent: z.boolean().optional(),
});

export const DECLINE_REASON_CODES = [
  "CAPABILITY_MISMATCH",
  "QUANTITY_TOO_LOW",
  "QUANTITY_TOO_HIGH",
  "MARKET_NOT_SERVED",
  "TIMELINE_INFEASIBLE",
  "COMPLIANCE_GAP",
  "COMMERCIAL_DISAGREEMENT",
  "BUYER_UNRESPONSIVE",
  "BUYER_WITHDREW",
  "SPAM",
  "OTHER",
] as const;

export const transitionSchema = z.object({
  to: z.enum([
    "SUBMITTED", "TRIAGE", "NEEDS_INFO", "UNDER_REVIEW", "QUALIFIED", "SAMPLING",
    "COSTING", "COMMITTED", "IN_PRODUCTION", "COMPLETED", "DECLINED", "WITHDRAWN",
    "ABANDONED", "SPAM_REJECTED", "ARCHIVED",
  ]),
  reason: z.string().trim().min(3, "A written reason is required.").max(500),
  decision: z.enum(["PROCEED", "DECLINE"]).optional(),
  declineReason: z.enum(DECLINE_REASON_CODES).optional(),
  sampleApproved: z.boolean().optional(),
  termsAccepted: z.boolean().optional(),
  productionStarted: z.boolean().optional(),
});

export const assignSchema = z.object({
  ownerId: z.uuid(),
  reason: z.string().trim().min(3).max(500),
});

export const activitySchema = z
  .object({
    briefId: z.uuid().optional(),
    companyId: z.uuid().optional(),
    contactId: z.uuid().optional(),
    type: z.enum(["CALL", "EMAIL", "MEETING", "NOTE", "WHATSAPP", "LINKEDIN", "SAMPLE"]),
    direction: z.enum(["INBOUND", "OUTBOUND", "INTERNAL"]).default("INTERNAL"),
    visibility: z.enum(["TEAM", "PRIVATE"]).default("TEAM"),
    subject: z.string().trim().max(200).optional(),
    body: z.string().trim().max(20000).optional(),
    occurredAt: z.iso.datetime().optional(),
    durationMinutes: z.number().int().min(0).max(1440).optional(),
  })
  .refine((v) => Boolean(v.briefId || v.companyId || v.contactId), {
    message: "An activity must belong to a brief, company or contact.",
    path: ["briefId"],
  });

export const taskCreateSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(5000).optional(),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
    briefId: z.uuid().optional(),
    companyId: z.uuid().optional(),
    contactId: z.uuid().optional(),
    assigneeId: z.uuid().optional(),
    dueAt: z.iso.datetime().optional(),
  })
  .refine((v) => Boolean(v.briefId || v.companyId || v.contactId), {
    message: "A task must belong to a brief, company or contact.",
    path: ["briefId"],
  });

export const taskUpdateSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "DONE", "CANCELLED"]).optional(),
  assigneeId: z.uuid().nullable().optional(),
  dueAt: z.iso.datetime().nullable().optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
});

export const companyCreateSchema = z.object({
  name: z.string().trim().min(2).max(200),
  countryCode,
  website: z.string().trim().max(253).optional(),
  industry: z.string().trim().max(120).optional(),
});

export const contactCreateSchema = z.object({
  companyId: z.uuid().optional(),
  fullName: z.string().trim().min(2).max(200),
  email: z.email().max(254),
  phone: z.string().trim().max(40).optional(),
  roleTitle: z.string().trim().max(120).optional(),
});

export const assistantQuerySchema = z.object({
  question: z.string().trim().min(3, "Ask a question.").max(600),
  sessionId: z.uuid().optional(),
  source: z
    .enum([
      "homepage_section",
      "header_link",
      "footer_link",
      "brief_help",
      "category_page",
      "global_widget",
      "floating_movable_widget",
    ])
    .default("homepage_section"),
  category: z.enum(["KNITS", "WOVEN", "DENIM", "SWEATERS", "OTHER"]).optional(),
  categorySlug: z
    .enum(["knits", "woven", "denim", "sweaters", "workwear", "terry-towels", "organic-cotton", "fair-trade"])
    .optional(),
});

export const briefEditSchema = z.object({
  requirements: requirementsSchema,
  changeReason: z.string().trim().min(3, "Provide a short reason for the revision.").max(500),
});

export const companyUpdateSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  countryCode: countryCode.optional(),
  website: z.string().trim().max(253).optional(),
  industry: z.string().trim().max(120).optional(),
  ownerId: z.uuid().nullable().optional(),
});

export const contactUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(200).optional(),
  email: z.email().max(254).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  roleTitle: z.string().trim().max(120).nullable().optional(),
  isPrimary: z.boolean().optional(),
});

export const ANALYTICS_EVENTS = [
  "page_view",
  "product_category_view",
  "inquiry_form_start",
  "inquiry_form_submit",
  "ai_assistant_open",
] as const;

export const analyticsEventSchema = z.object({
  event: z.enum(ANALYTICS_EVENTS),
  path: z.string().trim().max(240).optional(),
  category: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
});

export const staffCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the staff member's full name.").max(120),
  email: z.email("Enter a valid @rexyl.net or work email.").max(254),
  role: z.enum(["MD", "ADMIN"]),
  password: z.string().min(10, "Initial password must be at least 10 characters.").max(128),
});

export const staffUpdateSchema = z.object({
  role: z.enum(["MD", "ADMIN"]).optional(),
  isActive: z.boolean().optional(),
});

export const staffInviteSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the staff member's full name.").max(120),
  email: z.email("Enter a valid work email address.").max(254),
  role: z.enum(["MD", "ADMIN"]),
});

export const invitationAcceptSchema = z
  .object({
    password: z.string().min(10, "Password must be at least 10 characters.").max(128),
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const kbSourceSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{1,60}$/, "Use lowercase letters, numbers, or hyphens for the slug."),
  title: z.string().trim().min(3, "Enter a clear source title.").max(160),
  category: z.enum(["company", "categories", "materials", "markets", "process", "contact", "faq"]),
  body: z.string().trim().min(10, "Provide at least 10 characters of approved factual copy.").max(20000),
  status: z.enum(["DRAFT", "APPROVED", "RETIRED"]),
});

/* --------------------------------------------------------------- completeness */

const WEIGHTS = {
  category: 12,
  quantityBand: 12,
  destinationCountry: 8,
  timeline: 8,
  fabricSourcing: 6,
  techPackReady: 6,
  sampleRequired: 4,
  note: 4,
  companyName: 12,
  companyCountry: 8,
  contactName: 8,
  contactEmail: 12,
} as const;

export type CompletenessInput = {
  requirements: Requirements;
  company: { name?: string | null; countryCode?: string | null };
  contact: { fullName?: string | null; email?: string | null };
};

/**
 * Deterministic 0–100 score. All core requirement fields present yields >= 50,
 * which is what submission needs; a complete brief yields 100 for qualification.
 */
export function scoreBrief(input: CompletenessInput): number {
  const r = input.requirements;
  let score = 0;
  if (r.category || (r.categories && r.categories.length > 0)) score += WEIGHTS.category;
  if (r.quantityBand) score += WEIGHTS.quantityBand;
  if (r.destinationCountry) score += WEIGHTS.destinationCountry;
  if (r.timeline) score += WEIGHTS.timeline;
  if (r.fabricSourcing) score += WEIGHTS.fabricSourcing;
  if (typeof r.techPackReady === "boolean") score += WEIGHTS.techPackReady;
  if (typeof r.sampleRequired === "boolean") score += WEIGHTS.sampleRequired;
  if (r.notes || r.targetPrice) score += WEIGHTS.note;
  if (input.company.name && input.company.name.trim().length >= 2) score += WEIGHTS.companyName;
  if (input.company.countryCode) score += WEIGHTS.companyCountry;
  if (input.contact.fullName && input.contact.fullName.trim().length >= 2) score += WEIGHTS.contactName;
  if (input.contact.email && input.contact.email.includes("@")) score += WEIGHTS.contactEmail;
  return Math.max(0, Math.min(100, score));
}

/** Human-readable missing items for the wizard and the desk. */
export function missingItems(input: CompletenessInput): string[] {
  const r = input.requirements;
  const missing: string[] = [];
  if (!r.category && (!r.categories || r.categories.length === 0)) missing.push("Product category");
  if (!r.quantityBand) missing.push("Quantity band");
  if (!r.destinationCountry) missing.push("Destination country");
  if (!r.timeline) missing.push("Timeline");
  if (!r.fabricSourcing) missing.push("Fabric sourcing");
  if (!input.company.name) missing.push("Company name");
  if (!input.contact.fullName) missing.push("Contact name");
  if (!input.contact.email) missing.push("Contact email");
  return missing;
}
