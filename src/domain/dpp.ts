import { z } from "zod";
import type {
  DppLifecycleEvent,
  DppPassportDetail,
  DppPassportSection,
  DppVerificationStatus,
} from "@/lib/types";

export const DPP_SCHEMA_VERSION = "eu-espr-textile-draft-v1";

export class DppError extends Error {
  readonly code: "NOT_FOUND" | "CONFLICT" | "INVALID_REFERENCE" | "INVALID_STATE";
  readonly status: 404 | 409 | 422;

  constructor(
    code: "NOT_FOUND" | "CONFLICT" | "INVALID_REFERENCE" | "INVALID_STATE",
    status: 404 | 409 | 422,
    message: string,
  ) {
    super(message);
    this.name = "DppError";
    this.code = code;
    this.status = status;
  }
}

export const DPP_VERIFICATION_STATUSES = [
  "unknown",
  "pending_verification",
  "verified",
  "expired",
  "revoked",
] as const satisfies readonly DppVerificationStatus[];

export const DPP_PASSPORT_SECTIONS = [
  "identity",
  "materials",
  "traceability",
  "sustainability",
  "use_circularity",
] as const satisfies readonly DppPassportSection[];

function gtinCheckDigitValid(value: string): boolean {
  if (!/^\d{8}(\d{4,6})?$/.test(value)) return false;
  const body = value.slice(0, -1);
  const checkDigit = Number(value.at(-1));
  let sum = 0;
  for (let index = body.length - 1, position = 0; index >= 0; index -= 1, position += 1) {
    sum += Number(body[index]) * (position % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === checkDigit;
}

export const gtin14Schema = z
  .string()
  .trim()
  .regex(/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/, "Enter a valid GTIN-8, GTIN-12, GTIN-13, or GTIN-14.")
  .refine(gtinCheckDigitValid, "The GTIN check digit is invalid.")
  .transform((value) => value.padStart(14, "0"));

export const batchLotSchema = z.string().trim().min(1).max(100).refine(
  (value) => !/[\/?#]/.test(value),
  "Batch/lot must not contain URL path or query separators.",
);

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((value) => value || undefined);
const countryCodeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/);

export const newDppPartySchema = z.object({
  partyKind: z.enum(["BRAND", "SUPPLIER", "MANUFACTURER", "OTHER"]),
  name: z.string().trim().min(1).max(200),
  companyId: z.uuid().optional(),
  externalReference: optionalText(200),
  countryCode: countryCodeSchema.optional(),
});

export const newDppFacilitySchema = z.object({
  partyId: z.uuid(),
  facilityCode: optionalText(100),
  name: z.string().trim().min(1).max(200),
  countryCode: countryCodeSchema.optional(),
  externalReference: optionalText(200),
});

export const newDppProductSchema = z.object({
  gtin: gtin14Schema,
  sku: optionalText(100),
  styleCode: optionalText(100),
  productName: optionalText(200),
  responsiblePartyId: z.uuid(),
});

export const newDppPassportSchema = z.object({
  productId: z.uuid(),
  batchLot: batchLotSchema,
  orderId: z.uuid().optional(),
  briefId: z.uuid().optional(),
  productionDate: z.iso.date().optional(),
  fabricWeightGsm: z.number().positive().max(10000).optional(),
});

export const newDppMaterialSchema = z.object({
  materialName: z.string().trim().min(1).max(160),
  fibreName: z.string().trim().min(1).max(160),
  percentage: z.number().gt(0).lte(100),
  sourceReference: optionalText(500),
});

export const newDppTraceabilitySchema = z.object({
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  stage: z.enum(["MATERIAL_ORIGIN", "MANUFACTURING", "ASSEMBLY", "OTHER"]),
  partyId: z.uuid().optional(),
  facilityId: z.uuid().optional(),
  countryCode: countryCodeSchema.optional(),
  publicVisible: z.boolean().default(false),
  sourceReference: optionalText(500),
}).refine((value) => Boolean(value.partyId || value.facilityId || value.countryCode), {
  message: "Provide at least a party, facility, or country.",
});

export const dppUseGuidanceSchema = z.object({
  careInstructions: optionalText(4000),
  repairabilityGuidance: optionalText(4000),
  endOfLifeInstructions: optionalText(4000),
  sourceReference: optionalText(500),
}).refine(
  (value) => Boolean(value.careInstructions || value.repairabilityGuidance || value.endOfLifeInstructions),
  { message: "Provide at least one use or circularity instruction." },
);

export const newDppCertificateSchema = z.object({
  partyId: z.uuid().optional(),
  certificateType: z.string().trim().min(1).max(120),
  issuer: optionalText(200),
  reference: optionalText(200),
  scope: optionalText(2000),
  validFrom: z.iso.date().optional(),
  validUntil: z.iso.date().optional(),
  evidenceUrl: z.url().refine((value) => /^https?:\/\//i.test(value)).optional(),
  documentId: z.uuid().optional(),
  sha256Hash: z.string().regex(/^[0-9a-fA-F]{64}$/).optional(),
  publicVisible: z.boolean().default(false),
});

export const newDppLifecycleEventSchema = z.object({
  eventType: z.enum(["DYED", "SEWN", "QC_PASSED", "SHIPPED", "REPAIRED", "RECYCLED"]),
  occurredAt: z.iso.datetime(),
  partyId: z.uuid().optional(),
  facilityId: z.uuid().optional(),
  details: z.record(z.string(), z.unknown()).default({}),
  sourceReference: optionalText(500),
});

export const dppVerificationSchema = z.object({
  section: z.enum(DPP_PASSPORT_SECTIONS),
  status: z.enum(DPP_VERIFICATION_STATUSES),
  reason: z.string().trim().min(5).max(1000),
});

export const updateDppPassportSchema = z.object({
  productionDate: z.iso.date().nullable().optional(),
  fabricWeightGsm: z.number().positive().max(10000).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export function canonicalDppUri(gtin: string, batchLot: string, domain: string): string {
  const normalizedGtin = gtin14Schema.parse(gtin);
  const normalizedLot = batchLotSchema.parse(batchLot);
  const normalizedDomain = normalizeResolverDomain(domain);
  return `https://${normalizedDomain}/01/${normalizedGtin}/10/${encodeURIComponent(normalizedLot)}`;
}

export function normalizeResolverDomain(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || /[/?#@]/.test(trimmed)) throw new Error("DPP resolver domain must be a hostname, not a URL or path.");
  let parsed: URL;
  try {
    parsed = new URL(`https://${trimmed}`);
  } catch {
    throw new Error("DPP resolver domain is invalid.");
  }
  if (!parsed.hostname || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("DPP resolver domain must be a hostname, not a URL or path.");
  }
  return parsed.host.toLowerCase();
}

export function dppSectionStatus(
  passport: Pick<
    DppPassportDetail,
    "identityStatus" | "materialsStatus" | "traceabilityStatus" | "sustainabilityStatus" | "useCircularityStatus"
  >,
  section: DppPassportSection,
): DppVerificationStatus {
  switch (section) {
    case "identity":
      return passport.identityStatus;
    case "materials":
      return passport.materialsStatus;
    case "traceability":
      return passport.traceabilityStatus;
    case "sustainability":
      return passport.sustainabilityStatus;
    case "use_circularity":
      return passport.useCircularityStatus;
  }
}

export function publicDppProjection(
  passport: DppPassportDetail,
  canonicalUri?: string,
) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    ...(canonicalUri ? { "@id": canonicalUri, identifier: canonicalUri } : {}),
    schema_version: passport.schemaVersion,
    gtin14: passport.product.gtin,
    sku: passport.product.sku,
    model: passport.product.styleCode,
    name: passport.product.productName,
    productionDate: passport.productionDate,
    batchLot: passport.batchLot,
    fabricWeightGsm: passport.fabricWeightGsm,
    verification_status: passport.verificationStatus,
    sections: {
      identity: passport.identityStatus,
      materials: passport.materialsStatus,
      traceability: passport.traceabilityStatus,
      sustainability: passport.sustainabilityStatus,
      use_circularity: passport.useCircularityStatus,
    },
    materials: passport.materials.map((material) => ({
      material: material.materialName,
      fibre: material.fibreName,
      percentage: material.percentage,
      verification_status: material.verificationStatus,
    })),
    origin: passport.traceability
      .filter((record) => record.publicVisible && record.countryCode)
      .map((record) => ({
        stage: record.stage,
        countryCode: record.countryCode,
        verification_status: record.verificationStatus,
      })),
    useAndCircularity: passport.useGuidance
      ? {
          careInstructions: passport.useGuidance.careInstructions,
          repairabilityGuidance: passport.useGuidance.repairabilityGuidance,
          endOfLifeInstructions: passport.useGuidance.endOfLifeInstructions,
          verification_status: passport.useGuidance.verificationStatus,
        }
      : {
          careInstructions: null,
          repairabilityGuidance: null,
          endOfLifeInstructions: null,
          verification_status: "unknown" satisfies DppVerificationStatus,
        },
    certificates: passport.certificates
      .filter((certificate) => certificate.publicVisible)
      .map((certificate) => ({
        certificateType: certificate.certificateType,
        issuer: certificate.issuer,
        reference: certificate.reference,
        verification_status: certificate.verificationStatus,
        validFrom: certificate.validFrom,
        validUntil: certificate.validUntil,
      })),
    lifecycleEvents: publicLifecycleEvents(passport.lifecycleEvents),
  };
}

function publicLifecycleEvents(events: DppLifecycleEvent[]) {
  return events.map((event) => ({
    eventType: event.eventType,
    occurredAt: event.occurredAt,
  }));
}
