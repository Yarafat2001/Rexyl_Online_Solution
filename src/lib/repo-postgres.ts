import { randomUUID } from "node:crypto";
import postgres from "postgres";
import type {
  Activity,
  AnalyticsSummary,
  AuditLogEntry,
  BootstrapState,
  Brief,
  BriefEvent,
  BriefFilter,
  BriefMessage,
  BriefVersion,
  Company,
  CompanySummary,
  Contact,
  CustomerMembership,
  CustomerRole,
  CustomerStatus,
  CustomerUser,
  DashboardStats,
  DeskQueueRow,
  DppCertificate,
  DppFacility,
  DppLifecycleEvent,
  DppLifecycleEventType,
  DppMaterial,
  DppParty,
  DppPartyKind,
  DppPassport,
  DppPassportDetail,
  DppPassportSection,
  DppPassportSummary,
  DppProduct,
  DppTraceability,
  DppTraceabilityStage,
  DppUseGuidance,
  DppVerificationStatus,
  DocumentRecord,
  Invoice,
  KbSource,
  Notification,
  OrderRecord,
  OrderStatus,
  Paginated,
  Payment,
  PipelineRow,
  Priority,
  Quotation,
  QuotationContent,
  QuotationRevision,
  QuotationStatus,
  StaffInvitation,
  StaffUser,
  Task,
  TaskStatus,
} from "@/lib/types";
import type {
  CustomerSessionAuth,
  CustomerSessionRecord,
  IdempotencyRecord,
  KbMatch,
  NewActivity,
  NewBriefInput,
  NewDppCertificateInput,
  NewDppFacilityInput,
  NewDppLifecycleEventInput,
  NewDppMaterialInput,
  NewDppPartyInput,
  NewDppPassportInput,
  NewDppProductInput,
  NewDppTraceabilityInput,
  NewDocumentInput,
  NewInvoiceInput,
  NewOrderInput,
  NewQuotationInput,
  NewTask,
  OutboxEvent,
  Repository,
  SessionRecord,
  TransitionExtras,
  UpdateDppPassportDraftInput,
  UpsertDppUseGuidanceInput,
} from "@/lib/repo";
import { scoreBrief, type Requirements } from "@/domain/brief";
import { DppError, gtin14Schema } from "@/domain/dpp";
import {
  canTransition,
  SLA_BUSINESS_HOURS,
  SUBMIT_COMPLETENESS_THRESHOLD,
  TERMINAL_STAGES,
  type ActorType,
  type BriefContext,
  type Stage,
} from "@/domain/stages";
import { STAGE_TO_COMMERCIAL } from "@/domain/commercial";
import type { StaffRole } from "@/domain/permissions";
import { addBusinessHours, hoursRemaining, slaState } from "@/lib/sla";
import { searchApprovedKnowledge } from "@/lib/knowledge-search";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Tx = any;

const iso = (value: unknown): string | null => (value == null ? null : new Date(value as string).toISOString());
const isoRequired = (value: unknown): string => iso(value) ?? new Date().toISOString();
const num = (value: unknown): number | null => (value == null ? null : Number(value));
const numRequired = (value: unknown): number => (value == null ? 0 : Number(value));
const dateOnly = (value: unknown): string | null =>
  value == null ? null : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);

function aggregateDppStatus(statuses: DppVerificationStatus[]): DppVerificationStatus {
  if (statuses.includes("revoked")) return "revoked";
  if (statuses.includes("expired")) return "expired";
  if (statuses.every((status) => status === "unknown")) return "unknown";
  if (statuses.every((status) => status === "verified")) return "verified";
  return "pending_verification";
}

function domainOf(website: string | undefined): string | null {
  if (!website) return null;
  try {
    const url = new URL(website.startsWith("http") ? website : `https://${website}`);
    return url.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

function mapStaff(row: Row): StaffUser {
  return {
    id: row.id,
    email: String(row.email),
    fullName: row.full_name,
    role: row.role as StaffRole,
    isActive: Boolean(row.is_active),
    mfaEnabled: Boolean(row.mfa_enabled),
  };
}

function mapBrief(row: Row): Brief {
  return {
    id: row.id,
    reference: row.reference,
    stage: row.stage as Stage,
    commercialStage: row.commercial_stage,
    companyId: row.company_id ?? null,
    contactId: row.contact_id ?? null,
    ownerId: row.owner_id ?? null,
    campaignId: row.campaign_id ?? null,
    companyName: row.company_name ?? null,
    contactName: row.contact_name ?? null,
    contactEmail: row.contact_email ?? null,
    contactPhone: row.contact_phone ?? null,
    contactRole: row.contact_role ?? null,
    countryCode: row.country_code ?? null,
    ownerName: row.owner_name ?? null,
    completenessScore: numRequired(row.completeness_score),
    requirements: (row.current_requirements ?? {}) as Requirements,
    version: numRequired(row.version),
    source: row.source ?? null,
    priority: row.priority as Priority,
    estimatedValue: num(row.estimated_value),
    currency: row.currency ?? "USD",
    declineReason: row.decline_reason ?? null,
    lostNote: row.lost_note ?? null,
    firstResponseAt: iso(row.first_response_at),
    lastContactedAt: iso(row.last_contacted_at),
    nextActionAt: iso(row.next_action_at),
    submittedAt: iso(row.submitted_at),
    slaDueAt: iso(row.sla_due_at),
    closedAt: iso(row.closed_at),
    stageEnteredAt: isoRequired(row.stage_entered_at),
    lastActivityAt: isoRequired(row.last_activity_at),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapCompanyBase(row: Row): Company {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name ?? null,
    countryCode: row.country_code,
    website: row.website ?? null,
    domain: row.domain ?? null,
    industry: row.industry ?? null,
    sizeBand: row.size_band ?? null,
    source: row.source ?? null,
    ownerId: row.owner_id ?? null,
    ownerName: row.owner_name ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapCompany(row: Row): CompanySummary {
  const a = iso(row.last_activity_at);
  const b = iso(row.last_brief_activity_at);
  const lastActivityAt = [a, b].filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
  return {
    id: row.company_id,
    name: row.name,
    legalName: row.legal_name ?? null,
    countryCode: row.country_code,
    website: row.website ?? null,
    domain: row.domain ?? null,
    industry: row.industry ?? null,
    sizeBand: row.size_band ?? null,
    source: row.source ?? null,
    ownerId: row.owner_id ?? null,
    ownerName: row.owner_name ?? null,
    createdAt: isoRequired(row.created_at),
    contactCount: numRequired(row.contact_count),
    briefCount: numRequired(row.brief_count),
    qualifiedCount: numRequired(row.qualified_count),
    openPipelineValue: numRequired(row.open_pipeline_value),
    lastActivityAt,
  };
}

function mapContact(row: Row): Contact {
  return {
    id: row.id,
    companyId: row.company_id ?? null,
    companyName: row.company_name ?? null,
    fullName: row.full_name,
    email: String(row.email),
    phone: row.phone ?? null,
    roleTitle: row.role_title ?? null,
    isPrimary: Boolean(row.is_primary),
    ownerId: row.owner_id ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapInvitation(row: Row): StaffInvitation {
  return {
    id: row.id,
    email: String(row.email),
    fullName: row.full_name,
    role: row.role as StaffRole,
    invitedBy: row.invited_by ?? null,
    invitedByName: row.invited_by_name ?? null,
    expiresAt: isoRequired(row.expires_at),
    acceptedAt: iso(row.accepted_at),
    acceptedBy: row.accepted_by ?? null,
    revokedAt: iso(row.revoked_at),
    createdAt: isoRequired(row.created_at),
  };
}

function mapCustomer(row: Row): CustomerUser {
  return {
    id: row.id,
    email: String(row.email),
    fullName: row.full_name,
    phone: row.phone ?? null,
    status: (row.status as CustomerStatus) ?? "APPROVED",
    hasPassword: Boolean(row.password_hash),
    isActive: Boolean(row.is_active),
    emailVerifiedAt: iso(row.email_verified_at),
    createdAt: isoRequired(row.created_at),
  };
}

function mapMembership(row: Row): CustomerMembership {
  return {
    id: row.id,
    customerUserId: row.customer_user_id,
    companyId: row.company_id,
    companyName: row.company_name ?? null,
    role: row.role as CustomerRole,
    isActive: Boolean(row.is_active),
    createdAt: isoRequired(row.created_at),
  };
}

function mapQuotation(row: Row): Quotation {
  return {
    id: row.id,
    quotationNumber: row.quotation_number,
    briefId: row.brief_id,
    companyId: row.company_id,
    currency: row.currency,
    currentRevision: numRequired(row.current_revision),
    status: row.status as QuotationStatus,
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapQuotationRevision(row: Row): QuotationRevision {
  return {
    id: row.id,
    quotationId: row.quotation_id,
    revision: numRequired(row.revision),
    status: row.status as QuotationStatus,
    currency: row.currency,
    content: row.content as QuotationContent,
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
    approvedByCustomerUserId: row.approved_by_customer_user_id ?? null,
    approvedAt: iso(row.approved_at),
    approvalTermsRef: row.approval_terms_ref ?? null,
    rejectionReason: row.rejection_reason ?? null,
  };
}

function mapOrder(row: Row): OrderRecord {
  return {
    id: row.id,
    orderNumber: row.order_number,
    companyId: row.company_id,
    briefId: row.brief_id ?? null,
    quotationId: row.quotation_id ?? null,
    quotationRevisionId: row.quotation_revision_id ?? null,
    status: row.status as OrderStatus,
    productionStage: row.production_stage,
    sampleStatus: row.sample_status,
    inspectionStatus: row.inspection_status,
    shipmentStatus: row.shipment_status,
    carrier: row.carrier ?? null,
    trackingNumber: row.tracking_number ?? null,
    estimatedDelivery: iso(row.estimated_delivery),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapInvoice(row: Row): Invoice {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    companyId: row.company_id,
    orderId: row.order_id ?? null,
    briefId: row.brief_id ?? null,
    currency: row.currency,
    amount: numRequired(row.amount),
    status: row.status as Invoice["status"],
    dueDate: iso(row.due_date),
    issuedAt: isoRequired(row.issued_at),
    paidAt: iso(row.paid_at),
    paymentReference: row.payment_reference ?? null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapPayment(row: Row): Payment {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    amount: numRequired(row.amount),
    currency: row.currency,
    method: row.method,
    reference: row.reference,
    recordedByStaffId: row.recorded_by_staff_id ?? null,
    recordedAt: isoRequired(row.recorded_at),
    note: row.note ?? null,
  };
}

function mapDocument(row: Row): DocumentRecord {
  return {
    id: row.id,
    companyId: row.company_id,
    briefId: row.brief_id ?? null,
    orderId: row.order_id ?? null,
    quotationRevisionId: row.quotation_revision_id ?? null,
    invoiceId: row.invoice_id ?? null,
    title: row.title,
    filename: row.filename,
    mime: row.mime,
    sizeBytes: numRequired(row.size_bytes),
    storageKey: row.storage_key,
    contentText: row.content_text ?? null,
    customerVisible: Boolean(row.customer_visible),
    uploadedByType: row.uploaded_by_type,
    uploadedById: row.uploaded_by_id ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapDppParty(row: Row): DppParty {
  return {
    id: row.id,
    companyId: row.company_id ?? null,
    partyKind: row.party_kind as DppPartyKind,
    name: row.name,
    externalReference: row.external_reference ?? null,
    countryCode: row.country_code ?? null,
    verificationStatus: row.verification_status as DppVerificationStatus,
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapDppFacility(row: Row): DppFacility {
  return {
    id: row.id,
    partyId: row.party_id,
    facilityCode: row.facility_code ?? null,
    name: row.name,
    countryCode: row.country_code ?? null,
    externalReference: row.external_reference ?? null,
    verificationStatus: row.verification_status as DppVerificationStatus,
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapDppProduct(row: Row, prefix = ""): DppProduct {
  const tier = (key: string) => row[`${prefix}${key}`];
  return {
    id: tier("id"),
    gtin: String(tier("gtin")).trim(),
    sku: tier("sku") ?? null,
    styleCode: tier("style_code") ?? null,
    productName: tier("product_name") ?? null,
    responsiblePartyId: tier("responsible_party_id"),
    createdBy: tier("created_by") ?? null,
    createdAt: isoRequired(tier("created_at")),
    updatedAt: isoRequired(tier("updated_at")),
  };
}

function mapDppPassport(row: Row): DppPassport {
  return {
    id: row.id,
    productId: row.product_id,
    batchLot: row.batch_lot,
    orderId: row.order_id ?? null,
    briefId: row.brief_id ?? null,
    productionDate: dateOnly(row.production_date),
    fabricWeightGsm: num(row.fabric_weight_gsm),
    schemaVersion: row.schema_version,
    publicationStatus: row.publication_status,
    verificationStatus: row.verification_status as DppVerificationStatus,
    identityStatus: row.identity_status as DppVerificationStatus,
    materialsStatus: row.materials_status as DppVerificationStatus,
    traceabilityStatus: row.traceability_status as DppVerificationStatus,
    sustainabilityStatus: row.sustainability_status as DppVerificationStatus,
    useCircularityStatus: row.use_circularity_status as DppVerificationStatus,
    publishedAt: iso(row.published_at),
    createdBy: row.created_by ?? null,
    updatedBy: row.updated_by ?? null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapDppMaterial(row: Row): DppMaterial {
  return {
    id: row.id,
    passportId: row.passport_id,
    materialName: row.material_name,
    fibreName: row.fibre_name,
    percentage: numRequired(row.percentage),
    verificationStatus: row.verification_status as DppVerificationStatus,
    sourceReference: row.source_reference ?? null,
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapDppTraceability(row: Row): DppTraceability {
  const tier = Number(row.tier);
  if (tier !== 1 && tier !== 2 && tier !== 3) throw new Error("Stored DPP traceability tier is invalid.");
  return {
    id: row.id,
    passportId: row.passport_id,
    tier,
    stage: row.stage as DppTraceabilityStage,
    partyId: row.party_id ?? null,
    facilityId: row.facility_id ?? null,
    countryCode: row.country_code ?? null,
    publicVisible: Boolean(row.public_visible),
    verificationStatus: row.verification_status as DppVerificationStatus,
    sourceReference: row.source_reference ?? null,
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapDppUseGuidance(row: Row): DppUseGuidance {
  return {
    id: row.id,
    passportId: row.passport_id,
    careInstructions: row.care_instructions ?? null,
    repairabilityGuidance: row.repairability_guidance ?? null,
    endOfLifeInstructions: row.end_of_life_instructions ?? null,
    verificationStatus: row.verification_status as DppVerificationStatus,
    sourceReference: row.source_reference ?? null,
    createdBy: row.created_by ?? null,
    updatedBy: row.updated_by ?? null,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function mapDppCertificate(row: Row): DppCertificate {
  return {
    id: row.id,
    passportId: row.passport_id,
    partyId: row.party_id ?? null,
    certificateType: row.certificate_type,
    issuer: row.issuer ?? null,
    reference: row.reference ?? null,
    scope: row.scope ?? null,
    validFrom: dateOnly(row.valid_from),
    validUntil: dateOnly(row.valid_until),
    verificationStatus: row.verification_status as DppVerificationStatus,
    evidenceUrl: row.evidence_url ?? null,
    documentId: row.document_id ?? null,
    sha256Hash: row.sha256_hash ?? null,
    publicVisible: Boolean(row.public_visible),
    createdBy: row.created_by ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

function mapDppLifecycleEvent(row: Row): DppLifecycleEvent {
  return {
    id: row.id,
    passportId: row.passport_id,
    eventType: row.event_type as DppLifecycleEventType,
    occurredAt: isoRequired(row.occurred_at),
    actorId: row.actor_id ?? null,
    partyId: row.party_id ?? null,
    facilityId: row.facility_id ?? null,
    details: (row.details ?? {}) as Record<string, unknown>,
    sourceReference: row.source_reference ?? null,
    createdAt: isoRequired(row.created_at),
  };
}

export class PostgresRepository implements Repository {
  readonly kind = "postgres" as const;
  private sql: ReturnType<typeof postgres>;
  private readCache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(url: string) {
    this.sql = postgres(url, {
      max: 20,
      idle_timeout: 30,
      max_lifetime: 60 * 30,
      connect_timeout: 8,
      connection: {
        statement_timeout: 15000,
      },
      // Works behind pgBouncer/Neon pooled connections; no session state.
      prepare: false,
      onnotice: () => {},
    });
  }

  private async cachedRead<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const hit = this.readCache.get(key);
    if (hit && hit.expiresAt > now) {
      return hit.value as T;
    }
    const value = await loader();
    this.readCache.set(key, { value, expiresAt: now + ttlMs });
    return value;
  }

  private invalidateReadCache(...keys: string[]): void {
    if (keys.length === 0) {
      this.readCache.clear();
      return;
    }
    for (const key of keys) {
      this.readCache.delete(key);
    }
  }

  /**
   * Executes a database transaction with automatic bounded retry on transient
   * PostgreSQL serialization failures (40001) or deadlocks (40P01).
   */
  async withRetryableTx<T>(fn: (tx: Tx) => Promise<T>, maxAttempts = 3): Promise<T> {
    let attempt = 0;
    while (true) {
      attempt += 1;
      try {
        return (await this.sql.begin(fn)) as T;
      } catch (err) {
        const pgCode = (err as { code?: string } | null)?.code;
        if ((pgCode === "40001" || pgCode === "40P01") && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, attempt * 40));
          continue;
        }
        throw err;
      }
    }
  }

  async init(): Promise<void> {
    const rows = await this.sql`select to_regclass('public.briefs') is not null as ok`;
    if (!rows[0]?.ok) {
      throw new Error("Database schema is missing. Run `npm run db:migrate` before starting the app.");
    }
  }

  /* --------------------------------------------------------------- fragments */

  private get briefColumns() {
    return this.sql`
      b.id, b.reference, b.stage, b.commercial_stage, b.company_id, b.contact_id, b.owner_id, b.campaign_id,
      b.completeness_score, b.current_requirements, b.version, b.source, b.priority, b.estimated_value,
      b.currency, b.decline_reason, b.lost_note, b.first_response_at, b.last_contacted_at, b.next_action_at,
      b.submitted_at, b.sla_due_at, b.closed_at, b.stage_entered_at, b.last_activity_at, b.created_at, b.updated_at,
      co.name as company_name, co.country_code as country_code,
      ct.full_name as contact_name, ct.email as contact_email, ct.phone as contact_phone, ct.role_title as contact_role,
      su.full_name as owner_name
    `;
  }

  private get briefFrom() {
    return this.sql`
      from briefs b
      left join companies co on co.id = b.company_id
      left join contacts ct on ct.id = b.contact_id
      left join staff_users su on su.id = b.owner_id
    `;
  }

  /* ---------------------------------------------------------------- staff */

  async findStaffByEmail(email: string): Promise<StaffUser | null> {
    const rows = await this.sql`
      select * from staff_users
      where email = ${email} and deleted_at is null and is_active
      limit 1
    `;
    return rows[0] ? mapStaff(rows[0]) : null;
  }

  async getStaffCredentials(email: string): Promise<{ staff: StaffUser; passwordHash: string } | null> {
    const rows = await this.sql`
      select * from staff_users
      where email = ${email.trim().toLowerCase()} and deleted_at is null and is_active
      limit 1
    `;
    const row = rows[0];
    return row ? { staff: mapStaff(row), passwordHash: String(row.password_hash) } : null;
  }

  async getStaffPasswordHash(email: string): Promise<string | null> {
    const rows = await this.sql`
      select password_hash from staff_users
      where email = ${email} and deleted_at is null and is_active
      limit 1
    `;
    return (rows[0]?.password_hash as string | null) ?? null;
  }

  async getStaff(id: string): Promise<StaffUser | null> {
    const rows = await this.sql`
      select * from staff_users where id = ${id} and deleted_at is null and is_active limit 1
    `;
    return rows[0] ? mapStaff(rows[0]) : null;
  }

  async listStaff(): Promise<StaffUser[]> {
    return this.cachedRead("staff:active", 5000, async () => {
      const rows = await this.sql`
        select * from staff_users where deleted_at is null and is_active order by full_name
      `;
      return rows.map(mapStaff);
    });
  }

  async listAllStaff(): Promise<StaffUser[]> {
    const rows = await this.sql`
      select * from staff_users where deleted_at is null order by full_name
    `;
    return rows.map(mapStaff);
  }

  async createStaff(input: { email: string; fullName: string; role: StaffRole; passwordHash: string }): Promise<StaffUser> {
    const rows = await this.sql`
      insert into staff_users (email, full_name, role, password_hash, password_updated_at)
      values (${input.email.trim().toLowerCase()}, ${input.fullName.trim()}, ${input.role}, ${input.passwordHash}, now())
      on conflict do nothing
      returning *
    `;
    if (rows[0]) {
      this.invalidateReadCache("staff:active");
      return mapStaff(rows[0]);
    }
    throw new Error("A staff account with that email already exists.");
  }

  async setStaffPasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.sql.begin(async (tx: Tx) => {
      const rows = await tx`
        update staff_users
        set password_hash = ${passwordHash}, password_updated_at = now()
        where id = ${id} and deleted_at is null
        returning id
      `;
      if (!rows[0]) throw new Error("Staff user not found.");
      await tx`update staff_sessions set revoked_at = now() where staff_user_id = ${id} and revoked_at is null`;
    });
  }

  async updateStaffUser(input: { id: string; actorId: string; role?: StaffRole; isActive?: boolean }): Promise<StaffUser> {
    if (input.id === input.actorId && input.isActive === false) {
      throw new Error("You cannot deactivate your own active session.");
    }
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from staff_users where id = ${input.id} and deleted_at is null for update`;
      if (!current[0]) throw new Error("Staff user not found.");
      const existing = current[0];
      if (input.id === input.actorId && input.role !== undefined && input.role !== existing.role) {
        throw new Error("You cannot change your own role.");
      }
      const nextRole = input.role ?? existing.role;
      const nextActive = input.isActive === undefined ? existing.is_active : input.isActive;
      if (existing.is_active && existing.role === "MD" && !(nextActive && nextRole === "MD")) {
        const activeSuperAdmins = await tx`
          select id from staff_users
          where role = 'MD' and is_active and deleted_at is null
          for update
        `;
        if (activeSuperAdmins.length <= 1) {
          throw new Error("The last active Super Admin (MD) cannot be disabled or demoted.");
        }
      }
      const rows = await tx`
        update staff_users set
          role = coalesce(${input.role ?? null}, role),
          is_active = ${nextActive}
        where id = ${input.id}
        returning *
      `;
      if (input.isActive === false) {
        await tx`update staff_sessions set revoked_at = now() where staff_user_id = ${input.id} and revoked_at is null`;
      }
      const roleChanged = existing.role !== rows[0]!.role;
      const activeChanged = existing.is_active !== rows[0]!.is_active;
      const action = roleChanged
        ? "staff.role_changed"
        : activeChanged
          ? rows[0]!.is_active
            ? "staff.reactivated"
            : "staff.deactivated"
          : "staff.updated";
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, ${action}, 'STAFF', ${input.id},
                ${tx.json({ role: existing.role, isActive: existing.is_active })},
                ${tx.json({ role: rows[0]!.role, isActive: rows[0]!.is_active })})
      `;
      this.invalidateReadCache("staff:active");
      return mapStaff(rows[0]!);
    });
  }

  async setStaffLogin(id: string): Promise<void> {
    await this.sql`update staff_users set last_login_at = now() where id = ${id}`;
  }

  async recordStaffLogin(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    const rows = await this.sql`
      with active_staff as (
        update staff_users
        set last_login_at = now()
        where id = ${input.staffUserId} and deleted_at is null and is_active
        returning id
      )
      insert into staff_sessions (staff_user_id, token_hash, expires_at, ip_hash, user_agent)
      select id, ${input.tokenHash}, ${input.expiresAt}, ${input.ipHash ?? null}, ${input.userAgent ?? null}
      from active_staff
      returning staff_user_id
    `;
    if (!rows[0]) throw new Error("Staff user is no longer active.");
  }

  async createSession(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    await this.sql`
      insert into staff_sessions (staff_user_id, token_hash, expires_at, ip_hash, user_agent)
      values (${input.staffUserId}, ${input.tokenHash}, ${input.expiresAt}, ${input.ipHash ?? null}, ${input.userAgent ?? null})
    `;
  }

  async getSession(tokenHash: string): Promise<{ session: SessionRecord; staff: StaffUser } | null> {
    const rows = await this.sql`
      select s.token_hash, s.staff_user_id, s.expires_at, s.revoked_at, u.*
      from staff_sessions s
      join staff_users u on u.id = s.staff_user_id
      where s.token_hash = ${tokenHash}
        and s.revoked_at is null
        and s.expires_at > now()
        and u.is_active
        and u.deleted_at is null
      limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      session: {
        tokenHash: row.token_hash,
        staffUserId: row.staff_user_id,
        expiresAt: isoRequired(row.expires_at),
        revokedAt: iso(row.revoked_at),
      },
      staff: mapStaff(row),
    };
  }

  async revokeSession(tokenHash: string): Promise<void> {
    await this.sql`update staff_sessions set revoked_at = now() where token_hash = ${tokenHash} and revoked_at is null`;
  }

  async revokeAllSessions(staffUserId: string): Promise<void> {
    await this.sql`update staff_sessions set revoked_at = now() where staff_user_id = ${staffUserId} and revoked_at is null`;
  }

  /* -------------------------------------------- invitations and bootstrap */

  async createStaffInvitation(input: { email: string; fullName: string; role: StaffRole; invitedBy: string; tokenHash: string; expiresAt: string }): Promise<StaffInvitation> {
    const rows = await this.sql`
      with inserted as (
        insert into staff_invitations (email, full_name, role, invited_by, token_hash, expires_at)
        values (${input.email.trim().toLowerCase()}, ${input.fullName.trim()}, ${input.role}, ${input.invitedBy}, ${input.tokenHash}, ${input.expiresAt})
        returning *
      )
      select i.*, u.full_name as invited_by_name
      from inserted i
      left join staff_users u on u.id = i.invited_by
    `;
    const invitation = mapInvitation(rows[0]!);
    await this.audit({
      actorType: "staff",
      actorId: input.invitedBy,
      action: "staff.invited",
      entityType: "INVITATION",
      entityId: invitation.id,
      after: { email: invitation.email, role: invitation.role, invitedBy: input.invitedBy, expiresAt: invitation.expiresAt },
    });
    return invitation;
  }

  async listStaffInvitations(): Promise<StaffInvitation[]> {
    const rows = await this.sql`
      select i.*, u.full_name as invited_by_name
      from staff_invitations i
      left join staff_users u on u.id = i.invited_by
      order by i.created_at desc
      limit 100
    `;
    return rows.map(mapInvitation);
  }

  async getInvitationByTokenHash(tokenHash: string): Promise<StaffInvitation | null> {
    const rows = await this.sql`
      select i.*, u.full_name as invited_by_name
      from staff_invitations i
      left join staff_users u on u.id = i.invited_by
      where i.token_hash = ${tokenHash}
      limit 1
    `;
    return rows[0] ? mapInvitation(rows[0]) : null;
  }

  async revokeStaffInvitation(input: { id: string; actorId: string }): Promise<StaffInvitation> {
    return this.sql.begin(async (tx: Tx) => {
      const rows = await tx`
        update staff_invitations
        set revoked_at = coalesce(revoked_at, now())
        where id = ${input.id} and accepted_at is null
        returning *
      `;
      if (!rows[0]) throw new Error("Invitation not found or already accepted.");
      const linker = await tx`select full_name from staff_users where id = ${rows[0].invited_by}`;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after)
        values ('STAFF', ${input.actorId}, 'staff.invitation_revoked', 'INVITATION', ${input.id},
                ${tx.json({ email: String(rows[0].email), role: rows[0].role })})
      `;
      return mapInvitation({ ...rows[0], invited_by_name: linker[0]?.full_name ?? null });
    });
  }

  async acceptStaffInvitation(input: { tokenHash: string; passwordHash: string }): Promise<{ staff: StaffUser; invitation: StaffInvitation }> {
    return this.sql.begin(async (tx: Tx) => {
      const invitations = await tx`
        select i.*, u.full_name as invited_by_name
        from staff_invitations i
        left join staff_users u on u.id = i.invited_by
        where i.token_hash = ${input.tokenHash}
        for update of i
      `;
      const invitation = invitations[0];
      if (!invitation) throw new Error("This invitation link is invalid.");
      if (invitation.revoked_at) throw new Error("This invitation has been revoked.");
      if (invitation.accepted_at) throw new Error("This invitation has already been accepted.");
      if (new Date(invitation.expires_at).getTime() <= Date.now()) throw new Error("This invitation has expired.");
      const existing = await tx`select id from staff_users where email = ${invitation.email} and deleted_at is null limit 1`;
      if (existing[0]) throw new Error("A staff account with that email already exists.");
      const staffRows = await tx`
        insert into staff_users (email, full_name, role, password_hash, password_updated_at)
        values (${invitation.email}, ${invitation.full_name}, ${invitation.role}, ${input.passwordHash}, now())
        returning *
      `;
      const staff = staffRows[0];
      const updated = await tx`
        update staff_invitations
        set accepted_at = now(), accepted_by = ${staff.id}
        where id = ${invitation.id}
        returning *
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after)
        values ('STAFF', ${staff.id}, 'staff.invitation_accepted', 'STAFF', ${staff.id},
                ${tx.json({ email: String(staff.email), role: staff.role, invitationId: invitation.id })})
      `;
      return {
        staff: mapStaff(staff),
        invitation: mapInvitation({ ...updated[0], invited_by_name: invitation.invited_by_name ?? null }),
      };
    });
  }

  async getBootstrapState(): Promise<BootstrapState> {
    const [marker, active] = await Promise.all([
      this.sql`select * from platform_bootstrap where id = 'first_super_admin' limit 1`,
      this.sql`select count(*)::int as n from staff_users where role = 'MD' and is_active and deleted_at is null`,
    ]);
    const row = marker[0];
    const hasActiveSuperAdmin = numRequired(active[0]?.n) > 0;
    const completedAt = iso(row?.completed_at);
    return {
      completedAt,
      completedByEmail: row?.completed_by_email ? String(row.completed_by_email) : null,
      superAdminId: row?.super_admin_id ?? null,
      hasActiveSuperAdmin,
      enabled: !completedAt && !hasActiveSuperAdmin,
    };
  }

  async completeBootstrap(input: { email: string; fullName: string; passwordHash: string; actorLabel?: string }): Promise<{ staff: StaffUser; state: BootstrapState }> {
    return this.sql.begin(async (tx: Tx) => {
      const marker = await tx`select * from platform_bootstrap where id = 'first_super_admin' for update`;
      if (marker[0]?.completed_at) throw new Error("Bootstrap has already been completed.");
      const active = await tx`select id from staff_users where role = 'MD' and is_active and deleted_at is null for update`;
      if (active.length > 0) throw new Error("An active Super Admin already exists; bootstrap is disabled.");
      const email = input.email.trim().toLowerCase();
      const duplicate = await tx`select id from staff_users where email = ${email} limit 1`;
      if (duplicate[0]) throw new Error("A staff account with that email already exists.");
      const staffRows = await tx`
        insert into staff_users (email, full_name, role, password_hash, password_updated_at)
        values (${email}, ${input.fullName.trim()}, 'MD', ${input.passwordHash}, now())
        returning *
      `;
      const staff = staffRows[0];
      const updated = await tx`
        update platform_bootstrap
        set completed_at = now(), completed_by_email = ${email}, super_admin_id = ${staff.id},
            metadata = ${tx.json({ actor: input.actorLabel ?? "bootstrap-cli" })}
        where id = 'first_super_admin'
        returning *
      `;
      await tx`
        insert into audit_log (actor_type, entity_type, entity_id, action, after)
        values ('SYSTEM', 'BOOTSTRAP', ${staff.id}, 'super_admin.bootstrapped',
                ${tx.json({ email, role: "MD", actor: input.actorLabel ?? "bootstrap-cli" })})
      `;
      return {
        staff: mapStaff(staff),
        state: {
          completedAt: isoRequired(updated[0].completed_at),
          completedByEmail: email,
          superAdminId: staff.id,
          hasActiveSuperAdmin: true,
          enabled: false,
        },
      };
    });
  }

  /* ------------------------------------------------------ customer identity */

  async ensureCustomerForInquiry(input: { email: string; fullName: string; phone?: string; roleTitle?: string; companyId: string; status?: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" }): Promise<{ customer: CustomerUser; membership: CustomerMembership; created: boolean }> {
    return this.sql.begin(async (tx: Tx) => {
      const email = input.email.trim().toLowerCase();
      let customerRow = (await tx`select * from customer_users where email = ${email} for update`)[0];
      let created = false;
      if (!customerRow) {
        const inserted = await tx`
          insert into customer_users (email, full_name, phone, status)
          values (${email}, ${input.fullName.trim()}, ${input.phone?.trim() || null}, ${input.status ?? "APPROVED"})
          on conflict (email) do nothing
          returning *
        `;
        if (inserted[0]) {
          customerRow = inserted[0];
          created = true;
        } else {
          customerRow = (await tx`select * from customer_users where email = ${email} limit 1`)[0];
        }
      } else if (input.phone?.trim()) {
        await tx`
          update customer_users
          set phone = coalesce(phone, ${input.phone.trim()}), updated_at = now()
          where id = ${customerRow.id}
        `;
        customerRow = (await tx`select * from customer_users where id = ${customerRow.id} limit 1`)[0];
      }
      let membershipRow = (await tx`
        select m.*, c.name as company_name
        from customer_company_memberships m
        join companies c on c.id = m.company_id
        where m.customer_user_id = ${customerRow.id} and m.company_id = ${input.companyId}
        limit 1
      `)[0];
      if (!membershipRow) {
        const adminCount = await tx`
          select count(*)::int as n from customer_company_memberships
          where company_id = ${input.companyId} and is_active and role = 'COMPANY_ADMIN'
        `;
        const role: CustomerRole = numRequired(adminCount[0]?.n) > 0 ? "MEMBER" : "COMPANY_ADMIN";
        const insertedMembership = await tx`
          insert into customer_company_memberships (customer_user_id, company_id, role)
          values (${customerRow.id}, ${input.companyId}, ${role})
          on conflict (customer_user_id, company_id) do nothing
          returning *
        `;
        const membershipId = insertedMembership[0]?.id;
        membershipRow = (await tx`
          select m.*, c.name as company_name
          from customer_company_memberships m
          join companies c on c.id = m.company_id
          where ${membershipId ? tx`m.id = ${membershipId}` : tx`m.customer_user_id = ${customerRow.id} and m.company_id = ${input.companyId}`}
          limit 1
        `)[0];
      }
      return {
        customer: mapCustomer(customerRow),
        membership: mapMembership(membershipRow),
        created,
      };
    });
  }

  async getCustomerUser(id: string): Promise<CustomerUser | null> {
    const rows = await this.sql`select * from customer_users where id = ${id} limit 1`;
    return rows[0] ? mapCustomer(rows[0]) : null;
  }

  async getCustomerByEmail(email: string): Promise<CustomerUser | null> {
    const rows = await this.sql`
      select * from customer_users where email = ${email.trim().toLowerCase()} limit 1
    `;
    return rows[0] ? mapCustomer(rows[0]) : null;
  }

  async getCustomerCredentials(email: string): Promise<{ customer: CustomerUser; passwordHash: string | null } | null> {
    const rows = await this.sql`
      select * from customer_users where email = ${email.trim().toLowerCase()} limit 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      customer: mapCustomer(row),
      passwordHash: typeof row.password_hash === "string" ? row.password_hash : null,
    };
  }

  async setCustomerPasswordHash(customerUserId: string, passwordHash: string): Promise<void> {
    const rows = await this.sql`
      update customer_users
      set password_hash = ${passwordHash}, updated_at = now()
      where id = ${customerUserId}
      returning id
    `;
    if (!rows[0]) throw new Error("Customer user not found.");
  }

  async setCustomerStatus(input: { customerUserId: string; status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED"; approvedByStaffId?: string }): Promise<CustomerUser> {
    const rows = await this.sql`
      update customer_users
      set status = ${input.status},
          approved_by_staff_id = ${input.status === "APPROVED" ? input.approvedByStaffId ?? null : null},
          approved_at = ${input.status === "APPROVED" ? this.sql`now()` : null},
          updated_at = now()
      where id = ${input.customerUserId}
      returning *
    `;
    if (!rows[0]) throw new Error("Customer user not found.");
    return mapCustomer(rows[0]);
  }

  async updateCustomerProfile(input: { customerUserId: string; fullName: string; phone: string | null }): Promise<CustomerUser> {
    const rows = await this.sql`
      update customer_users
      set full_name = ${input.fullName.trim()}, phone = ${input.phone?.trim() || null}, updated_at = now()
      where id = ${input.customerUserId}
      returning *
    `;
    if (!rows[0]) throw new Error("Customer user not found.");
    return mapCustomer(rows[0]);
  }

  async listCustomerMemberships(customerUserId: string): Promise<CustomerMembership[]> {
    const rows = await this.sql`
      select m.*, c.name as company_name
      from customer_company_memberships m
      join companies c on c.id = m.company_id
      where m.customer_user_id = ${customerUserId} and m.is_active
      order by m.created_at
    `;
    return rows.map(mapMembership);
  }

  async listCompanyCustomerUsers(companyId: string): Promise<CustomerUser[]> {
    const rows = await this.sql`
      select cu.*
      from customer_users cu
      join customer_company_memberships m on m.customer_user_id = cu.id
      where m.company_id = ${companyId} and m.is_active and cu.is_active
      order by cu.full_name
    `;
    return rows.map(mapCustomer);
  }

  async addCustomerMembership(input: { customerUserId: string; companyId: string; role?: CustomerRole }): Promise<CustomerMembership> {
    const exists = await this.sql`select id from customer_users where id = ${input.customerUserId}`;
    if (!exists[0]) throw new Error("Customer user not found.");
    const company = await this.sql`select id from companies where id = ${input.companyId}`;
    if (!company[0]) throw new Error("Company not found.");
    const rows = await this.sql`
      with upserted as (
        insert into customer_company_memberships (customer_user_id, company_id, role)
        values (${input.customerUserId}, ${input.companyId}, ${input.role ?? "MEMBER"})
        on conflict (customer_user_id, company_id) do update
          set is_active = true, role = coalesce(${input.role ?? null}, customer_company_memberships.role)
        returning *
      )
      select u.*, c.name as company_name
      from upserted u
      join companies c on c.id = u.company_id
    `;
    return mapMembership(rows[0]!);
  }

  async createCustomerLoginToken(input: { customerUserId: string; tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL"; expiresAt: string; ipHash?: string }): Promise<void> {
    await this.sql.begin(async (tx: Tx) => {
      await tx`
        update customer_login_tokens
        set used_at = coalesce(used_at, now())
        where customer_user_id = ${input.customerUserId} and purpose = ${input.purpose} and used_at is null
      `;
      await tx`
        insert into customer_login_tokens (customer_user_id, token_hash, purpose, expires_at, ip_hash)
        values (${input.customerUserId}, ${input.tokenHash}, ${input.purpose}, ${input.expiresAt}, ${input.ipHash ?? null})
      `;
    });
  }

  async consumeCustomerLoginToken(input: { tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL" }): Promise<CustomerUser | null> {
    return this.sql.begin(async (tx: Tx) => {
      const tokens = await tx`
        select * from customer_login_tokens
        where token_hash = ${input.tokenHash}
          and purpose = ${input.purpose}
          and used_at is null
          and expires_at > now()
        for update
        limit 1
      `;
      const token = tokens[0];
      if (!token) return null;
      const customers = await tx`
        select * from customer_users where id = ${token.customer_user_id} and is_active limit 1
      `;
      if (!customers[0]) return null;
      await tx`update customer_login_tokens set used_at = now() where id = ${token.id}`;
      const updated = await tx`
        update customer_users
        set email_verified_at = coalesce(email_verified_at, now())
        where id = ${customers[0].id}
        returning *
      `;
      return mapCustomer(updated[0]);
    });
  }

  async peekCustomerLoginToken(tokenHash: string): Promise<CustomerSessionAuth | null> {
    const tokens = await this.sql`
      select t.customer_user_id
      from customer_login_tokens t
      join customer_users cu on cu.id = t.customer_user_id and cu.is_active
      where t.token_hash = ${tokenHash}
        and t.used_at is null
        and t.expires_at > now()
      limit 1
    `;
    const customerUserId = tokens[0]?.customer_user_id;
    if (!customerUserId) return null;
    const customers = await this.sql`
      select * from customer_users where id = ${customerUserId} and is_active limit 1
    `;
    if (!customers[0]) return null;
    const memberships = await this.listCustomerMemberships(customers[0].id);
    if (memberships.length === 0) return null;
    return { customer: mapCustomer(customers[0]), memberships };
  }

  async createCustomerSession(input: { tokenHash: string; customerUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    await this.sql`
      insert into customer_sessions (customer_user_id, token_hash, expires_at, ip_hash, user_agent)
      values (${input.customerUserId}, ${input.tokenHash}, ${input.expiresAt}, ${input.ipHash ?? null}, ${input.userAgent ?? null})
    `;
  }

  async getCustomerSession(tokenHash: string): Promise<CustomerSessionAuth | null> {
    const rows = await this.sql`
      select cu.*
      from customer_sessions s
      join customer_users cu on cu.id = s.customer_user_id
      where s.token_hash = ${tokenHash}
        and s.revoked_at is null
        and s.expires_at > now()
        and cu.is_active
      limit 1
    `;
    if (!rows[0]) return null;
    const customer = mapCustomer(rows[0]);
    const memberships = await this.listCustomerMemberships(customer.id);
    if (memberships.length === 0) return null;
    return { customer, memberships };
  }

  async revokeCustomerSession(tokenHash: string): Promise<void> {
    await this.sql`update customer_sessions set revoked_at = now() where token_hash = ${tokenHash} and revoked_at is null`;
  }

  async revokeAllCustomerSessions(customerUserId: string): Promise<void> {
    await this.sql`update customer_sessions set revoked_at = now() where customer_user_id = ${customerUserId} and revoked_at is null`;
  }

  /* --------------------------------------------------------------- briefs */

  async createDraft(input: NewBriefInput): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const domain = domainOf(input.company.website);
      let company: Row | undefined;
      if (input.companyId) {
        const attached = await tx`
          select * from companies
          where id = ${input.companyId} and deleted_at is null and merged_into_id is null
          limit 1
        `;
        company = attached[0];
      }
      if (!company && domain) {
        const found = await tx`
          select * from companies
          where domain = ${domain} and deleted_at is null and merged_into_id is null
          limit 1
        `;
        company = found[0];
      }
      if (!company) {
        const inserted = await tx`
          insert into companies (name, country_code, website, domain, source)
          values (${input.company.name.trim()}, ${(input.company.countryCode ?? "US").toUpperCase()},
                  ${input.company.website ?? null}, ${domain}, ${input.source ?? null})
          returning *
        `;
        company = inserted[0];
      }
      if (!company) throw new Error("Could not create the company record.");

      let contact: Row | undefined;
      const existingContact = await tx`
        select * from contacts
        where company_id = ${company.id} and email = ${input.contact.email}
          and deleted_at is null and merged_into_id is null
        limit 1
      `;
      contact = existingContact[0];
      if (!contact) {
        const hasPrimary = await tx`
          select 1 from contacts where company_id = ${company.id} and is_primary and deleted_at is null limit 1
        `;
        const inserted = await tx`
          insert into contacts (company_id, full_name, email, phone, role_title, is_primary, source)
          values (${company.id}, ${input.contact.fullName.trim()}, ${input.contact.email.trim()},
                  ${input.contact.phone ?? null}, ${input.contact.roleTitle ?? null},
                  ${hasPrimary.length === 0}, ${input.source ?? null})
          returning *
        `;
        contact = inserted[0];
      }
      if (!contact) throw new Error("Could not create the contact record.");

      const score = scoreBrief({
        requirements: input.requirements,
        company: { name: company.name, countryCode: company.country_code },
        contact: { fullName: contact.full_name, email: contact.email },
      });

      const inserted = await tx`
        insert into briefs (company_id, contact_id, stage, completeness_score, current_requirements, source, version)
        values (${company.id}, ${contact.id}, 'DRAFT', ${score}, ${tx.json(input.requirements)}, ${input.source ?? null}, 1)
        returning id
      `;
      const briefId = inserted[0]?.id as string;
      if (!briefId) throw new Error("Could not create the brief.");

      await tx`
        insert into brief_versions (brief_id, version, payload, completeness, created_by_type, change_reason)
        values (${briefId}, 1, ${tx.json(input.requirements)}, ${score}, 'BUYER', 'Draft created')
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${briefId}`;
      return mapBrief(rows[0]);
    });
  }

  async getBrief(id: string): Promise<Brief | null> {
    const rows = await this.sql`select ${this.briefColumns} ${this.briefFrom} where b.id = ${id} and b.deleted_at is null`;
    return rows[0] ? mapBrief(rows[0]) : null;
  }

  async getBriefByReference(reference: string): Promise<Brief | null> {
    const rows = await this.sql`select ${this.briefColumns} ${this.briefFrom} where lower(b.reference) = lower(${reference}) and b.deleted_at is null`;
    return rows[0] ? mapBrief(rows[0]) : null;
  }

  async updateDraft(id: string, patch: { requirements?: Requirements; company?: Partial<NewBriefInput["company"]>; contact?: Partial<NewBriefInput["contact"]>; completeness?: number }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      if (brief.stage !== "DRAFT") throw new Error("Only a draft can be edited.");

      if (patch.company && brief.company_id) {
        const website = patch.company.website;
        await tx`
          update companies set
            name = coalesce(${patch.company.name ?? null}, name),
            website = ${website === undefined ? tx`website` : website},
            domain = ${website === undefined ? tx`domain` : domainOf(website)},
            country_code = coalesce(${patch.company.countryCode?.toUpperCase() ?? null}, country_code)
          where id = ${brief.company_id}
        `;
      }
      if (patch.contact && brief.contact_id) {
        await tx`
          update contacts set
            full_name = coalesce(${patch.contact.fullName ?? null}, full_name),
            email = coalesce(${patch.contact.email ?? null}, email),
            phone = ${patch.contact.phone === undefined ? tx`phone` : patch.contact.phone},
            role_title = ${patch.contact.roleTitle === undefined ? tx`role_title` : patch.contact.roleTitle}
          where id = ${brief.contact_id}
        `;
      }

      const requirements = patch.requirements ?? (brief.current_requirements as Requirements);
      const companyRow = (await tx`select * from companies where id = ${brief.company_id}`)[0];
      const contactRow = (await tx`select * from contacts where id = ${brief.contact_id}`)[0];
      const score = patch.completeness ?? scoreBrief({
        requirements,
        company: { name: companyRow?.name ?? null, countryCode: companyRow?.country_code ?? null },
        contact: { fullName: contactRow?.full_name ?? null, email: contactRow?.email ?? null },
      });
      const version = Number(brief.version) + 1;
      await tx`
        update briefs set
          current_requirements = ${tx.json(requirements)},
          completeness_score = ${score},
          version = ${version}
        where id = ${id}
      `;
      await tx`
        insert into brief_versions (brief_id, version, payload, completeness, created_by_type, change_reason)
        values (${id}, ${version}, ${tx.json(requirements)}, ${score}, 'BUYER', 'Draft saved')
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${id}`;
      return mapBrief(rows[0]);
    });
  }

  async updateBriefRequirements(input: {
    id: string;
    actorId: string;
    requirements: Requirements;
    changeReason: string;
  }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${input.id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      const companyRow = (await tx`select * from companies where id = ${brief.company_id}`)[0];
      const contactRow = (await tx`select * from contacts where id = ${brief.contact_id}`)[0];
      const score = scoreBrief({
        requirements: input.requirements,
        company: { name: companyRow?.name ?? null, countryCode: companyRow?.country_code ?? null },
        contact: { fullName: contactRow?.full_name ?? null, email: contactRow?.email ?? null },
      });
      const version = Number(brief.version) + 1;
      await tx`
        update briefs set
          current_requirements = ${tx.json(input.requirements)},
          completeness_score = ${score},
          version = ${version},
          last_activity_at = now()
        where id = ${input.id}
      `;
      await tx`
        insert into brief_versions (brief_id, version, payload, completeness, created_by_type, change_reason)
        values (${input.id}, ${version}, ${tx.json(input.requirements)}, ${score}, 'STAFF', ${input.changeReason})
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'brief.requirements_updated', 'BRIEF', ${input.id},
                ${tx.json(brief.current_requirements ?? {})},
                ${tx.json({ version, completeness: score, reason: input.changeReason })})
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${input.id}`;
      return mapBrief(rows[0]);
    });
  }

  async listBriefVersions(briefId: string): Promise<BriefVersion[]> {
    const rows = await this.sql`
      select brief_id, version, payload, completeness, created_by_type, change_reason, created_at
      from brief_versions
      where brief_id = ${briefId}
      order by version desc
    `;
    return rows.map((r) => ({
      briefId: r.brief_id,
      version: Number(r.version),
      payload: (r.payload ?? {}) as Requirements,
      completeness: numRequired(r.completeness),
      createdByType: r.created_by_type,
      changeReason: r.change_reason ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async recordConsent(input: { briefId: string; type: "PRIVACY" | "MARKETING" | "DATA_TRANSFER"; textVersion: string; granted: boolean; ipHash?: string; userAgent?: string }): Promise<void> {
    await this.sql`
      insert into consents (brief_id, consent_type, text_version, granted, ip_hash, user_agent)
      values (${input.briefId}, ${input.type}, ${input.textVersion}, ${input.granted}, ${input.ipHash ?? null}, ${input.userAgent ?? null})
      on conflict (brief_id, consent_type, text_version) do nothing
    `;
  }

  async submitBrief(id: string, ctx: { ipHash?: string; userAgent?: string; token?: string; portalUrl?: string; portalPending?: boolean; appUrl?: string }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      if (brief.stage !== "DRAFT") throw new Error("This brief has already been submitted.");

      const consent = await tx`
        select 1 from consents where brief_id = ${id} and consent_type = 'PRIVACY' and granted limit 1
      `;
      if (consent.length === 0) throw new Error("Privacy consent is required before submitting.");

      const company = (await tx`select * from companies where id = ${brief.company_id}`)[0];
      const contact = (await tx`select * from contacts where id = ${brief.contact_id}`)[0];
      const requirements = brief.current_requirements as Requirements;
      const score = scoreBrief({
        requirements,
        company: { name: company?.name ?? null, countryCode: company?.country_code ?? null },
        contact: { fullName: contact?.full_name ?? null, email: contact?.email ?? null },
      });
      if (score < SUBMIT_COMPLETENESS_THRESHOLD) {
        throw new Error("Complete the core requirement fields before submitting.");
      }

      const submittedAt = new Date();
      const slaDueAt = addBusinessHours(submittedAt, SLA_BUSINESS_HOURS.SUBMITTED);
      await tx`
        update briefs set
          stage = 'SUBMITTED',
          completeness_score = ${score},
          submitted_at = ${submittedAt.toISOString()},
          sla_due_at = ${slaDueAt.toISOString()}
        where id = ${id}
      `;
      await tx`
        insert into stage_events (brief_id, from_stage, to_stage, actor_type, reason)
        values (${id}, 'DRAFT', 'SUBMITTED', 'BUYER', 'Buyer submitted the brief.')
      `;
      await tx`
        insert into audit_log (actor_type, action, entity_type, entity_id, after, ip_hash)
        values ('BUYER', 'brief.submitted', 'BRIEF', ${id}, ${tx.json({ stage: "SUBMITTED" })}, ${ctx.ipHash ?? null})
      `;

      const admin = (await tx`
        select id from staff_users
        where is_active and deleted_at is null
        order by case role when 'ADMIN' then 0 else 1 end, created_at
        limit 1
      `)[0];
      if (admin) {
        await tx`
          insert into notifications (staff_user_id, type, title, body, entity_type, entity_id, action_url, dedupe_key)
          values (${admin.id}, 'BRIEF_NEW', ${`New brief ${brief.reference}`},
                  ${`${contact?.full_name ?? "A buyer"} at ${company?.name ?? "a company"} submitted a requirement.`},
                  'BRIEF', ${id}, ${`/admin/briefs/${id}`}, ${`brief-new:${id}`})
          on conflict (staff_user_id, dedupe_key) do nothing
        `;
      }
      await tx`
        insert into outbox (event_type, aggregate_type, aggregate_id, payload, dedupe_key)
        values ('email.brief_acknowledgment', 'BRIEF', ${id},
                ${tx.json({ briefId: id, to: contact?.email ?? null, reference: brief.reference, token: ctx.token ?? null, portalUrl: ctx.portalUrl ?? null, portalPending: ctx.portalPending === true, appUrl: ctx.appUrl ?? null })},
                ${`ack:${id}`})
        on conflict (dedupe_key) do nothing
      `;

      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${id}`;
      this.invalidateReadCache("dashboard", "pipeline");
      return mapBrief(rows[0]);
    });
  }

  async listBriefs(filter: BriefFilter): Promise<Paginated<Brief>> {
    const conds = [this.sql`b.deleted_at is null`];
    if (filter.stage) conds.push(this.sql`b.stage = ${filter.stage}`);
    if (filter.commercialStage) conds.push(this.sql`b.commercial_stage = ${filter.commercialStage}`);
    if (filter.ownerId) conds.push(this.sql`b.owner_id = ${filter.ownerId}`);
    if (filter.companyId) conds.push(this.sql`b.company_id = ${filter.companyId}`);
    if (filter.unassigned) conds.push(this.sql`b.owner_id is null`);
    if (filter.search) {
      const q = `%${filter.search}%`;
      conds.push(this.sql`(b.reference ilike ${q} or co.name ilike ${q} or ct.full_name ilike ${q} or ct.email ilike ${q})`);
    }
    const where = conds.slice(1).reduce((acc, cond) => this.sql`${acc} and ${cond}`, conds[0]!);
    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;
    const [rows, countRows] = await Promise.all([
      this.sql`
        select ${this.briefColumns} ${this.briefFrom}
        where ${where}
        order by b.last_activity_at desc
        limit ${limit}
        offset ${offset}
      `,
      this.sql`
        select count(*)::int as total ${this.briefFrom} where ${where}
      `,
    ]);
    return { items: rows.map(mapBrief), total: numRequired(countRows[0]?.total), offset, limit };
  }

  async deskQueue(limit = 60): Promise<DeskQueueRow[]> {
    const rows = await this.sql`
      select ${this.briefColumns} ${this.briefFrom}
      where b.deleted_at is null
        and b.stage not in ('COMPLETED', 'DECLINED', 'WITHDRAWN', 'ABANDONED', 'SPAM_REJECTED', 'ARCHIVED')
      order by b.last_activity_at desc
      limit ${limit}
    `;
    const queue: DeskQueueRow[] = rows.map((row) => {
      const brief = mapBrief(row);
      return { ...brief, slaState: slaState(brief.slaDueAt, brief.submittedAt), hoursRemaining: hoursRemaining(brief.slaDueAt) };
    });
    const order: Record<string, number> = { BREACHED: 0, AT_RISK: 1, ON_TRACK: 2, NONE: 3 };
    return queue.sort((a, b) => (order[a.slaState] ?? 9) - (order[b.slaState] ?? 9) || b.lastActivityAt.localeCompare(a.lastActivityAt));
  }

  async transitionBrief(input: { id: string; to: Stage; actorType: ActorType; actorId?: string; reason: string; extras?: TransitionExtras }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select * from briefs where id = ${input.id} and deleted_at is null for update`;
      const brief = current[0];
      if (!brief) throw new Error("Brief not found.");
      const consent = await tx`select 1 from consents where brief_id = ${input.id} and consent_type = 'PRIVACY' and granted limit 1`;
      const ctx: BriefContext = {
        completenessScore: Number(brief.completeness_score),
        ownerAssigned: Boolean(brief.owner_id),
        decisionRecorded: Boolean(input.extras?.decision),
        declineReason: input.extras?.declineReason,
        consentGranted: consent.length > 0,
        attachmentsClean: true,
        sampleApproved: Boolean(input.extras?.sampleApproved),
        termsAccepted: Boolean(input.extras?.termsAccepted),
        productionStarted: Boolean(input.extras?.productionStarted),
        reason: input.reason,
      };
      const result = canTransition(brief.stage as Stage, input.to, input.actorType, ctx);
      if (!result.allowed) throw new Error(result.message);

      const from = brief.stage as Stage;
      const nowIso = new Date().toISOString();
      const closed = TERMINAL_STAGES.includes(input.to);
      const slaDueAt =
        input.to === "NEEDS_INFO" ? addBusinessHours(nowIso, SLA_BUSINESS_HOURS.NEEDS_INFO).toISOString()
        : input.to === "UNDER_REVIEW" ? addBusinessHours(nowIso, SLA_BUSINESS_HOURS.UNDER_REVIEW).toISOString()
        : closed ? null
        : brief.sla_due_at;

      await tx`
        update briefs set
          stage = ${input.to},
          first_response_at = case when ${input.actorType === "staff"} and first_response_at is null then now() else first_response_at end,
          decline_reason = coalesce(${input.extras?.declineReason ?? null}, decline_reason),
          lost_note = coalesce(${input.extras?.declineReason ? input.reason : null}, lost_note),
          estimated_value = ${input.extras?.estimatedValue === undefined ? tx`estimated_value` : input.extras.estimatedValue},
          closed_at = ${closed ? nowIso : tx`closed_at`},
          sla_due_at = ${slaDueAt}
        where id = ${input.id}
      `;
      await tx`
        insert into stage_events (brief_id, from_stage, to_stage, actor_type, actor_id, reason)
        values (${input.id}, ${from}, ${input.to}, ${input.actorType.toUpperCase()}, ${input.actorId ?? null}, ${input.reason})
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values (${input.actorType.toUpperCase()}, ${input.actorId ?? null}, 'brief.transitioned', 'BRIEF', ${input.id},
                ${tx.json({ stage: from })}, ${tx.json({ stage: input.to, reason: input.reason })})
      `;
      if (input.to === "NEEDS_INFO") {
        await tx`
          insert into outbox (event_type, aggregate_type, aggregate_id, payload, dedupe_key)
          values ('email.brief_needs_info', 'BRIEF', ${input.id},
                  ${tx.json({
                    briefId: input.id,
                    to: (await tx`select email from contacts where id = ${brief.contact_id ?? null} limit 1`)[0]?.email ?? null,
                    reason: input.reason,
                  })},
                  ${`needs-info:${input.id}:${nowIso}`})
          on conflict (dedupe_key) do nothing
        `;
      }
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${input.id}`;
      this.invalidateReadCache("dashboard", "pipeline");
      return mapBrief(rows[0]);
    });
  }

  async assignBrief(input: { id: string; ownerId: string; actorId: string; reason: string }): Promise<Brief> {
    return this.sql.begin(async (tx: Tx) => {
      const current = await tx`select owner_id from briefs where id = ${input.id} and deleted_at is null for update`;
      if (!current[0]) throw new Error("Brief not found.");
      const from = current[0].owner_id as string | null;
      await tx`update briefs set owner_id = ${input.ownerId} where id = ${input.id}`;
      await tx`
        insert into ownership_events (brief_id, from_owner_id, to_owner_id, actor_id, reason)
        values (${input.id}, ${from}, ${input.ownerId}, ${input.actorId}, ${input.reason})
      `;
      await tx`
        insert into notifications (staff_user_id, type, title, body, entity_type, entity_id, action_url, dedupe_key)
        select ${input.ownerId}, 'BRIEF_ASSIGNED', 'Brief ' || b.reference || ' assigned to you', ${input.reason},
               'BRIEF', b.id, ${`/admin/briefs/${input.id}`}, ${`assigned:${input.id}:${input.ownerId}`}
        from briefs b where b.id = ${input.id}
        on conflict (staff_user_id, dedupe_key) do nothing
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'brief.assigned', 'BRIEF', ${input.id},
                ${tx.json({ ownerId: from })}, ${tx.json({ ownerId: input.ownerId, reason: input.reason })})
      `;
      const rows = await tx`select ${this.briefColumns} ${this.briefFrom} where b.id = ${input.id}`;
      this.invalidateReadCache("dashboard");
      return mapBrief(rows[0]);
    });
  }

  async setNextAction(id: string, nextActionAt: string | null): Promise<void> {
    await this.sql`update briefs set next_action_at = ${nextActionAt} where id = ${id}`;
  }

  async listStageEvents(briefId: string): Promise<BriefEvent[]> {
    const rows = await this.sql`
      select e.*, u.full_name as actor_name
      from stage_events e
      left join staff_users u on u.id = e.actor_id
      where e.brief_id = ${briefId}
      order by e.created_at desc
    `;
    return rows.map((r) => ({
      id: r.id,
      fromStage: r.from_stage ?? null,
      toStage: r.to_stage,
      actorType: r.actor_type,
      actorId: r.actor_id ?? null,
      actorName: r.actor_name ?? null,
      reason: r.reason ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async listMessages(briefId: string): Promise<BriefMessage[]> {
    const rows = await this.sql`
      select * from messages where brief_id = ${briefId} order by created_at asc
    `;
    return rows.map((r) => ({
      id: r.id,
      direction: r.direction,
      channel: r.channel,
      authorType: r.author_type,
      authorId: r.author_id ?? null,
      subject: r.subject ?? null,
      bodyText: r.body_text,
      deliveryStatus: r.delivery_status,
      sentAt: iso(r.sent_at),
      createdAt: isoRequired(r.created_at),
    }));
  }

  async addMessage(input: { briefId: string; direction: BriefMessage["direction"]; channel?: BriefMessage["channel"]; authorType: BriefMessage["authorType"]; authorId?: string; subject?: string; bodyText: string; deliveryStatus?: string }): Promise<BriefMessage> {
    return this.sql.begin(async (tx: Tx) => {
      const rows = await tx`
        insert into messages (brief_id, direction, channel, author_type, author_id, subject, body_text, delivery_status, sent_at)
        values (${input.briefId}, ${input.direction}, ${input.channel ?? "EMAIL"}, ${input.authorType},
                ${input.authorId ?? null}, ${input.subject ?? null}, ${input.bodyText},
                ${input.deliveryStatus ?? "QUEUED"}, ${input.deliveryStatus === "SENT" || input.deliveryStatus === "DELIVERED" ? new Date().toISOString() : null})
        returning *
      `;
      await tx`update briefs set last_contacted_at = now(), last_activity_at = now() where id = ${input.briefId}`;
      const r = rows[0]!;
      return {
        id: r.id,
        direction: r.direction,
        channel: r.channel,
        authorType: r.author_type,
        authorId: r.author_id ?? null,
        subject: r.subject ?? null,
        bodyText: r.body_text,
        deliveryStatus: r.delivery_status,
        sentAt: iso(r.sent_at),
        createdAt: isoRequired(r.created_at),
      };
    });
  }

  async markMessageStatus(id: string, status: "QUEUED" | "SENT" | "DELIVERED" | "FAILED"): Promise<void> {
    await this.sql`
      update messages set
        delivery_status = ${status},
        sent_at = case when ${status} in ('SENT', 'DELIVERED') then coalesce(sent_at, now()) else sent_at end
      where id = ${id}
    `;
  }

  async pipeline(): Promise<PipelineRow[]> {
    return this.cachedRead("pipeline", 2500, async () => {
      const rows = await this.sql`select * from v_pipeline_summary order by sort_order`;
      return rows.map((r) => ({
        code: r.code,
        label: r.label,
        sortOrder: numRequired(r.sort_order),
        probability: numRequired(r.probability),
        isWon: Boolean(r.is_won),
        isLost: Boolean(r.is_lost),
        isPipelineActive: Boolean(r.is_pipeline_active),
        briefCount: numRequired(r.brief_count),
        totalValue: numRequired(r.total_value),
        weightedValue: numRequired(r.weighted_value),
      }));
    });
  }

  async dashboard(): Promise<DashboardStats> {
    return this.cachedRead("dashboard", 2500, async () => {
      const [briefAgg, slaAgg, taskAgg, pipelineAgg] = await Promise.all([
        this.sql`
          select
            count(*) filter (where stage not in ('COMPLETED','DECLINED','WITHDRAWN','ABANDONED','SPAM_REJECTED','ARCHIVED'))::int as open_briefs,
            count(*) filter (where submitted_at >= now() - interval '7 days')::int as new_this_week,
            count(*) filter (where stage in ('QUALIFIED','SAMPLING','COSTING','COMMITTED','IN_PRODUCTION') and stage_entered_at >= now() - interval '30 days')::int as qualified_month,
            count(*) filter (where stage = 'COMPLETED' and closed_at >= now() - interval '30 days')::int as won_month,
            count(*) filter (where owner_id is null and stage not in ('COMPLETED','DECLINED','WITHDRAWN','ABANDONED','SPAM_REJECTED','ARCHIVED'))::int as unassigned,
            coalesce(sum(estimated_value) filter (where commercial_stage not in ('WON','LOST','DORMANT','ARCHIVED')), 0) as open_value
          from briefs
          where deleted_at is null
        `,
        this.sql`
          select
            count(*) filter (where sla_state = 'AT_RISK')::int as at_risk,
            count(*) filter (where sla_state = 'BREACHED')::int as breached
          from v_brief_sla
        `,
        this.sql`
          select
            count(*)::int as open_tasks,
            count(*) filter (where due_at is not null and due_at < now())::int as overdue_tasks
          from tasks
          where status in ('OPEN', 'IN_PROGRESS')
        `,
        this.sql`
          select coalesce(sum(weighted_value), 0) as weighted_value
          from v_pipeline_summary
        `,
      ]);
      const b = briefAgg[0];
      const s = slaAgg[0];
      const t = taskAgg[0];
      const p = pipelineAgg[0];
      return {
        openBriefs: numRequired(b?.open_briefs),
        newThisWeek: numRequired(b?.new_this_week),
        slaAtRisk: numRequired(s?.at_risk),
        slaBreached: numRequired(s?.breached),
        qualifiedThisMonth: numRequired(b?.qualified_month),
        wonThisMonth: numRequired(b?.won_month),
        openPipelineValue: numRequired(b?.open_value),
        weightedPipelineValue: numRequired(p?.weighted_value),
        unassigned: numRequired(b?.unassigned),
        openTasks: numRequired(t?.open_tasks),
        overdueTasks: numRequired(t?.overdue_tasks),
      };
    });
  }

  /* ------------------------------------------------------------ companies */

  async listCompanies(search?: string): Promise<CompanySummary[]> {
    const q = search ? `%${search}%` : null;
    const rows = q
      ? await this.sql`select * from v_company_360 where name ilike ${q} or domain ilike ${q} order by name limit 250`
      : await this.sql`select * from v_company_360 order by name limit 250`;
    return rows.map(mapCompany);
  }

  async getCompany(id: string): Promise<CompanySummary | null> {
    const rows = await this.sql`select * from v_company_360 where company_id = ${id}`;
    return rows[0] ? mapCompany(rows[0]) : null;
  }

  async createCompany(input: { name: string; countryCode: string; website?: string; industry?: string; ownerId?: string }): Promise<Company> {
    const domain = domainOf(input.website);
    if (domain) {
      const existing = await this.sql`
        select * from companies where domain = ${domain} and deleted_at is null and merged_into_id is null limit 1
      `;
      if (existing[0]) return mapCompanyBase(existing[0]);
    }
    const rows = await this.sql`
      insert into companies (name, country_code, website, domain, industry, source, owner_id)
      values (${input.name.trim()}, ${input.countryCode.toUpperCase()}, ${input.website ?? null},
              ${domain}, ${input.industry ?? null}, 'Manual', ${input.ownerId ?? null})
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("Could not create the company record.");
    return mapCompanyBase(row);
  }

  async updateCompany(id: string, patch: Partial<{ name: string; website: string; industry: string; countryCode: string; ownerId: string | null }>): Promise<Company> {
    const rows = await this.sql`
      update companies set
        name = coalesce(${patch.name ?? null}, name),
        website = ${patch.website === undefined ? this.sql`website` : patch.website},
        domain = ${patch.website === undefined ? this.sql`domain` : domainOf(patch.website)},
        industry = ${patch.industry === undefined ? this.sql`industry` : patch.industry},
        country_code = coalesce(${patch.countryCode?.toUpperCase() ?? null}, country_code),
        owner_id = ${patch.ownerId === undefined ? this.sql`owner_id` : patch.ownerId}
      where id = ${id}
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("Company not found.");
    return mapCompanyBase(row);
  }

  /* -------------------------------------------------------------- contacts */

  async listContacts(search?: string, companyId?: string): Promise<Contact[]> {
    const conds = [this.sql`ct.deleted_at is null and ct.merged_into_id is null`];
    if (companyId) conds.push(this.sql`ct.company_id = ${companyId}`);
    if (search) {
      const q = `%${search}%`;
      conds.push(this.sql`(ct.full_name ilike ${q} or ct.email ilike ${q} or co.name ilike ${q})`);
    }
    const where = conds.slice(1).reduce((acc, cond) => this.sql`${acc} and ${cond}`, conds[0]!);
    const rows = await this.sql`
      select ct.*, co.name as company_name from contacts ct
      left join companies co on co.id = ct.company_id
      where ${where}
      order by ct.full_name
      limit 250
    `;
    return rows.map(mapContact);
  }

  async createContact(input: { companyId?: string; fullName: string; email: string; phone?: string; roleTitle?: string }): Promise<Contact> {
    const existing = await this.sql`
      select * from contacts
      where email = ${input.email} and company_id is not distinct from ${input.companyId ?? null}
        and deleted_at is null and merged_into_id is null
      limit 1
    `;
    if (existing[0]) return mapContact(existing[0]);
    const primary = input.companyId
      ? (await this.sql`select 1 from contacts where company_id = ${input.companyId} and is_primary and deleted_at is null limit 1`).length === 0
      : true;
    const rows = await this.sql`
      insert into contacts (company_id, full_name, email, phone, role_title, is_primary)
      values (${input.companyId ?? null}, ${input.fullName.trim()}, ${input.email.trim()},
              ${input.phone ?? null}, ${input.roleTitle ?? null}, ${primary})
      returning *
    `;
    if (!rows[0]) throw new Error("Could not create the contact record.");
    return mapContact(rows[0]);
  }

  async updateContact(
    id: string,
    patch: Partial<{ fullName: string; email: string; phone: string | null; roleTitle: string | null; isPrimary: boolean }>,
  ): Promise<Contact> {
    return this.sql.begin(async (tx: Tx) => {
      const existing = await tx`select * from contacts where id = ${id} and deleted_at is null limit 1`;
      const current = existing[0];
      if (!current) throw new Error("Contact not found.");
      if (patch.isPrimary && current.company_id) {
        await tx`update contacts set is_primary = false where company_id = ${current.company_id} and id <> ${id}`;
      }
      const rows = await tx`
        update contacts set
          full_name = coalesce(${patch.fullName ?? null}, full_name),
          email = coalesce(${patch.email ?? null}, email),
          phone = ${patch.phone === undefined ? tx`phone` : patch.phone},
          role_title = ${patch.roleTitle === undefined ? tx`role_title` : patch.roleTitle},
          is_primary = ${patch.isPrimary === undefined ? tx`is_primary` : patch.isPrimary}
        where id = ${id}
        returning *
      `;
      return mapContact(rows[0]!);
    });
  }

  /* ------------------------------------------------- activities and tasks */

  async listActivities(filter: { briefId?: string; companyId?: string; contactId?: string; limit?: number }): Promise<Activity[]> {
    const conds = [this.sql`true`];
    if (filter.briefId) conds.push(this.sql`a.brief_id = ${filter.briefId}`);
    if (filter.companyId) conds.push(this.sql`a.company_id = ${filter.companyId}`);
    if (filter.contactId) conds.push(this.sql`a.contact_id = ${filter.contactId}`);
    const where = conds.slice(1).reduce((acc, c) => this.sql`${acc} and ${c}`, conds[0]!);
    const rows = await this.sql`
      select a.*, u.full_name as owner_name
      from activities a left join staff_users u on u.id = a.owner_id
      where ${where}
      order by a.occurred_at desc
      limit ${filter.limit ?? 50}
    `;
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      direction: r.direction,
      visibility: r.visibility,
      subject: r.subject ?? null,
      body: r.body ?? null,
      briefId: r.brief_id ?? null,
      companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null,
      occurredAt: isoRequired(r.occurred_at),
      durationMinutes: num(r.duration_minutes),
      ownerId: r.owner_id ?? null,
      ownerName: r.owner_name ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async createActivity(input: NewActivity & { ownerId: string }): Promise<Activity> {
    const rows = await this.sql`
      insert into activities (type, direction, visibility, subject, body, brief_id, company_id, contact_id, occurred_at, duration_minutes, owner_id, created_by)
      values (${input.type}, ${input.direction ?? "INTERNAL"}, ${input.visibility ?? "TEAM"},
              ${input.subject ?? null}, ${input.body ?? null}, ${input.briefId ?? null}, ${input.companyId ?? null},
              ${input.contactId ?? null}, ${input.occurredAt ?? new Date().toISOString()},
              ${input.durationMinutes ?? null}, ${input.ownerId}, ${input.ownerId})
      returning *
    `;
    const r = rows[0]!;
    return {
      id: r.id, type: r.type, direction: r.direction, visibility: r.visibility,
      subject: r.subject ?? null, body: r.body ?? null, briefId: r.brief_id ?? null,
      companyId: r.company_id ?? null, contactId: r.contact_id ?? null,
      occurredAt: isoRequired(r.occurred_at), durationMinutes: num(r.duration_minutes),
      ownerId: r.owner_id ?? null, createdAt: isoRequired(r.created_at),
    };
  }

  async listTasks(filter: { assigneeId?: string; status?: TaskStatus; briefId?: string; companyId?: string; limit?: number }): Promise<Task[]> {
    const conds = [this.sql`true`];
    if (filter.assigneeId) conds.push(this.sql`t.assignee_id = ${filter.assigneeId}`);
    if (filter.status) conds.push(this.sql`t.status = ${filter.status}`);
    if (filter.briefId) conds.push(this.sql`t.brief_id = ${filter.briefId}`);
    if (filter.companyId) conds.push(this.sql`t.company_id = ${filter.companyId}`);
    const where = conds.slice(1).reduce((acc, c) => this.sql`${acc} and ${c}`, conds[0]!);
    const rows = await this.sql`
      select t.*, u.full_name as assignee_name, b.reference as brief_reference
      from tasks t
      left join staff_users u on u.id = t.assignee_id
      left join briefs b on b.id = t.brief_id
      where ${where}
      order by t.due_at asc nulls last
      limit ${filter.limit ?? 100}
    `;
    return rows.map((r) => ({
      id: r.id, title: r.title, description: r.description ?? null, status: r.status,
      priority: r.priority, briefId: r.brief_id ?? null, companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null, assigneeId: r.assignee_id ?? null,
      assigneeName: r.assignee_name ?? null, briefReference: r.brief_reference ?? null,
      dueAt: iso(r.due_at), completedAt: iso(r.completed_at), createdAt: isoRequired(r.created_at),
    }));
  }

  async countOverdueTasks(assigneeId: string): Promise<number> {
    const rows = await this.sql`
      select count(*)::int as count
      from tasks
      where assignee_id = ${assigneeId}
        and status in ('OPEN', 'IN_PROGRESS')
        and due_at < now()
    `;
    return Number(rows[0]?.count ?? 0);
  }

  async createTask(input: NewTask & { createdBy: string }): Promise<Task> {
    const rows = await this.sql`
      insert into tasks (title, description, priority, brief_id, company_id, contact_id, assignee_id, created_by, due_at)
      values (${input.title}, ${input.description ?? null}, ${input.priority ?? "NORMAL"},
              ${input.briefId ?? null}, ${input.companyId ?? null}, ${input.contactId ?? null},
              ${input.assigneeId ?? input.createdBy}, ${input.createdBy}, ${input.dueAt ?? null})
      returning *
    `;
    const r = rows[0]!;
    this.invalidateReadCache("dashboard");
    return {
      id: r.id, title: r.title, description: r.description ?? null, status: r.status,
      priority: r.priority, briefId: r.brief_id ?? null, companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null, assigneeId: r.assignee_id ?? null,
      dueAt: iso(r.due_at), completedAt: iso(r.completed_at), createdAt: isoRequired(r.created_at),
    };
  }

  async updateTask(id: string, patch: { status?: TaskStatus; assigneeId?: string | null; dueAt?: string | null; priority?: Priority }): Promise<Task> {
    const rows = await this.sql`
      update tasks set
        status = coalesce(${patch.status ?? null}, status),
        completed_at = case
          when ${patch.status ?? null} = 'DONE' then coalesce(completed_at, now())
          when ${patch.status ?? null} is null then completed_at
          else null
        end,
        assignee_id = ${patch.assigneeId === undefined ? this.sql`assignee_id` : patch.assigneeId},
        due_at = ${patch.dueAt === undefined ? this.sql`due_at` : patch.dueAt},
        priority = coalesce(${patch.priority ?? null}, priority)
      where id = ${id}
      returning *
    `;
    const r = rows[0];
    if (!r) throw new Error("Task not found.");
    this.invalidateReadCache("dashboard");
    return {
      id: r.id, title: r.title, description: r.description ?? null, status: r.status,
      priority: r.priority, briefId: r.brief_id ?? null, companyId: r.company_id ?? null,
      contactId: r.contact_id ?? null, assigneeId: r.assignee_id ?? null,
      dueAt: iso(r.due_at), completedAt: iso(r.completed_at), createdAt: isoRequired(r.created_at),
    };
  }

  /* ------------------------------------------------------------- knowledge */

  async listApprovedSources(): Promise<KbSource[]> {
    return this.cachedRead("kb:approved", 10000, async () => {
      const rows = await this.sql`
        select * from kb_sources where status = 'APPROVED' order by category, title
      `;
      return rows.map((r) => ({
        id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
        version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
      }));
    });
  }

  async listAllKbSources(): Promise<KbSource[]> {
    const rows = await this.sql`
      select * from kb_sources order by category, slug, version desc
    `;
    return rows.map((r) => ({
      id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
      version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
    }));
  }

  async saveKbSource(input: { id?: string; slug: string; title: string; category: string; body: string; status: KbSource["status"]; actorId: string }): Promise<KbSource> {
    const slug = input.slug.trim().toLowerCase();
    const approvedOn = input.status === "APPROVED" ? new Date().toISOString().slice(0, 10) : null;
    return this.sql.begin(async (tx: Tx) => {
      if (input.status === "APPROVED") {
        await tx`update kb_sources set status = 'RETIRED' where slug = ${slug} and status = 'APPROVED'`;
      }
      const verRows = await tx`select coalesce(max(version), 0)::int as mv from kb_sources where slug = ${slug}`;
      const nextVersion = numRequired(verRows[0]?.mv) + 1;
      const inserted = await tx`
        insert into kb_sources (slug, title, category, body, version, status, approved_by, approved_on, supersedes_id)
        values (
          ${slug},
          ${input.title.trim()},
          ${input.category},
          ${input.body.trim()},
          ${nextVersion},
          ${input.status},
          ${input.status === "APPROVED" ? input.actorId : null},
          ${approvedOn},
          ${input.id ?? null}
        )
        returning *
      `;
      const r = inserted[0]!;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after)
        values ('STAFF', ${input.actorId}, 'kb.saved', 'KB_SOURCE', ${r.id},
                ${tx.json({ slug, status: input.status, version: nextVersion })})
      `;
      this.invalidateReadCache("kb:approved");
      return {
        id: r.id, slug: r.slug, title: r.title, category: r.category, body: r.body,
        version: Number(r.version), status: r.status, approvedOn: r.approved_on ? String(r.approved_on) : null, locale: r.locale,
      };
    });
  }

  async searchKnowledge(query: string, limit: number): Promise<KbMatch[]> {
    const sources = await this.listApprovedSources();
    return searchApprovedKnowledge(sources, query, limit);
  }

  /* ------------------------------------------------------------- assistant */

  async createAssistantSession(input: { source: string; ipHash?: string }): Promise<{ id: string }> {
    const rows = await this.sql`
      insert into assistant_sessions (source, ip_hash) values (${input.source}, ${input.ipHash ?? null}) returning id
    `;
    return { id: rows[0]!.id as string };
  }

  async assistantSessionExists(id: string): Promise<boolean> {
    const rows = await this.sql`select 1 from assistant_sessions where id = ${id} limit 1`;
    return rows.length > 0;
  }

  async appendAssistantMessage(input: { sessionId: string; role: "USER" | "ASSISTANT" | "SYSTEM"; content: string; citations?: string[]; fallbackReason?: string | null; latencyMs?: number }): Promise<void> {
    const ids = input.citations ?? [];
    const citationIds = ids.length ? ids : this.sql`'{}'::uuid[]`;
    await this.sql`
      insert into assistant_messages (session_id, role, content, retrieved_chunk_ids, fallback_reason, latency_ms, prompt_version)
      values (${input.sessionId}, ${input.role}, ${input.content}, ${citationIds},
              ${input.fallbackReason ?? null}, ${input.latencyMs ?? null}, '2026-12-15.1')
    `;
  }

  async assistantMessages(sessionId: string): Promise<Array<{ role: string; content: string; createdAt: string }>> {
    const rows = await this.sql`
      select role, content, created_at from assistant_messages where session_id = ${sessionId} order by created_at
    `;
    return rows.map((r) => ({ role: r.role, content: r.content, createdAt: isoRequired(r.created_at) }));
  }

  async assistantFallbackRate(): Promise<number> {
    const rows = await this.sql`
      select
        count(*) filter (where role = 'ASSISTANT')::int as answers,
        count(*) filter (where role = 'ASSISTANT' and fallback_reason is not null)::int as fallbacks
      from assistant_messages
    `;
    const answers = numRequired(rows[0]?.answers);
    return answers === 0 ? 0 : numRequired(rows[0]?.fallbacks) / answers;
  }

  /* --------------------------------------------------------- notifications */

  async listNotifications(staffUserId: string, limit = 20): Promise<Notification[]> {
    const rows = await this.sql`
      select * from notifications where staff_user_id = ${staffUserId} order by created_at desc limit ${limit}
    `;
    return rows.map((r) => ({
      id: r.id, type: r.type, title: r.title, body: r.body ?? null,
      actionUrl: r.action_url ?? null, readAt: iso(r.read_at), createdAt: isoRequired(r.created_at),
    }));
  }

  async markNotificationRead(id: string, staffUserId: string): Promise<void> {
    await this.sql`update notifications set read_at = now() where id = ${id} and staff_user_id = ${staffUserId} and read_at is null`;
  }

  async createNotification(input: { staffUserId: string; type: string; title: string; body?: string; entityType?: string; entityId?: string; actionUrl?: string; dedupeKey: string }): Promise<void> {
    await this.sql`
      insert into notifications (staff_user_id, type, title, body, entity_type, entity_id, action_url, dedupe_key)
      values (${input.staffUserId}, ${input.type}, ${input.title}, ${input.body ?? null},
              ${input.entityType ?? null}, ${input.entityId ?? null}, ${input.actionUrl ?? null}, ${input.dedupeKey})
      on conflict (staff_user_id, dedupe_key) do nothing
    `;
  }

  /* --------------------------------------------------------------- outbox */

  async enqueue(input: { eventType: string; aggregateType?: string; aggregateId?: string; payload: Record<string, unknown>; dedupeKey: string }): Promise<void> {
    await this.sql`
      insert into outbox (event_type, aggregate_type, aggregate_id, payload, dedupe_key)
      values (${input.eventType}, ${input.aggregateType ?? null}, ${input.aggregateId ?? null},
              ${this.sql.json(input.payload as never)}, ${input.dedupeKey})
      on conflict (dedupe_key) do nothing
    `;
  }

  async claimOutbox(limit: number, workerId: string): Promise<OutboxEvent[]> {
    const rows = await this.sql`
      update outbox set
        status = 'PROCESSING',
        attempts = attempts + 1,
        locked_at = now(),
        locked_by = ${workerId}
      where id in (
        select id from outbox
        where status in ('PENDING', 'FAILED') and run_at <= now()
        order by run_at
        limit ${limit}
        for update skip locked
      )
      returning *
    `;
    return rows.map((r) => ({
      id: r.id, eventType: r.event_type, aggregateType: r.aggregate_type ?? null,
      aggregateId: r.aggregate_id ?? null, payload: r.payload ?? {},
      dedupeKey: r.dedupe_key, attempts: Number(r.attempts), maxAttempts: Number(r.max_attempts),
    }));
  }

  async completeOutbox(id: string): Promise<void> {
    await this.sql`update outbox set status = 'DONE', processed_at = now(), locked_at = null, locked_by = null where id = ${id}`;
  }

  async failOutbox(id: string, error: string): Promise<void> {
    await this.sql`
      update outbox set
        status = case when attempts >= max_attempts then 'DEAD'::outbox_status else 'FAILED'::outbox_status end,
        last_error = ${error.slice(0, 2000)},
        run_at = case when attempts >= max_attempts then run_at else now() + (least(300, power(2, attempts)::int) || ' seconds')::interval end,
        locked_at = null,
        locked_by = null
      where id = ${id}
    `;
  }

  /* ----------------------------------------------- quotations and revisions */

  async listQuotations(filter: { briefId?: string; companyId?: string }): Promise<Quotation[]> {
    const rows = await this.sql`
      select * from quotations
      where (${filter.briefId ?? null}::uuid is null or brief_id = ${filter.briefId ?? null}::uuid)
        and (${filter.companyId ?? null}::uuid is null or company_id = ${filter.companyId ?? null}::uuid)
      order by created_at desc
    `;
    return rows.map(mapQuotation);
  }

  async getQuotation(id: string): Promise<Quotation | null> {
    const rows = await this.sql`select * from quotations where id = ${id} limit 1`;
    return rows[0] ? mapQuotation(rows[0]) : null;
  }

  async createQuotation(input: NewQuotationInput): Promise<{ quotation: Quotation; revision: QuotationRevision }> {
    return this.sql.begin(async (tx: Tx) => {
      const status: QuotationStatus = input.status === "DRAFT" ? "DRAFT" : "ISSUED";
      const inserted = await tx`
        insert into quotations (quotation_number, brief_id, company_id, currency, current_revision, status, created_by)
        values (${input.quotationNumber.trim()}, ${input.briefId}, ${input.companyId}, ${input.currency.toUpperCase()}, 1, ${status}, ${input.createdBy})
        returning *
      `;
      const quotation = mapQuotation(inserted[0]);
      const revRows = await tx`
        insert into quotation_revisions (quotation_id, revision, status, currency, content, created_by)
        values (${quotation.id}, 1, ${status}, ${quotation.currency}, ${tx.json(input.content as never)}, ${input.createdBy})
        returning *
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after)
        values ('STAFF', ${input.createdBy}, 'quotation.created', 'QUOTATION', ${quotation.id},
                ${tx.json({ quotationNumber: quotation.quotationNumber, revision: 1, status })})
      `;
      return { quotation, revision: mapQuotationRevision(revRows[0]) };
    });
  }

  async reviseQuotation(input: { quotationId: string; actorId: string; content: QuotationContent }): Promise<{ quotation: Quotation; revision: QuotationRevision }> {
    return this.sql.begin(async (tx: Tx) => {
      const currentRows = await tx`select * from quotations where id = ${input.quotationId} for update`;
      const current = currentRows[0];
      if (!current) throw new Error("Quotation not found.");
      const maxRows = await tx`
        select coalesce(max(revision), 0)::int as max_revision
        from quotation_revisions where quotation_id = ${input.quotationId}
      `;
      const nextRevision = numRequired(maxRows[0]?.max_revision) + 1;
      await tx`
        update quotation_revisions
        set status = 'SUPERSEDED'
        where quotation_id = ${input.quotationId} and status = 'ISSUED'
      `;
      const revRows = await tx`
        insert into quotation_revisions (quotation_id, revision, status, currency, content, created_by)
        values (${input.quotationId}, ${nextRevision}, 'ISSUED', ${current.currency}, ${tx.json(input.content as never)}, ${input.actorId})
        returning *
      `;
      const updated = await tx`
        update quotations
        set current_revision = ${nextRevision}, status = 'ISSUED'
        where id = ${input.quotationId}
        returning *
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'quotation.revised', 'QUOTATION', ${input.quotationId},
                ${tx.json({ currentRevision: current.current_revision })},
                ${tx.json({ revision: nextRevision, status: "ISSUED" })})
      `;
      return { quotation: mapQuotation(updated[0]), revision: mapQuotationRevision(revRows[0]) };
    });
  }

  async listQuotationRevisions(quotationId: string): Promise<QuotationRevision[]> {
    const rows = await this.sql`
      select * from quotation_revisions where quotation_id = ${quotationId} order by revision desc
    `;
    return rows.map(mapQuotationRevision);
  }

  async getQuotationRevision(quotationId: string, revision: number): Promise<QuotationRevision | null> {
    const rows = await this.sql`
      select * from quotation_revisions
      where quotation_id = ${quotationId} and revision = ${revision}
      limit 1
    `;
    return rows[0] ? mapQuotationRevision(rows[0]) : null;
  }

  async approveQuotation(input: { quotationId: string; revision: number; customerUserId: string; termsRef: string }): Promise<QuotationRevision> {
    return this.sql.begin(async (tx: Tx) => {
      const quotationRows = await tx`select * from quotations where id = ${input.quotationId} for update`;
      const quotation = quotationRows[0];
      if (!quotation) throw new Error("Quotation not found.");
      const revisionRows = await tx`
        select * from quotation_revisions
        where quotation_id = ${input.quotationId} and revision = ${input.revision}
        for update
      `;
      const revision = revisionRows[0];
      if (!revision) throw new Error("Quotation revision not found.");
      if (revision.status === "APPROVED") throw new Error("This quotation revision is already approved and immutable.");
      if (revision.status !== "ISSUED") throw new Error("Only an issued quotation revision can be approved.");
      if (Number(quotation.current_revision) !== Number(revision.revision)) throw new Error("A newer quotation revision has been issued.");
      const updated = await tx`
        update quotation_revisions
        set status = 'APPROVED', approved_by_customer_user_id = ${input.customerUserId},
            approved_at = now(), approval_terms_ref = ${input.termsRef}
        where id = ${revision.id}
        returning *
      `;
      await tx`update quotations set status = 'APPROVED' where id = ${input.quotationId}`;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('BUYER', ${input.customerUserId}, 'quotation.approved', 'QUOTATION', ${input.quotationId},
                ${tx.json({ status: revision.status })},
                ${tx.json({ revision: revision.revision, status: "APPROVED", termsRef: input.termsRef })})
      `;
      return mapQuotationRevision(updated[0]);
    });
  }

  async rejectQuotation(input: { quotationId: string; revision: number; customerUserId: string; reason: string }): Promise<QuotationRevision> {
    return this.sql.begin(async (tx: Tx) => {
      const quotationRows = await tx`select * from quotations where id = ${input.quotationId} for update`;
      const quotation = quotationRows[0];
      if (!quotation) throw new Error("Quotation not found.");
      const revisionRows = await tx`
        select * from quotation_revisions
        where quotation_id = ${input.quotationId} and revision = ${input.revision}
        for update
      `;
      const revision = revisionRows[0];
      if (!revision) throw new Error("Quotation revision not found.");
      if (revision.status === "APPROVED") throw new Error("An approved quotation revision is immutable.");
      if (revision.status !== "ISSUED") throw new Error("Only an issued quotation revision can be rejected.");
      if (Number(quotation.current_revision) !== Number(revision.revision)) throw new Error("A newer quotation revision has been issued.");
      const updated = await tx`
        update quotation_revisions
        set status = 'REJECTED', rejection_reason = ${input.reason}
        where id = ${revision.id}
        returning *
      `;
      await tx`update quotations set status = 'REJECTED' where id = ${input.quotationId}`;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after)
        values ('BUYER', ${input.customerUserId}, 'quotation.rejected', 'QUOTATION', ${input.quotationId},
                ${tx.json({ revision: revision.revision, status: "REJECTED", reason: input.reason })})
      `;
      return mapQuotationRevision(updated[0]);
    });
  }

  /* ------------------------------------------------------ orders & invoices */

  async listOrders(filter: { companyId?: string; briefId?: string }): Promise<OrderRecord[]> {
    const rows = await this.sql`
      select * from orders
      where (${filter.companyId ?? null}::uuid is null or company_id = ${filter.companyId ?? null}::uuid)
        and (${filter.briefId ?? null}::uuid is null or brief_id = ${filter.briefId ?? null}::uuid)
      order by created_at desc
    `;
    return rows.map(mapOrder);
  }

  async getOrder(id: string): Promise<OrderRecord | null> {
    const rows = await this.sql`select * from orders where id = ${id} limit 1`;
    return rows[0] ? mapOrder(rows[0]) : null;
  }

  async createOrder(input: NewOrderInput): Promise<OrderRecord> {
    const rows = await this.sql`
      insert into orders (
        order_number, company_id, brief_id, quotation_id, quotation_revision_id,
        status, production_stage, sample_status, inspection_status, shipment_status,
        carrier, tracking_number, estimated_delivery
      ) values (
        ${input.orderNumber.trim()}, ${input.companyId}, ${input.briefId ?? null}, ${input.quotationId ?? null}, ${input.quotationRevisionId ?? null},
        ${input.status ?? "CONFIRMED"}, ${input.productionStage ?? "Not started"}, ${input.sampleStatus ?? "Pending"},
        ${input.inspectionStatus ?? "Not scheduled"}, ${input.shipmentStatus ?? "Not shipped"},
        ${input.carrier ?? null}, ${input.trackingNumber ?? null}, ${input.estimatedDelivery ?? null}
      )
      returning *
    `;
    return mapOrder(rows[0]!);
  }

  async updateOrderMilestones(input: { id: string; actorId: string; status?: OrderStatus; productionStage?: string; sampleStatus?: string; inspectionStatus?: string; shipmentStatus?: string; carrier?: string; trackingNumber?: string; estimatedDelivery?: string }): Promise<OrderRecord> {
    return this.sql.begin(async (tx: Tx) => {
      const currentRows = await tx`select * from orders where id = ${input.id} for update`;
      const current = currentRows[0];
      if (!current) throw new Error("Order not found.");
      const rows = await tx`
        update orders set
          status = coalesce(${input.status ?? null}, status),
          production_stage = coalesce(${input.productionStage ?? null}, production_stage),
          sample_status = coalesce(${input.sampleStatus ?? null}, sample_status),
          inspection_status = coalesce(${input.inspectionStatus ?? null}, inspection_status),
          shipment_status = coalesce(${input.shipmentStatus ?? null}, shipment_status),
          carrier = coalesce(${input.carrier ?? null}, carrier),
          tracking_number = coalesce(${input.trackingNumber ?? null}, tracking_number),
          estimated_delivery = coalesce(${input.estimatedDelivery ?? null}::date, estimated_delivery)
        where id = ${input.id}
        returning *
      `;
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after)
        values ('STAFF', ${input.actorId}, 'order.milestones_updated', 'ORDER', ${input.id},
                ${tx.json({
                  status: current.status,
                  productionStage: current.production_stage,
                  sampleStatus: current.sample_status,
                  inspectionStatus: current.inspection_status,
                  shipmentStatus: current.shipment_status,
                })},
                ${tx.json({
                  status: rows[0].status,
                  productionStage: rows[0].production_stage,
                  sampleStatus: rows[0].sample_status,
                  inspectionStatus: rows[0].inspection_status,
                  shipmentStatus: rows[0].shipment_status,
                })})
      `;
      return mapOrder(rows[0]);
    });
  }

  async listInvoices(filter: { companyId?: string; briefId?: string; orderId?: string }): Promise<Invoice[]> {
    const rows = await this.sql`
      select * from invoices
      where (${filter.companyId ?? null}::uuid is null or company_id = ${filter.companyId ?? null}::uuid)
        and (${filter.briefId ?? null}::uuid is null or brief_id = ${filter.briefId ?? null}::uuid)
        and (${filter.orderId ?? null}::uuid is null or order_id = ${filter.orderId ?? null}::uuid)
      order by issued_at desc
    `;
    return rows.map(mapInvoice);
  }

  async getInvoice(id: string): Promise<Invoice | null> {
    const rows = await this.sql`select * from invoices where id = ${id} limit 1`;
    return rows[0] ? mapInvoice(rows[0]) : null;
  }

  async createInvoice(input: NewInvoiceInput): Promise<Invoice> {
    const rows = await this.sql`
      insert into invoices (invoice_number, company_id, order_id, brief_id, currency, amount, due_date, issued_at)
      values (${input.invoiceNumber.trim()}, ${input.companyId}, ${input.orderId ?? null}, ${input.briefId ?? null},
              ${input.currency.toUpperCase()}, ${input.amount}, ${input.dueDate ?? null}, ${input.issuedAt ?? new Date().toISOString()})
      returning *
    `;
    return mapInvoice(rows[0]!);
  }

  async markInvoicePaid(input: { invoiceId: string; actorId: string; amount: number; method: string; reference: string; note?: string; ipHash?: string }): Promise<{ invoice: Invoice; payment: Payment }> {
    const actorRows = await this.sql`
      select id, role from staff_users
      where id = ${input.actorId} and is_active and deleted_at is null
      limit 1
    `;
    const actor = actorRows[0];
    if (!actor || actor.role !== "MD") {
      await this.sql`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, after, ip_hash)
        values ('STAFF', ${input.actorId}, 'invoice.mark_paid_denied', 'INVOICE', ${input.invoiceId},
                ${this.sql.json({ reason: "role_not_authorized", role: actor?.role ?? null })},
                ${input.ipHash ?? null})
      `;
      throw new Error("Only the Super Admin (MD/CEO) may mark an invoice as paid.");
    }
    return this.sql.begin(async (tx: Tx) => {
      const invoiceRows = await tx`select * from invoices where id = ${input.invoiceId} for update`;
      const invoice = invoiceRows[0];
      if (!invoice) throw new Error("Invoice not found.");
      if (invoice.status === "PAID") throw new Error("This invoice is already marked paid.");
      if (invoice.status === "VOID") throw new Error("A void invoice cannot be paid.");
      if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Payment amount must be greater than zero.");
      const paymentRows = await tx`
        insert into payments (invoice_id, amount, currency, method, reference, recorded_by_staff_id, note)
        values (${input.invoiceId}, ${input.amount}, ${invoice.currency}, ${input.method}, ${input.reference}, ${input.actorId}, ${input.note ?? null})
        returning *
      `;
      const totalRows = await tx`
        select coalesce(sum(amount), 0) as total from payments where invoice_id = ${input.invoiceId}
      `;
      const totalPaid = numRequired(totalRows[0]?.total);
      let updatedInvoice = invoice;
      if (totalPaid + 0.005 >= numRequired(invoice.amount)) {
        const updatedRows = await tx`
          update invoices
          set status = 'PAID', paid_at = now(), payment_reference = ${input.reference}
          where id = ${input.invoiceId}
          returning *
        `;
        updatedInvoice = updatedRows[0];
      }
      await tx`
        insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after, ip_hash)
        values ('STAFF', ${input.actorId}, 'invoice.payment_recorded', 'INVOICE', ${input.invoiceId},
                ${tx.json({ status: invoice.status })},
                ${tx.json({
                  status: updatedInvoice.status,
                  paymentId: paymentRows[0].id,
                  amount: input.amount,
                  method: input.method,
                  reference: input.reference,
                })},
                ${input.ipHash ?? null})
      `;
      return { invoice: mapInvoice(updatedInvoice), payment: mapPayment(paymentRows[0]) };
    });
  }

  async listPayments(invoiceId: string): Promise<Payment[]> {
    const rows = await this.sql`
      select * from payments where invoice_id = ${invoiceId} order by recorded_at asc
    `;
    return rows.map(mapPayment);
  }

  /* ---------------------------------------------------------- DPP module */

  async listDppParties(): Promise<DppParty[]> {
    const rows = await this.sql`select * from dpp_parties order by name`;
    return rows.map(mapDppParty);
  }

  async createDppParty(input: NewDppPartyInput): Promise<DppParty> {
    const rows = await this.sql`
      insert into dpp_parties (
        company_id, party_kind, name, external_reference, country_code, created_by
      ) values (
        ${input.companyId ?? null}, ${input.partyKind}, ${input.name.trim()},
        ${input.externalReference?.trim() || null}, ${input.countryCode?.toUpperCase() ?? null},
        ${input.createdBy}
      )
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("DPP party insert returned no row.");
    return mapDppParty(row);
  }

  async listDppFacilities(partyId?: string): Promise<DppFacility[]> {
    const rows = await this.sql`
      select * from dpp_facilities
      where (${partyId ?? null}::uuid is null or party_id = ${partyId ?? null}::uuid)
      order by name
    `;
    return rows.map(mapDppFacility);
  }

  async createDppFacility(input: NewDppFacilityInput): Promise<DppFacility> {
    const rows = await this.sql`
      insert into dpp_facilities (
        party_id, facility_code, name, country_code, external_reference, created_by
      ) values (
        ${input.partyId}, ${input.facilityCode?.trim() || null}, ${input.name.trim()},
        ${input.countryCode?.toUpperCase() ?? null}, ${input.externalReference?.trim() || null},
        ${input.createdBy}
      )
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("DPP facility insert returned no row.");
    return mapDppFacility(row);
  }

  async listDppProducts(): Promise<DppProduct[]> {
    const rows = await this.sql`select * from dpp_products order by created_at desc`;
    return rows.map((row) => mapDppProduct(row));
  }

  async createDppProduct(input: NewDppProductInput): Promise<DppProduct> {
    const gtin = gtin14Schema.parse(input.gtin);
    const rows = await this.sql`
      insert into dpp_products (
        gtin, sku, style_code, product_name, responsible_party_id, created_by
      ) values (
        ${gtin}, ${input.sku?.trim() || null}, ${input.styleCode?.trim() || null},
        ${input.productName?.trim() || null}, ${input.responsiblePartyId}, ${input.createdBy}
      )
      returning *
    `;
    const row = rows[0];
    if (!row) throw new Error("DPP product insert returned no row.");
    return mapDppProduct(row);
  }

  async listDppPassports(limit = 100): Promise<DppPassportSummary[]> {
    const boundedLimit = Math.max(1, Math.min(200, Math.trunc(limit)));
    const rows = await this.sql`
      select psp.*,
             p.id as p_id, p.gtin as p_gtin, p.sku as p_sku,
             p.style_code as p_style_code, p.product_name as p_product_name,
             p.responsible_party_id as p_responsible_party_id,
             p.created_by as p_created_by, p.created_at as p_created_at, p.updated_at as p_updated_at
      from dpp_passports psp
      join dpp_products p on p.id = psp.product_id
      order by psp.created_at desc
      limit ${boundedLimit}
    `;
    return rows.map((row) => ({ ...mapDppPassport(row), product: mapDppProduct(row, "p_") }));
  }

  async getDppPassport(id: string): Promise<DppPassportDetail | null> {
    const passportRows = await this.sql`select * from dpp_passports where id = ${id} limit 1`;
    const passportRow = passportRows[0];
    if (!passportRow) return null;

    const [productPartyRows, materials, traceability, guidanceRows, certificates, lifecycleEvents] = await Promise.all([
      this.sql`
        select
          p.*,
          rp.id as rp_id, rp.role as rp_role, rp.legal_name as rp_legal_name,
          rp.country_code as rp_country_code, rp.external_identifier as rp_external_identifier,
          rp.contact_email as rp_contact_email, rp.created_by as rp_created_by,
          rp.created_at as rp_created_at, rp.updated_at as rp_updated_at
        from dpp_products p
        left join dpp_parties rp on rp.id = p.responsible_party_id
        where p.id = ${passportRow.product_id}
        limit 1
      `,
      this.sql`select * from dpp_materials where passport_id = ${id} order by created_at, id`,
      this.sql`select * from dpp_traceability where passport_id = ${id} order by tier, created_at, id`,
      this.sql`select * from dpp_use_guidance where passport_id = ${id} limit 1`,
      this.sql`select * from dpp_certificates where passport_id = ${id} order by created_at, id`,
      this.sql`select * from dpp_lifecycle_events where passport_id = ${id} order by occurred_at, id`,
    ]);
    const joinedRow = productPartyRows[0];
    if (!joinedRow) throw new DppError("INVALID_REFERENCE", 422, "DPP passport references a missing product.");
    if (!joinedRow.rp_id) throw new DppError("INVALID_REFERENCE", 422, "DPP product references a missing responsible party.");

    const partyRow: Row = {
      id: joinedRow.rp_id,
      role: joinedRow.rp_role,
      legal_name: joinedRow.rp_legal_name,
      country_code: joinedRow.rp_country_code,
      external_identifier: joinedRow.rp_external_identifier,
      contact_email: joinedRow.rp_contact_email,
      created_by: joinedRow.rp_created_by,
      created_at: joinedRow.rp_created_at,
      updated_at: joinedRow.rp_updated_at,
    };

    return {
      ...mapDppPassport(passportRow),
      product: mapDppProduct(joinedRow),
      responsibleParty: mapDppParty(partyRow),
      materials: materials.map(mapDppMaterial),
      traceability: traceability.map(mapDppTraceability),
      useGuidance: guidanceRows[0] ? mapDppUseGuidance(guidanceRows[0]) : null,
      certificates: certificates.map(mapDppCertificate),
      lifecycleEvents: lifecycleEvents.map(mapDppLifecycleEvent),
    };
  }

  async getPublishedDppPassport(gtin: string, batchLot: string): Promise<DppPassportDetail | null> {
    const normalizedGtin = gtin14Schema.parse(gtin);
    const rows = await this.sql`
      select psp.id
      from dpp_passports psp
      join dpp_products p on p.id = psp.product_id
      where p.gtin = ${normalizedGtin}
        and psp.batch_lot = ${batchLot}
        and psp.publication_status = 'PUBLISHED'
      limit 1
    `;
    return rows[0] ? this.getDppPassport(String(rows[0].id)) : null;
  }

  async createDppPassport(input: NewDppPassportInput): Promise<DppPassport> {
    return this.sql.begin(async (tx: Tx) => {
      const rows = await tx`
        insert into dpp_passports (
          product_id, batch_lot, order_id, brief_id, production_date, fabric_weight_gsm,
          identity_status, materials_status, verification_status, created_by, updated_by
        ) values (
          ${input.productId}, ${input.batchLot.trim()}, ${input.orderId ?? null}, ${input.briefId ?? null},
          ${input.productionDate ?? null}, ${input.fabricWeightGsm ?? null},
          'pending_verification',
          ${input.fabricWeightGsm == null ? "unknown" : "pending_verification"},
          'pending_verification', ${input.createdBy}, ${input.createdBy}
        )
        returning *
      `;
      await tx`
        insert into dpp_lifecycle_events (passport_id, event_type, occurred_at, actor_id)
        values (${rows[0].id}, 'CREATED', now(), ${input.createdBy})
      `;
      return mapDppPassport(rows[0]);
    });
  }

  async updateDppPassportDraft(input: UpdateDppPassportDraftInput): Promise<DppPassport> {
    return this.sql.begin(async (tx: Tx) => {
      const currentRows = await tx`select * from dpp_passports where id = ${input.id} for update`;
      const current = currentRows[0];
      if (!current) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
      if (current.publication_status !== "DRAFT") {
        throw new DppError("INVALID_STATE", 409, "Only draft DPP passports can be edited.");
      }
      const rows = await tx`
        update dpp_passports
        set production_date = case
              when ${input.productionDate !== undefined} then ${input.productionDate ?? null}::date
              else production_date
            end,
            fabric_weight_gsm = case
              when ${input.fabricWeightGsm !== undefined} then ${input.fabricWeightGsm ?? null}::numeric
              else fabric_weight_gsm
            end,
            updated_by = ${input.actorId},
            updated_at = now()
        where id = ${input.id}
        returning *
      `;
      return mapDppPassport(rows[0]);
    });
  }

  async addDppMaterial(input: NewDppMaterialInput): Promise<DppMaterial> {
    return this.sql.begin(async (tx: Tx) => {
      const passports = await tx`
        select id from dpp_passports
        where id = ${input.passportId} and publication_status = 'DRAFT'
        for update
      `;
      if (!passports[0]) throw new DppError("INVALID_STATE", 409, "DPP passport not found or is not a draft.");
      const rows = await tx`
        insert into dpp_materials (
          passport_id, material_name, fibre_name, percentage, source_reference, created_by
        ) values (
          ${input.passportId}, ${input.materialName.trim()}, ${input.fibreName.trim()},
          ${input.percentage}, ${input.sourceReference?.trim() || null}, ${input.createdBy}
        )
        returning *
      `;
      await tx`
        update dpp_passports
        set materials_status = 'pending_verification', updated_by = ${input.createdBy}, updated_at = now()
        where id = ${input.passportId}
      `;
      return mapDppMaterial(rows[0]);
    });
  }

  async addDppTraceability(input: NewDppTraceabilityInput): Promise<DppTraceability> {
    return this.sql.begin(async (tx: Tx) => {
      const passports = await tx`
        select id from dpp_passports
        where id = ${input.passportId} and publication_status = 'DRAFT'
        for update
      `;
      if (!passports[0]) throw new DppError("INVALID_STATE", 409, "DPP passport not found or is not a draft.");
      if (input.facilityId && input.partyId) {
        const facility = await tx`
          select id from dpp_facilities where id = ${input.facilityId} and party_id = ${input.partyId}
        `;
        if (!facility[0]) throw new DppError("INVALID_REFERENCE", 422, "DPP facility does not belong to the selected party.");
      }
      const rows = await tx`
        insert into dpp_traceability (
          passport_id, tier, stage, party_id, facility_id, country_code,
          public_visible, source_reference, created_by
        ) values (
          ${input.passportId}, ${input.tier}, ${input.stage}, ${input.partyId ?? null},
          ${input.facilityId ?? null}, ${input.countryCode?.toUpperCase() ?? null},
          ${input.publicVisible ?? false}, ${input.sourceReference?.trim() || null}, ${input.createdBy}
        )
        returning *
      `;
      await tx`
        update dpp_passports
        set traceability_status = 'pending_verification', updated_by = ${input.createdBy}, updated_at = now()
        where id = ${input.passportId}
      `;
      return mapDppTraceability(rows[0]);
    });
  }

  async upsertDppUseGuidance(input: UpsertDppUseGuidanceInput): Promise<DppUseGuidance> {
    return this.sql.begin(async (tx: Tx) => {
      const passports = await tx`
        select id from dpp_passports
        where id = ${input.passportId} and publication_status = 'DRAFT'
        for update
      `;
      if (!passports[0]) throw new DppError("INVALID_STATE", 409, "DPP passport not found or is not a draft.");
      const rows = await tx`
        insert into dpp_use_guidance (
          passport_id, care_instructions, repairability_guidance, end_of_life_instructions,
          source_reference, created_by, updated_by
        ) values (
          ${input.passportId}, ${input.careInstructions?.trim() || null},
          ${input.repairabilityGuidance?.trim() || null}, ${input.endOfLifeInstructions?.trim() || null},
          ${input.sourceReference?.trim() || null}, ${input.actorId}, ${input.actorId}
        )
        on conflict (passport_id) do update set
          care_instructions = excluded.care_instructions,
          repairability_guidance = excluded.repairability_guidance,
          end_of_life_instructions = excluded.end_of_life_instructions,
          source_reference = excluded.source_reference,
          verification_status = 'pending_verification',
          updated_by = excluded.updated_by,
          updated_at = now()
        returning *
      `;
      await tx`
        update dpp_passports
        set use_circularity_status = 'pending_verification', updated_by = ${input.actorId}, updated_at = now()
        where id = ${input.passportId}
      `;
      return mapDppUseGuidance(rows[0]);
    });
  }

  async addDppCertificate(input: NewDppCertificateInput): Promise<DppCertificate> {
    return this.sql.begin(async (tx: Tx) => {
      const passports = await tx`
        select id from dpp_passports
        where id = ${input.passportId} and publication_status = 'DRAFT'
        for update
      `;
      if (!passports[0]) throw new DppError("INVALID_STATE", 409, "DPP passport not found or is not a draft.");
      const rows = await tx`
        insert into dpp_certificates (
          passport_id, party_id, certificate_type, issuer, reference, scope, valid_from, valid_until,
          evidence_url, document_id, sha256_hash, public_visible, created_by
        ) values (
          ${input.passportId}, ${input.partyId ?? null}, ${input.certificateType.trim()},
          ${input.issuer?.trim() || null}, ${input.reference?.trim() || null}, ${input.scope?.trim() || null},
          ${input.validFrom ?? null}, ${input.validUntil ?? null}, ${input.evidenceUrl ?? null},
          ${input.documentId ?? null}, ${input.sha256Hash?.toLowerCase() ?? null},
          ${input.publicVisible ?? false}, ${input.createdBy}
        )
        returning *
      `;
      await tx`
        update dpp_passports
        set sustainability_status = 'pending_verification', updated_by = ${input.createdBy}, updated_at = now()
        where id = ${input.passportId}
      `;
      return mapDppCertificate(rows[0]);
    });
  }

  async appendDppLifecycleEvent(input: NewDppLifecycleEventInput): Promise<DppLifecycleEvent> {
    const rows = await this.sql`
      insert into dpp_lifecycle_events (
        passport_id, event_type, occurred_at, actor_id, party_id, facility_id, details, source_reference
      )
      select id, ${input.eventType}, ${input.occurredAt}, ${input.actorId}, ${input.partyId ?? null},
             ${input.facilityId ?? null}, ${this.sql.json(input.details ?? {})},
             ${input.sourceReference?.trim() || null}
      from dpp_passports
      where id = ${input.passportId} and publication_status <> 'REVOKED'
      returning *
    `;
    if (!rows[0]) throw new DppError("INVALID_STATE", 409, "DPP passport not found or has been revoked.");
    return mapDppLifecycleEvent(rows[0]);
  }

  async setDppPassportSectionStatus(input: {
    id: string;
    actorId: string;
    section: DppPassportSection;
    status: DppVerificationStatus;
  }): Promise<DppPassport> {
    return this.sql.begin(async (tx: Tx) => {
      const currentRows = await tx`select * from dpp_passports where id = ${input.id} for update`;
      const current = currentRows[0];
      if (!current) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
      if (current.publication_status === "REVOKED") {
        throw new DppError("INVALID_STATE", 409, "A revoked DPP passport cannot be verified.");
      }
      if (input.status === "verified") {
        let recordCount = 0;
        switch (input.section) {
          case "identity":
            recordCount = numRequired((await tx`
              select count(*)::int as n from dpp_products where id = ${current.product_id} and gtin is not null
            `)[0]?.n);
            break;
          case "materials":
            {
              const rows = await tx`
                select count(*)::int as n, coalesce(sum(percentage), 0) as total
                from dpp_materials where passport_id = ${input.id}
              `;
              recordCount = numRequired(rows[0]?.n);
              if (recordCount > 0 && Math.abs(numRequired(rows[0]?.total) - 100) > 0.01) {
                throw new DppError("INVALID_STATE", 409, "Material percentages must total 100 before verification.");
              }
            }
            break;
          case "traceability":
            recordCount = numRequired((await tx`
              select count(*)::int as n from dpp_traceability where passport_id = ${input.id}
            `)[0]?.n);
            break;
          case "sustainability":
            {
              const rows = await tx`
                select count(*) filter (where evidence_url is not null or document_id is not null)::int as n
                from dpp_certificates where passport_id = ${input.id}
              `;
              recordCount = numRequired(rows[0]?.n);
            }
            break;
          case "use_circularity":
            recordCount = numRequired((await tx`
              select count(*)::int as n from dpp_use_guidance where passport_id = ${input.id}
            `)[0]?.n);
            break;
        }
        if (recordCount === 0) {
          throw new DppError("INVALID_STATE", 409, "A section cannot be verified without a supplied record.");
        }
      }

      switch (input.section) {
        case "identity":
          await tx`update dpp_passports set identity_status = ${input.status} where id = ${input.id}`;
          break;
        case "materials":
          await tx`update dpp_passports set materials_status = ${input.status} where id = ${input.id}`;
          await tx`update dpp_materials set verification_status = ${input.status} where passport_id = ${input.id}`;
          break;
        case "traceability":
          await tx`update dpp_passports set traceability_status = ${input.status} where id = ${input.id}`;
          await tx`update dpp_traceability set verification_status = ${input.status} where passport_id = ${input.id}`;
          break;
        case "sustainability":
          await tx`update dpp_passports set sustainability_status = ${input.status} where id = ${input.id}`;
          await tx`update dpp_certificates set verification_status = ${input.status} where passport_id = ${input.id}`;
          break;
        case "use_circularity":
          await tx`update dpp_passports set use_circularity_status = ${input.status} where id = ${input.id}`;
          await tx`
            update dpp_use_guidance
            set verification_status = ${input.status}, updated_by = ${input.actorId}, updated_at = now()
            where passport_id = ${input.id}
          `;
          break;
      }
      const updatedRows = await tx`select * from dpp_passports where id = ${input.id}`;
      const updated = updatedRows[0];
      const overall = aggregateDppStatus([
        updated.identity_status as DppVerificationStatus,
        updated.materials_status as DppVerificationStatus,
        updated.traceability_status as DppVerificationStatus,
        updated.sustainability_status as DppVerificationStatus,
        updated.use_circularity_status as DppVerificationStatus,
      ]);
      const finalRows = await tx`
        update dpp_passports
        set verification_status = ${overall}, updated_by = ${input.actorId}, updated_at = now()
        where id = ${input.id}
        returning *
      `;
      return mapDppPassport(finalRows[0]);
    });
  }

  async publishDppPassport(input: { id: string; actorId: string }): Promise<DppPassport> {
    return this.sql.begin(async (tx: Tx) => {
      const rows = await tx`select * from dpp_passports where id = ${input.id} for update`;
      const passport = rows[0];
      if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
      if (passport.publication_status === "REVOKED") {
        throw new DppError("INVALID_STATE", 409, "A revoked DPP passport cannot be published.");
      }
      if (passport.publication_status === "PUBLISHED") return mapDppPassport(passport);
      const updated = await tx`
        update dpp_passports
        set publication_status = 'PUBLISHED', published_at = now(), updated_by = ${input.actorId}, updated_at = now()
        where id = ${input.id}
        returning *
      `;
      return mapDppPassport(updated[0]);
    });
  }

  async revokeDppPassport(input: { id: string; actorId: string }): Promise<DppPassport> {
    const rows = await this.sql`
      update dpp_passports
      set publication_status = 'REVOKED', verification_status = 'revoked',
          published_at = coalesce(published_at, now()), updated_by = ${input.actorId}, updated_at = now()
      where id = ${input.id}
      returning *
    `;
    if (!rows[0]) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    return mapDppPassport(rows[0]);
  }

  /* --------------------------------------------------------------- documents */

  async listDocuments(filter: { companyId?: string; briefId?: string; orderId?: string; invoiceId?: string; customerVisible?: boolean }): Promise<DocumentRecord[]> {
    const rows = await this.sql`
      select * from documents
      where (${filter.companyId ?? null}::uuid is null or company_id = ${filter.companyId ?? null}::uuid)
        and (${filter.briefId ?? null}::uuid is null or brief_id = ${filter.briefId ?? null}::uuid)
        and (${filter.orderId ?? null}::uuid is null or order_id = ${filter.orderId ?? null}::uuid)
        and (${filter.invoiceId ?? null}::uuid is null or invoice_id = ${filter.invoiceId ?? null}::uuid)
        and (${filter.customerVisible ?? null}::boolean is null or customer_visible = ${filter.customerVisible ?? null}::boolean)
      order by created_at desc
    `;
    return rows.map(mapDocument);
  }

  async getDocument(id: string): Promise<DocumentRecord | null> {
    const rows = await this.sql`select * from documents where id = ${id} limit 1`;
    return rows[0] ? mapDocument(rows[0]) : null;
  }

  async createDocument(input: NewDocumentInput): Promise<DocumentRecord> {
    if (!input.briefId && !input.orderId && !input.quotationRevisionId && !input.invoiceId) {
      throw new Error("A document must be linked to a business record.");
    }
    const rows = await this.sql`
      insert into documents (
        company_id, brief_id, order_id, quotation_revision_id, invoice_id,
        title, filename, mime, size_bytes, storage_key, content_text,
        customer_visible, uploaded_by_type, uploaded_by_id
      ) values (
        ${input.companyId}, ${input.briefId ?? null}, ${input.orderId ?? null}, ${input.quotationRevisionId ?? null}, ${input.invoiceId ?? null},
        ${input.title.trim()}, ${input.filename.trim()}, ${input.mime}, ${input.sizeBytes},
        ${input.storageKey ?? `private/${randomUUID()}`}, ${input.contentText ?? null},
        ${input.customerVisible ?? false}, ${input.uploadedByType ?? "STAFF"}, ${input.uploadedById ?? null}
      )
      returning *
    `;
    return mapDocument(rows[0]!);
  }

  /* ------------------------------------------------------- idempotency/audit */

  async getIdempotency(scope: string, key: string): Promise<IdempotencyRecord | null> {
    const rows = await this.sql`
      select * from idempotency_keys
      where scope = ${scope} and key = ${key} and expires_at > now()
      limit 1
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      scope: r.scope, key: r.key, requestHash: r.request_hash,
      responseStatus: num(r.response_status), responseBody: r.response_body,
      expiresAt: isoRequired(r.expires_at),
    };
  }

  async putIdempotency(input: IdempotencyRecord): Promise<void> {
    await this.sql`
      insert into idempotency_keys (scope, key, request_hash, response_status, response_body, expires_at)
      values (${input.scope}, ${input.key}, ${input.requestHash}, ${input.responseStatus},
              ${input.responseBody == null ? null : this.sql.json(input.responseBody as never)}, ${input.expiresAt})
      on conflict (scope, key) do update set
        request_hash = excluded.request_hash,
        response_status = excluded.response_status,
        response_body = excluded.response_body,
        expires_at = excluded.expires_at
    `;
  }

  async audit(input: { actorType: ActorType; actorId?: string; action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown; requestId?: string; ipHash?: string }): Promise<void> {
    const VALID_RECORD_TYPES = new Set([
      "COMPANY", "CONTACT", "BRIEF", "ACTIVITY", "TASK", "CAMPAIGN", "KB_SOURCE",
      "STAFF", "CUSTOMER", "INVITATION", "QUOTATION", "ORDER", "INVOICE", "PAYMENT",
      "DOCUMENT", "BOOTSTRAP", "DPP_PARTY", "DPP_FACILITY", "DPP_PRODUCT", "DPP_PASSPORT",
      "DPP_MATERIAL", "DPP_TRACEABILITY", "DPP_CERTIFICATE", "DPP_LIFECYCLE_EVENT",
      "CATALOGUE_CATEGORY", "CATALOGUE_PRODUCT", "CATALOGUE_BRAND", "CATALOGUE_FILTER",
      "CATALOGUE_REQUEST", "CATALOGUE_POLICY", "CATALOGUE_MEDIA",
    ]);
    const safeType = VALID_RECORD_TYPES.has(input.entityType) ? input.entityType : "CAMPAIGN";
    await this.sql`
      insert into audit_log (actor_type, actor_id, action, entity_type, entity_id, before, after, request_id, ip_hash)
      values (${input.actorType.toUpperCase()}, ${input.actorId ?? null}, ${input.action},
              ${safeType}, ${input.entityId ?? null},
              ${input.before == null ? null : this.sql.json(input.before as never)},
              ${input.after == null ? null : this.sql.json(input.after as never)},
              ${input.requestId ?? null}, ${input.ipHash ?? null})
    `;
  }

  async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    const rows = await this.sql`
      select a.*, u.full_name as actor_name
      from audit_log a
      left join staff_users u on u.id = a.actor_id
      order by a.created_at desc
      limit ${limit}
    `;
    return rows.map((r) => ({
      id: String(r.id),
      actorType: String(r.actor_type),
      actorId: r.actor_id ?? null,
      actorName: r.actor_name ?? null,
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: r.entity_id ?? null,
      before: r.before ?? null,
      after: r.after ?? null,
      createdAt: isoRequired(r.created_at),
    }));
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const [events, sessions, messages, submits] = await Promise.all([
      this.sql`
        select action, count(*)::int as n
        from audit_log
        where action like 'analytics.%'
        group by action
      `,
      this.sql`select count(*)::int as n from assistant_sessions`,
      this.sql`
        select
          count(*) filter (where role = 'USER')::int as questions,
          count(*) filter (where role = 'ASSISTANT')::int as answers,
          count(*) filter (where role = 'ASSISTANT' and fallback_reason is not null)::int as fallbacks
        from assistant_messages
      `,
      this.sql`select count(*)::int as n from briefs where deleted_at is null and submitted_at is not null`,
    ]);
    const counts = new Map<string, number>(events.map((row) => [String(row.action), numRequired(row.n)]));
    const answers = numRequired(messages[0]?.answers);
    const fallbacks = numRequired(messages[0]?.fallbacks);
    return {
      pageViews: counts.get("analytics.page_view") ?? 0,
      categoryViews: counts.get("analytics.product_category_view") ?? 0,
      formStarts: counts.get("analytics.inquiry_form_start") ?? 0,
      formSubmits: (counts.get("analytics.inquiry_form_submit") ?? 0) + numRequired(submits[0]?.n),
      assistantOpens: counts.get("analytics.ai_assistant_open") ?? 0,
      assistantSessions: numRequired(sessions[0]?.n),
      assistantQuestions: numRequired(messages[0]?.questions),
      assistantFallbackRate: answers === 0 ? 0 : fallbacks / answers,
    };
  }
}
