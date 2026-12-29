import { randomUUID, scryptSync } from "node:crypto";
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
  CustomerUser,
  DashboardStats,
  DeskQueueRow,
  DppCertificate,
  DppFacility,
  DppLifecycleEvent,
  DppMaterial,
  DppParty,
  DppPassport,
  DppPassportDetail,
  DppPassportSection,
  DppPassportSummary,
  DppProduct,
  DppTraceability,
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
import { DppError, gtin14Schema } from "@/domain/dpp";
import { scoreBrief, type Requirements } from "@/domain/brief";
import { searchApprovedKnowledge } from "@/lib/knowledge-search";
import {
  canTransition,
  SLA_BUSINESS_HOURS,
  SUBMIT_COMPLETENESS_THRESHOLD,
  TERMINAL_STAGES,
  type ActorType,
  type BriefContext,
  type Stage,
} from "@/domain/stages";
import { PIPELINE_META, STAGE_TO_COMMERCIAL, type CommercialStage } from "@/domain/commercial";
import type { StaffRole } from "@/domain/permissions";
import { addBusinessHours, hoursRemaining, slaState } from "@/lib/sla";
import { seedDemoBuyerRecords, seedMemory } from "@/lib/seed-memory";
import { isLocalDiskStoreEnabled, readLocalJson, writeLocalJsonAtomic } from "@/lib/local-store";

const DESK_STATE_FILE = "desk-state.json";
const READ_ONLY_METHODS = new Set([
  "init",
  "persistToDisk",
  "findStaffByEmail",
  "getStaffCredentials",
  "getStaffPasswordHash",
  "passwordHashFor",
  "getStaff",
  "listStaff",
  "listAllStaff",
  "getSession",
  "listStaffInvitations",
  "getInvitationByTokenHash",
  "getBootstrapState",
  "getCustomerUser",
  "getCustomerByEmail",
  "getCustomerCredentials",
  "listCustomerMemberships",
  "listCompanyCustomerUsers",
  "getCustomerSession",
  "getBrief",
  "getBriefByReference",
  "listBriefVersions",
  "listBriefs",
  "deskQueue",
  "listStageEvents",
  "listMessages",
  "pipeline",
  "dashboard",
  "listCompanies",
  "getCompany",
  "listContacts",
  "listActivities",
  "listTasks",
  "countOverdueTasks",
  "listApprovedSources",
  "listAllKbSources",
  "searchKnowledge",
  "assistantSessionExists",
  "assistantMessages",
  "assistantFallbackRate",
  "listNotifications",
  "listQuotations",
  "getQuotation",
  "listQuotationRevisions",
  "getQuotationRevision",
  "listOrders",
  "getOrder",
  "listInvoices",
  "getInvoice",
  "listPayments",
  "listDocuments",
  "getDocument",
  "listDppParties",
  "listDppFacilities",
  "listDppProducts",
  "listDppPassports",
  "getDppPassport",
  "getPublishedDppPassport",
  "getIdempotency",
  "listAuditLogs",
  "getAnalyticsSummary",
]);

type SerializedMemoryState = Omit<MemoryState, "idempotency"> & {
  idempotency?: Array<[string, IdempotencyRecord]>;
};

function isValidSerializedMemoryState(value: unknown): value is SerializedMemoryState {
  if (!value || typeof value !== "object") return false;
  const state = value as { staff?: unknown; briefs?: unknown };
  return Array.isArray(state.staff) && Array.isArray(state.briefs);
}

type StoredStaff = StaffUser & { passwordHash: string; lastLoginAt: string | null };
type StoredBrief = Brief & { deletedAt: string | null };
type StoredCustomerUser = CustomerUser & { passwordHash: string | null };
type StoredCustomerSession = CustomerSessionRecord & { ipHash?: string; userAgent?: string };

type MemoryState = {
  staff: StoredStaff[];
  sessions: SessionRecord[];
  invitations: Array<StaffInvitation & { tokenHash: string }>;
  bootstrap: BootstrapState;
  customers: StoredCustomerUser[];
  customerMemberships: CustomerMembership[];
  customerLoginTokens: Array<{ id: string; customerUserId: string; tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL"; expiresAt: string; usedAt: string | null; ipHash?: string; createdAt: string }>;
  customerSessions: StoredCustomerSession[];
  quotations: Quotation[];
  quotationRevisions: QuotationRevision[];
  dppParties: DppParty[];
  dppFacilities: DppFacility[];
  dppProducts: DppProduct[];
  dppPassports: DppPassport[];
  dppMaterials: DppMaterial[];
  dppTraceability: DppTraceability[];
  dppUseGuidance: DppUseGuidance[];
  dppCertificates: DppCertificate[];
  dppLifecycleEvents: DppLifecycleEvent[];
  orders: OrderRecord[];
  invoices: Invoice[];
  payments: Payment[];
  documents: DocumentRecord[];
  companies: Company[];
  contacts: Contact[];
  briefs: StoredBrief[];
  stageEvents: BriefEvent[];
  messages: BriefMessage[];
  activities: Activity[];
  tasks: Task[];
  ownership: Array<{ id: string; briefId: string; fromOwnerId: string | null; toOwnerId: string | null; actorId: string | null; reason: string | null; createdAt: string }>;
  consents: Array<{ briefId: string; type: string; textVersion: string; granted: boolean; createdAt: string }>;
  briefVersions: Array<{ briefId: string; version: number; payload: Requirements; completeness: number; createdByType: string; changeReason: string | null; createdAt: string }>;
  kbSources: KbSource[];
  assistantSessions: Array<{ id: string; source: string; startedAt: string; ipHash?: string }>;
  assistantMessages: Array<{ id: string; sessionId: string; role: "USER" | "ASSISTANT" | "SYSTEM"; content: string; citations: string[]; fallbackReason: string | null; latencyMs: number | null; createdAt: string }>;
  notifications: Array<Notification & { staffUserId: string; dedupeKey: string; entityType: string | null; entityId: string | null }>;
  outbox: Array<OutboxEvent & { status: string; runAt: string; lockedBy: string | null }>;
  idempotency: Map<string, IdempotencyRecord>;
  audit: Array<Record<string, unknown>>;
  referenceSeq: number;
  orderSeq: number;
  invoiceSeq: number;
  quotationSeq: number;
};

const now = () => new Date().toISOString();

function clone<T>(value: T): T {
  return structuredClone(value);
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

function reference(seq: number): string {
  return `RX-${new Date().getUTCFullYear()}-${String(seq).padStart(6, "0")}`;
}

function completeness(input: { requirements: Requirements; company: { name?: string | null; countryCode?: string | null }; contact: { fullName?: string | null; email?: string | null } }): number {
  return scoreBrief(input);
}

function emptyPipelineDefinitions(): PipelineRow[] {
  return (Object.keys(PIPELINE_META) as CommercialStage[])
    .map((code, index) => {
      const meta = PIPELINE_META[code];
      return {
        code,
        label: meta.label,
        sortOrder: (index + 1) * 10,
        probability: meta.probability,
        isWon: meta.isWon,
        isLost: meta.isLost,
        isPipelineActive: meta.active,
        briefCount: 0,
        totalValue: 0,
        weightedValue: 0,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export class MemoryRepository implements Repository {
  readonly kind = "memory" as const;
  private state: MemoryState;
  private persistEnabled: boolean;

  constructor(options: { seed?: boolean; persist?: boolean } = {}) {
    const seedData = options.seed !== false;
    this.persistEnabled = options.persist !== false && seedData && isLocalDiskStoreEnabled();
    const restored = this.persistEnabled ? this.loadFromDisk() : null;
    this.state = restored ?? this.buildSeed(seedData);
    const buyerChanged = seedData ? this.ensureSeedBuyer() : false;
    if (this.persistEnabled && (!restored || buyerChanged)) {
      try {
        this.persistToDisk();
      } catch (error) {
        // Do not fail server boot; subsequent mutations will surface write errors.
        console.error(
          "[repo-memory] Could not persist initial state:",
          error instanceof Error ? error.message : error,
        );
      }
    }

    if (this.persistEnabled) {
      return new Proxy(this, {
        get(target, prop, receiver) {
          const value = Reflect.get(target, prop, receiver);
          if (typeof value !== "function" || typeof prop !== "string" || READ_ONLY_METHODS.has(prop)) {
            return value;
          }
          return function (this: unknown, ...args: unknown[]) {
            const result = value.apply(target, args);
            if (result && typeof (result as Promise<unknown>).then === "function") {
              return (result as Promise<unknown>).then((resolved) => {
                target.persistToDisk();
                return resolved;
              });
            }
            target.persistToDisk();
            return result;
          };
        },
      });
    }
  }

  private loadFromDisk(): MemoryState | null {
    const raw = readLocalJson<SerializedMemoryState>(DESK_STATE_FILE, isValidSerializedMemoryState);
    if (!raw) return null;
    const base = this.buildSeed(false);
    return {
      ...base,
      ...raw,
      idempotency: new Map(Array.isArray(raw.idempotency) ? raw.idempotency : []),
    };
  }

  persistToDisk(): void {
    if (!this.persistEnabled) return;
    const payload: SerializedMemoryState = {
      ...this.state,
      idempotency: Array.from(this.state.idempotency.entries()),
    };
    writeLocalJsonAtomic(DESK_STATE_FILE, payload, isValidSerializedMemoryState);
  }

  private buildSeed(seedData = true): MemoryState {
    const seed = seedData ? seedMemory() : null;
    return {
      staff: seed ? seed.staff.map((s) => ({ ...s, lastLoginAt: null })) : [],
      sessions: [],
      invitations: [],
      bootstrap: {
        completedAt: null,
        completedByEmail: null,
        superAdminId: null,
        hasActiveSuperAdmin: false,
        enabled: true,
      },
      customers: seed ? seed.customers.map((customer) => ({ ...customer })) : [],
      customerMemberships: seed ? seed.customerMemberships.map((membership) => ({ ...membership })) : [],
      customerLoginTokens: [],
      customerSessions: [],
      quotations: [],
      quotationRevisions: [],
      dppParties: [],
      dppFacilities: [],
      dppProducts: [],
      dppPassports: [],
      dppMaterials: [],
      dppTraceability: [],
      dppUseGuidance: [],
      dppCertificates: [],
      dppLifecycleEvents: [],
      orders: [],
      invoices: [],
      payments: [],
      documents: [],
      companies: seed ? seed.companies : [],
      contacts: seed ? seed.contacts : [],
      briefs: seed ? seed.briefs.map((b) => ({ ...b, deletedAt: null })) : [],
      stageEvents: seed ? seed.stageEvents : [],
      messages: seed ? seed.messages : [],
      activities: seed ? seed.activities : [],
      tasks: seed ? seed.tasks : [],
      ownership: [],
      consents: seed ? seed.consents : [],
      briefVersions: seed ? seed.briefVersions : [],
      kbSources: seed ? seed.kbSources : [],
      assistantSessions: [],
      assistantMessages: [],
      notifications: [],
      outbox: [],
      idempotency: new Map(),
      audit: [],
      referenceSeq: seed ? seed.referenceSeq : 1000,
      orderSeq: 1000,
      invoiceSeq: 1000,
      quotationSeq: 1000,
    };
  }

  async init(): Promise<void> {
    /* already seeded in the constructor */
  }

  /**
   * Keep the ABC Company test buyer available in existing local data files
   * after the seed is updated. Production uses PostgreSQL and ignores this.
   */
  private ensureSeedBuyer(): boolean {
    let changed = false;
    const seed = seedDemoBuyerRecords();

    let companyRecord = this.state.companies.find(
      (item) => item.id === seed.company.id || item.name.toLowerCase() === seed.company.name.toLowerCase(),
    );
    if (!companyRecord) {
      companyRecord = { ...seed.company };
      this.state.companies.push(companyRecord);
      changed = true;
    }

    let contactRecord = this.state.contacts.find(
      (item) =>
        item.id === seed.contact.id ||
        item.email.toLowerCase() === seed.contact.email.toLowerCase(),
    );
    if (!contactRecord) {
      contactRecord = { ...seed.contact, companyId: companyRecord.id };
      this.state.contacts.push(contactRecord);
      changed = true;
    } else if (contactRecord.companyId !== companyRecord.id) {
      contactRecord.companyId = companyRecord.id;
      changed = true;
    }

    let customer = this.state.customers.find(
      (item) => item.email.toLowerCase() === seed.customer.email.toLowerCase(),
    );
    if (!customer) {
      customer = { ...seed.customer };
      this.state.customers.push(customer);
      changed = true;
    }
    if (
      customer.status !== "APPROVED" ||
      !customer.isActive ||
      customer.passwordHash !== seed.customer.passwordHash ||
      !customer.emailVerifiedAt
    ) {
      customer.status = "APPROVED";
      customer.isActive = true;
      customer.passwordHash = seed.customer.passwordHash;
      customer.emailVerifiedAt = customer.emailVerifiedAt ?? seed.customer.emailVerifiedAt;
      changed = true;
    }

    const membership = this.state.customerMemberships.find(
      (item) => item.customerUserId === customer.id && item.companyId === companyRecord.id,
    );
    if (!membership) {
      this.state.customerMemberships.push({
        ...seed.membership,
        customerUserId: customer.id,
        companyId: companyRecord.id,
        companyName: companyRecord.name,
      });
      changed = true;
    } else if (!membership.isActive || membership.role !== "COMPANY_ADMIN") {
      membership.isActive = true;
      membership.role = "COMPANY_ADMIN";
      membership.companyName = companyRecord.name;
      changed = true;
    }

    return changed;
  }

  /* ---------------------------------------------------------------- staff */

  async findStaffByEmail(email: string): Promise<StaffUser | null> {
    const found = this.state.staff.find((s) => s.email.toLowerCase() === email.trim().toLowerCase() && s.isActive);
    return found ? this.publicStaff(found) : null;
  }

  async getStaffCredentials(email: string): Promise<{ staff: StaffUser; passwordHash: string } | null> {
    const found = this.state.staff.find((s) => s.email.toLowerCase() === email.trim().toLowerCase() && s.isActive);
    return found ? { staff: this.publicStaff(found), passwordHash: found.passwordHash } : null;
  }

  async getStaffPasswordHash(email: string): Promise<string | null> {
    const found = this.state.staff.find((s) => s.email.toLowerCase() === email.trim().toLowerCase() && s.isActive);
    return found?.passwordHash ?? null;
  }

  async getStaff(id: string): Promise<StaffUser | null> {
    const found = this.state.staff.find((s) => s.id === id && s.isActive);
    return found ? this.publicStaff(found) : null;
  }

  async listStaff(): Promise<StaffUser[]> {
    return this.state.staff.filter((s) => s.isActive).map((s) => this.publicStaff(s)).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  async listAllStaff(): Promise<StaffUser[]> {
    return this.state.staff.map((s) => this.publicStaff(s)).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  async createStaff(input: { email: string; fullName: string; role: StaffRole; passwordHash: string }): Promise<StaffUser> {
    const existing = this.state.staff.find((s) => s.email.toLowerCase() === input.email.toLowerCase());
    if (existing) throw new Error("A staff account with that email already exists.");
    const staff: StoredStaff = {
      id: randomUUID(),
      email: input.email.trim().toLowerCase(),
      fullName: input.fullName.trim(),
      role: input.role,
      isActive: true,
      mfaEnabled: false,
      passwordHash: input.passwordHash,
      lastLoginAt: null,
    };
    this.state.staff.push(staff);
    return this.publicStaff(staff);
  }

  async setStaffPasswordHash(id: string, passwordHash: string): Promise<void> {
    const staff = this.state.staff.find((s) => s.id === id);
    if (!staff) throw new Error("Staff user not found.");
    staff.passwordHash = passwordHash;
    await this.revokeAllSessions(id);
  }

  async updateStaffUser(input: { id: string; actorId: string; role?: StaffRole; isActive?: boolean }): Promise<StaffUser> {
    const staff = this.state.staff.find((s) => s.id === input.id);
    if (!staff) throw new Error("Staff user not found.");
    if (staff.id === input.actorId) {
      if (input.isActive === false) throw new Error("You cannot deactivate your own active session.");
      if (input.role !== undefined && input.role !== staff.role) throw new Error("You cannot change your own role.");
    }
    const before = { role: staff.role, isActive: staff.isActive };
    const nextRole = input.role ?? staff.role;
    const nextActive = input.isActive ?? staff.isActive;
    const wasActiveSuperAdmin = staff.isActive && staff.role === "MD";
    const remainsActiveSuperAdmin = nextActive && nextRole === "MD";
    if (wasActiveSuperAdmin && !remainsActiveSuperAdmin) {
      const activeSuperAdmins = this.state.staff.filter((s) => s.isActive && s.role === "MD").length;
      if (activeSuperAdmins <= 1) {
        throw new Error("The last active Super Admin (MD) cannot be disabled or demoted.");
      }
    }
    if (input.role !== undefined) staff.role = input.role;
    if (input.isActive !== undefined) {
      staff.isActive = input.isActive;
      if (!input.isActive) await this.revokeAllSessions(staff.id);
    }
    const roleChanged = before.role !== staff.role;
    const activeChanged = before.isActive !== staff.isActive;
    const action = roleChanged
      ? "staff.role_changed"
      : activeChanged
        ? staff.isActive
          ? "staff.reactivated"
          : "staff.deactivated"
        : "staff.updated";
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action,
      entityType: "STAFF",
      entityId: staff.id,
      before,
      after: { role: staff.role, isActive: staff.isActive },
    });
    return this.publicStaff(staff);
  }

  passwordHashFor(email: string): string | null {
    return this.state.staff.find((s) => s.email.toLowerCase() === email.toLowerCase())?.passwordHash ?? null;
  }

  async setStaffLogin(id: string): Promise<void> {
    const staff = this.state.staff.find((s) => s.id === id);
    if (staff) staff.lastLoginAt = now();
  }

  async recordStaffLogin(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    const staff = this.state.staff.find((s) => s.id === input.staffUserId && s.isActive);
    if (!staff) throw new Error("Staff user not found.");
    staff.lastLoginAt = now();
    await this.createSession(input);
  }

  async createSession(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    this.state.sessions.push({
      tokenHash: input.tokenHash,
      staffUserId: input.staffUserId,
      expiresAt: input.expiresAt,
      revokedAt: null,
    });
  }

  async getSession(tokenHash: string): Promise<{ session: SessionRecord; staff: StaffUser } | null> {
    const session = this.state.sessions.find((s) => s.tokenHash === tokenHash && !s.revokedAt);
    if (!session || new Date(session.expiresAt).getTime() <= Date.now()) return null;
    const staff = this.state.staff.find((s) => s.id === session.staffUserId && s.isActive);
    return staff ? { session, staff: this.publicStaff(staff) } : null;
  }

  async revokeSession(tokenHash: string): Promise<void> {
    const session = this.state.sessions.find((s) => s.tokenHash === tokenHash);
    if (session) session.revokedAt = now();
  }

  async revokeAllSessions(staffUserId: string): Promise<void> {
    for (const session of this.state.sessions) {
      if (session.staffUserId === staffUserId) session.revokedAt = now();
    }
  }

  /* -------------------------------------------- invitations and bootstrap */

  private sanitizeInvitation(invitation: StaffInvitation & { tokenHash?: string }): StaffInvitation {
    const { tokenHash: _tokenHash, ...rest } = invitation;
    return clone({
      ...rest,
      invitedByName: this.state.staff.find((s) => s.id === rest.invitedBy)?.fullName ?? null,
    });
  }

  async createStaffInvitation(input: { email: string; fullName: string; role: StaffRole; invitedBy: string; tokenHash: string; expiresAt: string }): Promise<StaffInvitation> {
    const email = input.email.trim().toLowerCase();
    if (this.state.staff.some((s) => s.email.toLowerCase() === email)) {
      throw new Error("A staff account with that email already exists.");
    }
    const invitation: StaffInvitation & { tokenHash: string } = {
      id: randomUUID(),
      email,
      fullName: input.fullName.trim(),
      role: input.role,
      invitedBy: input.invitedBy,
      expiresAt: input.expiresAt,
      acceptedAt: null,
      acceptedBy: null,
      revokedAt: null,
      createdAt: now(),
      tokenHash: input.tokenHash,
    };
    this.state.invitations.push(invitation);
    await this.audit({
      actorType: "staff",
      actorId: input.invitedBy,
      action: "staff.invited",
      entityType: "INVITATION",
      entityId: invitation.id,
      after: { email: invitation.email, role: invitation.role, invitedBy: input.invitedBy, expiresAt: invitation.expiresAt },
    });
    return this.sanitizeInvitation(invitation);
  }

  async listStaffInvitations(): Promise<StaffInvitation[]> {
    return [...this.state.invitations]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((invitation) => this.sanitizeInvitation(invitation));
  }

  async getInvitationByTokenHash(tokenHash: string): Promise<StaffInvitation | null> {
    const found = this.state.invitations.find((invitation) => invitation.tokenHash === tokenHash);
    return found ? this.sanitizeInvitation(found) : null;
  }

  async revokeStaffInvitation(input: { id: string; actorId: string }): Promise<StaffInvitation> {
    const invitation = this.state.invitations.find((item) => item.id === input.id);
    if (!invitation) throw new Error("Invitation not found.");
    if (invitation.acceptedAt) throw new Error("An accepted invitation cannot be revoked.");
    if (!invitation.revokedAt) invitation.revokedAt = now();
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "staff.invitation_revoked",
      entityType: "INVITATION",
      entityId: invitation.id,
      after: { email: invitation.email, role: invitation.role },
    });
    return this.sanitizeInvitation(invitation);
  }

  async acceptStaffInvitation(input: { tokenHash: string; passwordHash: string }): Promise<{ staff: StaffUser; invitation: StaffInvitation }> {
    const invitation = this.state.invitations.find((item) => item.tokenHash === input.tokenHash);
    if (!invitation) throw new Error("This invitation link is invalid.");
    if (invitation.revokedAt) throw new Error("This invitation has been revoked.");
    if (invitation.acceptedAt) throw new Error("This invitation has already been accepted.");
    if (new Date(invitation.expiresAt).getTime() <= Date.now()) throw new Error("This invitation has expired.");
    if (this.state.staff.some((s) => s.email.toLowerCase() === invitation.email.toLowerCase())) {
      throw new Error("A staff account with that email already exists.");
    }
    const staff: StoredStaff = {
      id: randomUUID(),
      email: invitation.email.toLowerCase(),
      fullName: invitation.fullName,
      role: invitation.role,
      isActive: true,
      mfaEnabled: false,
      passwordHash: input.passwordHash,
      lastLoginAt: null,
    };
    this.state.staff.push(staff);
    invitation.acceptedAt = now();
    invitation.acceptedBy = staff.id;
    await this.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "staff.invitation_accepted",
      entityType: "STAFF",
      entityId: staff.id,
      after: { email: staff.email, role: staff.role, invitationId: invitation.id },
    });
    return { staff: this.publicStaff(staff), invitation: this.sanitizeInvitation(invitation) };
  }

  async getBootstrapState(): Promise<BootstrapState> {
    const hasActiveSuperAdmin = this.state.staff.some((s) => s.isActive && s.role === "MD");
    return {
      ...this.state.bootstrap,
      hasActiveSuperAdmin,
      enabled: !this.state.bootstrap.completedAt && !hasActiveSuperAdmin,
    };
  }

  async completeBootstrap(input: { email: string; fullName: string; passwordHash: string; actorLabel?: string }): Promise<{ staff: StaffUser; state: BootstrapState }> {
    if (this.state.bootstrap.completedAt) throw new Error("Bootstrap has already been completed.");
    if (this.state.staff.some((s) => s.isActive && s.role === "MD")) {
      throw new Error("An active Super Admin already exists; bootstrap is disabled.");
    }
    const email = input.email.trim().toLowerCase();
    if (this.state.staff.some((s) => s.email.toLowerCase() === email)) {
      throw new Error("A staff account with that email already exists.");
    }
    const staff: StoredStaff = {
      id: randomUUID(),
      email,
      fullName: input.fullName.trim(),
      role: "MD",
      isActive: true,
      mfaEnabled: false,
      passwordHash: input.passwordHash,
      lastLoginAt: null,
    };
    this.state.staff.push(staff);
    this.state.bootstrap = {
      completedAt: now(),
      completedByEmail: email,
      superAdminId: staff.id,
      hasActiveSuperAdmin: true,
      enabled: false,
    };
    await this.audit({
      actorType: "system",
      action: "super_admin.bootstrapped",
      entityType: "BOOTSTRAP",
      entityId: staff.id,
      after: { email, role: "MD", actor: input.actorLabel ?? "bootstrap-cli" },
    });
    const state = await this.getBootstrapState();
    return { staff: this.publicStaff(staff), state };
  }

  /* ------------------------------------------------------ customer identity */

  private publicCustomer(customer: StoredCustomerUser): CustomerUser {
    const { passwordHash, ...rest } = customer;
    return clone({ ...rest, hasPassword: Boolean(passwordHash) });
  }

  async ensureCustomerForInquiry(input: { email: string; fullName: string; phone?: string; roleTitle?: string; companyId: string; status?: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" }): Promise<{ customer: CustomerUser; membership: CustomerMembership; created: boolean }> {
    const email = input.email.trim().toLowerCase();
    let customer = this.state.customers.find((item) => item.email.toLowerCase() === email);
    let created = false;
    if (!customer) {
      customer = {
        id: randomUUID(),
        email,
        fullName: input.fullName.trim(),
        phone: input.phone?.trim() || null,
        status: input.status ?? "APPROVED",
        passwordHash: null,
        isActive: true,
        emailVerifiedAt: null,
        createdAt: now(),
      };
      this.state.customers.push(customer);
      created = true;
    } else {
      if (!customer.fullName && input.fullName.trim()) customer.fullName = input.fullName.trim();
      if (!customer.phone && input.phone?.trim()) customer.phone = input.phone.trim();
    }
    let membership = this.state.customerMemberships.find(
      (item) => item.customerUserId === customer.id && item.companyId === input.companyId,
    );
    if (!membership) {
      const companyHasAdmin = this.state.customerMemberships.some(
        (item) => item.companyId === input.companyId && item.isActive && item.role === "COMPANY_ADMIN",
      );
      membership = {
        id: randomUUID(),
        customerUserId: customer.id,
        companyId: input.companyId,
        companyName: this.state.companies.find((c) => c.id === input.companyId)?.name ?? null,
        role: companyHasAdmin ? "MEMBER" : "COMPANY_ADMIN",
        isActive: true,
        createdAt: now(),
      };
      this.state.customerMemberships.push(membership);
    }
    return {
      customer: this.publicCustomer(customer),
      membership: { ...membership, companyName: this.state.companies.find((c) => c.id === membership!.companyId)?.name ?? membership.companyName ?? null },
      created,
    };
  }

  async getCustomerUser(id: string): Promise<CustomerUser | null> {
    const found = this.state.customers.find((customer) => customer.id === id);
    return found ? this.publicCustomer(found) : null;
  }

  async getCustomerByEmail(email: string): Promise<CustomerUser | null> {
    const found = this.state.customers.find((customer) => customer.email.toLowerCase() === email.trim().toLowerCase());
    return found ? this.publicCustomer(found) : null;
  }

  async getCustomerCredentials(email: string): Promise<{ customer: CustomerUser; passwordHash: string | null } | null> {
    const found = this.state.customers.find((customer) => customer.email.toLowerCase() === email.trim().toLowerCase());
    if (!found) return null;
    return { customer: this.publicCustomer(found), passwordHash: found.passwordHash };
  }

  async setCustomerPasswordHash(customerUserId: string, passwordHash: string): Promise<void> {
    const customer = this.state.customers.find((item) => item.id === customerUserId);
    if (!customer) throw new Error("Customer user not found.");
    customer.passwordHash = passwordHash;
  }

  async setCustomerStatus(input: { customerUserId: string; status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED"; approvedByStaffId?: string }): Promise<CustomerUser> {
    const customer = this.state.customers.find((item) => item.id === input.customerUserId);
    if (!customer) throw new Error("Customer user not found.");
    customer.status = input.status;
    if (input.status !== "APPROVED") customer.isActive = true;
    return this.publicCustomer(customer);
  }

  async updateCustomerProfile(input: { customerUserId: string; fullName: string; phone: string | null }): Promise<CustomerUser> {
    const customer = this.state.customers.find((item) => item.id === input.customerUserId);
    if (!customer) throw new Error("Customer user not found.");
    customer.fullName = input.fullName.trim();
    customer.phone = input.phone?.trim() || null;
    return this.publicCustomer(customer);
  }

  async listCustomerMemberships(customerUserId: string): Promise<CustomerMembership[]> {
    return this.state.customerMemberships
      .filter((membership) => membership.customerUserId === customerUserId && membership.isActive)
      .map((membership) => ({
        ...clone(membership),
        companyName: this.state.companies.find((company) => company.id === membership.companyId)?.name ?? membership.companyName ?? null,
      }));
  }

  async listCompanyCustomerUsers(companyId: string): Promise<CustomerUser[]> {
    const ids = new Set(
      this.state.customerMemberships
        .filter((membership) => membership.companyId === companyId && membership.isActive)
        .map((membership) => membership.customerUserId),
    );
    return this.state.customers
      .filter((customer) => ids.has(customer.id) && customer.isActive)
      .map((customer) => this.publicCustomer(customer));
  }

  async addCustomerMembership(input: { customerUserId: string; companyId: string; role?: CustomerRole }): Promise<CustomerMembership> {
    const customer = this.state.customers.find((item) => item.id === input.customerUserId);
    if (!customer) throw new Error("Customer user not found.");
    const company = this.state.companies.find((item) => item.id === input.companyId);
    if (!company) throw new Error("Company not found.");
    const existing = this.state.customerMemberships.find(
      (item) => item.customerUserId === input.customerUserId && item.companyId === input.companyId,
    );
    if (existing) {
      if (!existing.isActive) {
        existing.isActive = true;
        existing.role = input.role ?? existing.role;
      }
      return { ...clone(existing), companyName: company.name };
    }
    const membership: CustomerMembership = {
      id: randomUUID(),
      customerUserId: input.customerUserId,
      companyId: input.companyId,
      companyName: company.name,
      role: input.role ?? "MEMBER",
      isActive: true,
      createdAt: now(),
    };
    this.state.customerMemberships.push(membership);
    return clone(membership);
  }

  async createCustomerLoginToken(input: { customerUserId: string; tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL"; expiresAt: string; ipHash?: string }): Promise<void> {
    const createdAt = now();
    for (const token of this.state.customerLoginTokens) {
      if (token.customerUserId === input.customerUserId && token.purpose === input.purpose && !token.usedAt) {
        token.usedAt = createdAt;
      }
    }
    this.state.customerLoginTokens.push({
      id: randomUUID(),
      customerUserId: input.customerUserId,
      tokenHash: input.tokenHash,
      purpose: input.purpose,
      expiresAt: input.expiresAt,
      usedAt: null,
      ipHash: input.ipHash,
      createdAt,
    });
  }

  async consumeCustomerLoginToken(input: { tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL" }): Promise<CustomerUser | null> {
    const token = this.state.customerLoginTokens.find(
      (item) => item.tokenHash === input.tokenHash && item.purpose === input.purpose && !item.usedAt,
    );
    if (!token || new Date(token.expiresAt).getTime() <= Date.now()) return null;
    const customer = this.state.customers.find((item) => item.id === token.customerUserId && item.isActive);
    if (!customer) return null;
    token.usedAt = now();
    if (!customer.emailVerifiedAt) customer.emailVerifiedAt = token.usedAt;
    return this.publicCustomer(customer);
  }

  async peekCustomerLoginToken(tokenHash: string): Promise<CustomerSessionAuth | null> {
    const token = this.state.customerLoginTokens.find((item) => item.tokenHash === tokenHash && !item.usedAt);
    if (!token || new Date(token.expiresAt).getTime() <= Date.now()) return null;
    const customer = this.state.customers.find((item) => item.id === token.customerUserId && item.isActive);
    if (!customer) return null;
    const memberships = await this.listCustomerMemberships(customer.id);
    if (memberships.length === 0) return null;
    return { customer: this.publicCustomer(customer), memberships };
  }

  async createCustomerSession(input: { tokenHash: string; customerUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void> {
    this.state.customerSessions.push({
      tokenHash: input.tokenHash,
      customerUserId: input.customerUserId,
      expiresAt: input.expiresAt,
      revokedAt: null,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
    });
  }

  async getCustomerSession(tokenHash: string): Promise<CustomerSessionAuth | null> {
    const session = this.state.customerSessions.find((entry) => entry.tokenHash === tokenHash && !entry.revokedAt);
    if (!session || new Date(session.expiresAt).getTime() <= Date.now()) return null;
    const customer = this.state.customers.find((entry) => entry.id === session.customerUserId && entry.isActive);
    if (!customer) return null;
    const memberships = await this.listCustomerMemberships(customer.id);
    if (memberships.length === 0) return null;
    return { customer: this.publicCustomer(customer), memberships };
  }

  async revokeCustomerSession(tokenHash: string): Promise<void> {
    const session = this.state.customerSessions.find((entry) => entry.tokenHash === tokenHash);
    if (session) session.revokedAt = now();
  }

  async revokeAllCustomerSessions(customerUserId: string): Promise<void> {
    for (const session of this.state.customerSessions) {
      if (session.customerUserId === customerUserId) session.revokedAt = now();
    }
  }

  private publicStaff(staff: StoredStaff): StaffUser {
    const { passwordHash: _passwordHash, lastLoginAt: _lastLoginAt, ...rest } = staff;
    return rest;
  }

  /* --------------------------------------------------------------- briefs */

  async createDraft(input: NewBriefInput): Promise<Brief> {
    const attachedCompany = input.companyId
      ? this.state.companies.find((company) => company.id === input.companyId)
      : undefined;
    const company = attachedCompany ?? this.upsertCompany(input.company, input.source);
    const contact = this.upsertContact(company.id, input.contact, input.source);
    const score = completeness({ requirements: input.requirements, company, contact });
    const createdAt = now();
    this.state.referenceSeq += 1;
    const brief: StoredBrief = {
      id: randomUUID(),
      reference: reference(this.state.referenceSeq),
      stage: "DRAFT",
      commercialStage: "NEW",
      companyId: company.id,
      contactId: contact.id,
      ownerId: null,
      campaignId: null,
      companyName: company.name,
      contactName: contact.fullName,
      contactEmail: contact.email,
      contactPhone: contact.phone,
      contactRole: contact.roleTitle,
      countryCode: company.countryCode,
      ownerName: null,
      completenessScore: score,
      requirements: input.requirements,
      version: 1,
      source: input.source ?? null,
      priority: "NORMAL",
      estimatedValue: null,
      currency: "USD",
      declineReason: null,
      lostNote: null,
      firstResponseAt: null,
      lastContactedAt: null,
      nextActionAt: null,
      submittedAt: null,
      slaDueAt: null,
      closedAt: null,
      stageEnteredAt: createdAt,
      lastActivityAt: createdAt,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    };
    this.state.briefs.push(brief);
    this.state.briefVersions.push({
      briefId: brief.id,
      version: 1,
      payload: input.requirements,
      completeness: score,
      createdByType: "BUYER",
      changeReason: "Draft created",
      createdAt,
    });
    return clone(this.toBrief(brief));
  }

  private upsertCompany(input: { name: string; website?: string; countryCode?: string }, source?: string): Company {
    const domain = domainOf(input.website);
    if (domain) {
      const existing = this.state.companies.find((c) => c.domain === domain);
      if (existing) return existing;
    }
    const company: Company = {
      id: randomUUID(),
      name: input.name.trim(),
      legalName: null,
      countryCode: (input.countryCode ?? "US").toUpperCase(),
      website: input.website ?? null,
      domain,
      industry: null,
      sizeBand: null,
      source: source ?? null,
      ownerId: null,
      createdAt: now(),
    };
    this.state.companies.push(company);
    return company;
  }

  private upsertContact(companyId: string, input: { fullName: string; email: string; phone?: string; roleTitle?: string }, source?: string): Contact {
    const existing = this.state.contacts.find(
      (c) => c.companyId === companyId && c.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (existing) return existing;
    const isPrimary = !this.state.contacts.some((c) => c.companyId === companyId && c.isPrimary);
    const contact: Contact = {
      id: randomUUID(),
      companyId,
      fullName: input.fullName.trim(),
      email: input.email.trim(),
      phone: input.phone ?? null,
      roleTitle: input.roleTitle ?? null,
      isPrimary,
      ownerId: null,
      createdAt: now(),
    };
    this.state.contacts.push(contact);
    return contact;
  }

  async getBrief(id: string): Promise<Brief | null> {
    const brief = this.state.briefs.find((b) => b.id === id && !b.deletedAt);
    return brief ? this.toBrief(brief) : null;
  }

  async getBriefByReference(ref: string): Promise<Brief | null> {
    const brief = this.state.briefs.find((b) => b.reference.toLowerCase() === ref.toLowerCase() && !b.deletedAt);
    return brief ? this.toBrief(brief) : null;
  }

  private toBrief(brief: StoredBrief): Brief {
    const company = this.state.companies.find((c) => c.id === brief.companyId);
    const contact = this.state.contacts.find((c) => c.id === brief.contactId);
    const owner = this.state.staff.find((s) => s.id === brief.ownerId);
    return {
      ...brief,
      companyName: company?.name ?? null,
      contactName: contact?.fullName ?? null,
      contactEmail: contact?.email ?? null,
      contactPhone: contact?.phone ?? null,
      contactRole: contact?.roleTitle ?? null,
      countryCode: company?.countryCode ?? null,
      ownerName: owner?.fullName ?? null,
    };
  }

  async updateDraft(id: string, patch: { requirements?: Requirements; company?: Partial<NewBriefInput["company"]>; contact?: Partial<NewBriefInput["contact"]>; completeness?: number }): Promise<Brief> {
    const brief = this.requireBrief(id);
    if (brief.stage !== "DRAFT") throw new Error("Only a draft can be edited.");
    if (patch.requirements) brief.requirements = patch.requirements;
    if (patch.company && brief.companyId) {
      const company = this.state.companies.find((c) => c.id === brief.companyId);
      if (company) {
        if (patch.company.name) company.name = patch.company.name.trim();
        if (patch.company.website !== undefined) {
          company.website = patch.company.website ?? null;
          company.domain = domainOf(patch.company.website) ?? company.domain;
        }
        if (patch.company.countryCode) company.countryCode = patch.company.countryCode.toUpperCase();
      }
    }
    if (patch.contact && brief.contactId) {
      const contact = this.state.contacts.find((c) => c.id === brief.contactId);
      if (contact) {
        if (patch.contact.fullName) contact.fullName = patch.contact.fullName.trim();
        if (patch.contact.email) contact.email = patch.contact.email.trim();
        if (patch.contact.phone !== undefined) contact.phone = patch.contact.phone ?? null;
        if (patch.contact.roleTitle !== undefined) contact.roleTitle = patch.contact.roleTitle ?? null;
      }
    }
    const company = this.state.companies.find((c) => c.id === brief.companyId);
    const contact = this.state.contacts.find((c) => c.id === brief.contactId);
    brief.completenessScore = patch.completeness ?? completeness({ requirements: brief.requirements, company: company ?? {}, contact: contact ?? {} });
    brief.version += 1;
    brief.updatedAt = now();
    this.state.briefVersions.push({
      briefId: brief.id,
      version: brief.version,
      payload: brief.requirements,
      completeness: brief.completenessScore,
      createdByType: "BUYER",
      changeReason: "Draft saved",
      createdAt: brief.updatedAt,
    });
    return clone(this.toBrief(brief));
  }

  async updateBriefRequirements(input: {
    id: string;
    actorId: string;
    requirements: Requirements;
    changeReason: string;
  }): Promise<Brief> {
    const brief = this.requireBrief(input.id);
    const before = clone(brief.requirements);
    const company = this.state.companies.find((c) => c.id === brief.companyId);
    const contact = this.state.contacts.find((c) => c.id === brief.contactId);
    brief.requirements = clone(input.requirements);
    brief.completenessScore = completeness({
      requirements: brief.requirements,
      company: company ?? {},
      contact: contact ?? {},
    });
    brief.version += 1;
    brief.updatedAt = now();
    brief.lastActivityAt = brief.updatedAt;
    this.state.briefVersions.push({
      briefId: brief.id,
      version: brief.version,
      payload: clone(brief.requirements),
      completeness: brief.completenessScore,
      createdByType: "STAFF",
      changeReason: input.changeReason,
      createdAt: brief.updatedAt,
    });
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "brief.requirements_updated",
      entityType: "BRIEF",
      entityId: brief.id,
      before,
      after: { version: brief.version, completeness: brief.completenessScore, reason: input.changeReason },
    });
    return clone(this.toBrief(brief));
  }

  async listBriefVersions(briefId: string): Promise<BriefVersion[]> {
    return this.state.briefVersions
      .filter((v) => v.briefId === briefId)
      .sort((a, b) => b.version - a.version)
      .map((v) => clone(v));
  }

  async recordConsent(input: { briefId: string; type: "PRIVACY" | "MARKETING" | "DATA_TRANSFER"; textVersion: string; granted: boolean; ipHash?: string; userAgent?: string }): Promise<void> {
    const exists = this.state.consents.some(
      (c) => c.briefId === input.briefId && c.type === input.type && c.textVersion === input.textVersion,
    );
    if (exists) return;
    this.state.consents.push({
      briefId: input.briefId,
      type: input.type,
      textVersion: input.textVersion,
      granted: input.granted,
      createdAt: now(),
    });
  }

  async submitBrief(id: string, ctx: { ipHash?: string; userAgent?: string; token?: string; portalUrl?: string; portalPending?: boolean; appUrl?: string }): Promise<Brief> {
    const brief = this.requireBrief(id);
    if (brief.stage !== "DRAFT") throw new Error("This brief has already been submitted.");
    const consent = this.state.consents.find((c) => c.briefId === id && c.type === "PRIVACY" && c.granted);
    if (!consent) throw new Error("Privacy consent is required before submitting.");
    const verification = completeness({
      requirements: brief.requirements,
      company: this.state.companies.find((c) => c.id === brief.companyId) ?? {},
      contact: this.state.contacts.find((c) => c.id === brief.contactId) ?? {},
    });
    if (verification < SUBMIT_COMPLETENESS_THRESHOLD) {
      throw new Error("Complete the core requirement fields before submitting.");
    }
    const submittedAt = now();
    brief.stage = "SUBMITTED";
    brief.commercialStage = STAGE_TO_COMMERCIAL.SUBMITTED;
    brief.completenessScore = verification;
    brief.submittedAt = submittedAt;
    brief.slaDueAt = addBusinessHours(submittedAt, SLA_BUSINESS_HOURS.SUBMITTED).toISOString();
    brief.stageEnteredAt = submittedAt;
    brief.updatedAt = submittedAt;
    this.state.stageEvents.push({
      id: randomUUID(),
      briefId: brief.id,
      fromStage: "DRAFT",
      toStage: "SUBMITTED",
      actorType: "BUYER",
      actorId: null,
      actorName: null,
      reason: "Buyer submitted the brief.",
      createdAt: submittedAt,
    });
    const admin = this.state.staff.find((s) => s.role === "ADMIN" && s.isActive) ?? this.state.staff.find((s) => s.isActive);
    if (admin) {
      await this.createNotification({
        staffUserId: admin.id,
        type: "BRIEF_NEW",
        title: `New brief ${brief.reference}`,
        body: `${brief.contactName} at ${brief.companyName} submitted a ${brief.requirements.category ?? "sourcing"} requirement.`,
        entityType: "BRIEF",
        entityId: brief.id,
        actionUrl: `/admin/briefs/${brief.id}`,
        dedupeKey: `brief-new:${brief.id}`,
      });
      await this.enqueue({
        eventType: "notification.staff_new_brief",
        aggregateType: "BRIEF",
        aggregateId: brief.id,
        payload: { briefId: brief.id, staffUserId: admin.id },
        dedupeKey: `notify-new:${brief.id}`,
      });
    }
    await this.enqueue({
      eventType: "email.brief_acknowledgment",
      aggregateType: "BRIEF",
      aggregateId: brief.id,
      payload: {
        briefId: brief.id,
        to: brief.contactEmail,
        reference: brief.reference,
        token: ctx.token,
        portalUrl: ctx.portalUrl,
        portalPending: ctx.portalPending === true,
        appUrl: ctx.appUrl,
      },
      dedupeKey: `ack:${brief.id}`,
    });
    await this.audit({ actorType: "buyer", action: "brief.submitted", entityType: "BRIEF", entityId: brief.id, after: { stage: "SUBMITTED" }, ipHash: ctx.ipHash });
    return clone(this.toBrief(brief));
  }

  async listBriefs(filter: BriefFilter): Promise<Paginated<Brief>> {
    let rows = this.state.briefs.filter((b) => !b.deletedAt).map((b) => this.toBrief(b));
    if (filter.stage) rows = rows.filter((b) => b.stage === filter.stage);
    if (filter.commercialStage) rows = rows.filter((b) => b.commercialStage === filter.commercialStage);
    if (filter.ownerId) rows = rows.filter((b) => b.ownerId === filter.ownerId);
    if (filter.companyId) rows = rows.filter((b) => b.companyId === filter.companyId);
    if (filter.unassigned) rows = rows.filter((b) => !b.ownerId);
    if (filter.search) {
      const q = filter.search.toLowerCase();
      rows = rows.filter((b) =>
        [b.reference, b.companyName, b.contactName, b.contactEmail, b.requirements.category]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      );
    }
    rows.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
    const total = rows.length;
    const limit = filter.limit ?? 50;
    const offset = filter.offset ?? 0;
    return { items: rows.slice(offset, offset + limit), total, offset, limit };
  }

  async deskQueue(limit = 60): Promise<DeskQueueRow[]> {
    const open = this.state.briefs.filter(
      (b) => !b.deletedAt && !TERMINAL_STAGES.includes(b.stage),
    );
    const rows: DeskQueueRow[] = open.map((b) => {
      const brief = this.toBrief(b);
      return {
        ...brief,
        slaState: slaState(brief.slaDueAt, brief.submittedAt),
        hoursRemaining: hoursRemaining(brief.slaDueAt),
      };
    });
    const order: Record<string, number> = { BREACHED: 0, AT_RISK: 1, ON_TRACK: 2, NONE: 3 };
    rows.sort((a, b) => (order[a.slaState] ?? 9) - (order[b.slaState] ?? 9) || b.lastActivityAt.localeCompare(a.lastActivityAt));
    return rows.slice(0, limit);
  }

  async transitionBrief(input: { id: string; to: Stage; actorType: ActorType; actorId?: string; reason: string; extras?: TransitionExtras }): Promise<Brief> {
    const brief = this.requireBrief(input.id);
    const consent = this.state.consents.some((c) => c.briefId === brief.id && c.type === "PRIVACY" && c.granted);
    const ctx: BriefContext = {
      completenessScore: brief.completenessScore,
      ownerAssigned: Boolean(brief.ownerId),
      decisionRecorded: Boolean(input.extras?.decision),
      declineReason: input.extras?.declineReason,
      consentGranted: consent,
      attachmentsClean: true,
      sampleApproved: Boolean(input.extras?.sampleApproved),
      termsAccepted: Boolean(input.extras?.termsAccepted),
      productionStarted: Boolean(input.extras?.productionStarted),
      reason: input.reason,
    };
    const result = canTransition(brief.stage, input.to, input.actorType, ctx);
    if (!result.allowed) throw new Error(result.message);

    const from = brief.stage;
    const at = now();
    brief.stage = input.to;
    brief.commercialStage = STAGE_TO_COMMERCIAL[input.to];
    brief.stageEnteredAt = at;
    brief.updatedAt = at;
    if (input.actorType === "staff" && !brief.firstResponseAt) brief.firstResponseAt = at;
    if (input.extras?.declineReason) brief.declineReason = input.extras.declineReason;
    if (input.extras?.estimatedValue !== undefined) brief.estimatedValue = input.extras.estimatedValue;
    if (TERMINAL_STAGES.includes(input.to)) brief.closedAt = at;
    if (input.to === "NEEDS_INFO" || input.to === "UNDER_REVIEW") {
      brief.slaDueAt = addBusinessHours(
        at,
        input.to === "UNDER_REVIEW" ? SLA_BUSINESS_HOURS.UNDER_REVIEW : SLA_BUSINESS_HOURS.NEEDS_INFO,
      ).toISOString();
    }
    if (TERMINAL_STAGES.includes(input.to)) brief.slaDueAt = null;
    this.state.stageEvents.push({
      id: randomUUID(),
      briefId: brief.id,
      fromStage: from,
      toStage: input.to,
      actorType: input.actorType.toUpperCase() as "BUYER" | "STAFF" | "SYSTEM",
      actorId: input.actorId ?? null,
      actorName: this.state.staff.find((s) => s.id === input.actorId)?.fullName ?? null,
      reason: input.reason,
      createdAt: at,
    });
    if (input.to === "NEEDS_INFO") {
      await this.enqueue({
        eventType: "email.brief_needs_info",
        aggregateType: "BRIEF",
        aggregateId: brief.id,
        payload: { briefId: brief.id, to: brief.contactEmail, reason: input.reason },
        dedupeKey: `needs-info:${brief.id}:${at}`,
      });
    }
    await this.audit({ actorType: input.actorType, actorId: input.actorId, action: "brief.transitioned", entityType: "BRIEF", entityId: brief.id, before: { stage: from }, after: { stage: input.to, reason: input.reason } });
    return clone(this.toBrief(brief));
  }

  async assignBrief(input: { id: string; ownerId: string; actorId: string; reason: string }): Promise<Brief> {
    const brief = this.requireBrief(input.id);
    const from = brief.ownerId;
    brief.ownerId = input.ownerId;
    brief.updatedAt = now();
    this.state.ownership.push({ id: randomUUID(), briefId: brief.id, fromOwnerId: from, toOwnerId: input.ownerId, actorId: input.actorId, reason: input.reason, createdAt: brief.updatedAt });
    await this.createNotification({
      staffUserId: input.ownerId,
      type: "BRIEF_ASSIGNED",
      title: `Brief ${brief.reference} assigned to you`,
      body: input.reason,
      entityType: "BRIEF",
      entityId: brief.id,
      actionUrl: `/desk/briefs/${brief.id}`,
      dedupeKey: `assigned:${brief.id}:${input.ownerId}:${brief.updatedAt}`,
    });
    await this.audit({ actorType: "staff", actorId: input.actorId, action: "brief.assigned", entityType: "BRIEF", entityId: brief.id, before: { ownerId: from }, after: { ownerId: input.ownerId, reason: input.reason } });
    return clone(this.toBrief(brief));
  }

  async setNextAction(id: string, nextActionAt: string | null): Promise<void> {
    const brief = this.requireBrief(id);
    brief.nextActionAt = nextActionAt;
    brief.updatedAt = now();
  }

  async listStageEvents(briefId: string): Promise<BriefEvent[]> {
    return this.state.stageEvents
      .filter((e) => e.briefId === briefId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((e) => clone(e));
  }

  async listMessages(briefId: string): Promise<BriefMessage[]> {
    return this.state.messages
      .filter((m) => m.briefId === briefId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => clone(m));
  }

  async addMessage(input: { briefId: string; direction: BriefMessage["direction"]; channel?: BriefMessage["channel"]; authorType: BriefMessage["authorType"]; authorId?: string; subject?: string; bodyText: string; deliveryStatus?: string }): Promise<BriefMessage> {
    const message: BriefMessage = {
      id: randomUUID(),
      direction: input.direction,
      channel: input.channel ?? "EMAIL",
      authorType: input.authorType,
      authorId: input.authorId ?? null,
      subject: input.subject ?? null,
      bodyText: input.bodyText,
      deliveryStatus: input.deliveryStatus ?? "QUEUED",
      sentAt: null,
      createdAt: now(),
    };
    this.state.messages.push({ ...message, briefId: input.briefId } as BriefMessage);
    const brief = this.state.briefs.find((b) => b.id === input.briefId);
    if (brief) {
      brief.lastContactedAt = message.createdAt;
      brief.lastActivityAt = message.createdAt;
    }
    return clone(message);
  }

  async markMessageStatus(id: string, status: "QUEUED" | "SENT" | "DELIVERED" | "FAILED"): Promise<void> {
    const message = this.state.messages.find((m) => m.id === id);
    if (!message) return;
    message.deliveryStatus = status;
    if (status === "SENT" || status === "DELIVERED") message.sentAt = now();
  }

  async pipeline(): Promise<PipelineRow[]> {
    const rows = emptyPipelineDefinitions();
    for (const brief of this.state.briefs.filter((b) => !b.deletedAt)) {
      const row = rows.find((r) => r.code === brief.commercialStage);
      if (!row) continue;
      row.briefCount += 1;
      row.totalValue += brief.estimatedValue ?? 0;
      row.weightedValue += (brief.estimatedValue ?? 0) * (row.probability / 100);
    }
    return rows;
  }

  async dashboard(): Promise<DashboardStats> {
    const open = this.state.briefs.filter((b) => !b.deletedAt && !TERMINAL_STAGES.includes(b.stage));
    const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const queue = await this.deskQueue(500);
    const pipeline = await this.pipeline();
    const tasks = this.state.tasks.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS");
    return {
      openBriefs: open.length,
      newThisWeek: this.state.briefs.filter((b) => b.submittedAt && b.submittedAt >= weekAgo).length,
      slaAtRisk: queue.filter((r) => r.slaState === "AT_RISK").length,
      slaBreached: queue.filter((r) => r.slaState === "BREACHED").length,
      qualifiedThisMonth: this.state.briefs.filter((b) => b.stage === "QUALIFIED" && b.stageEnteredAt >= monthAgo).length,
      wonThisMonth: this.state.briefs.filter((b) => b.stage === "COMPLETED" && (b.closedAt ?? "") >= monthAgo).length,
      openPipelineValue: open.reduce((sum, b) => sum + (b.estimatedValue ?? 0), 0),
      weightedPipelineValue: pipeline.reduce((sum, r) => sum + r.weightedValue, 0),
      unassigned: open.filter((b) => !b.ownerId).length,
      openTasks: tasks.length,
      overdueTasks: tasks.filter((t) => t.dueAt && new Date(t.dueAt).getTime() < Date.now()).length,
    };
  }

  /* ------------------------------------------------------------ companies */

  async listCompanies(search?: string): Promise<CompanySummary[]> {
    const q = search?.toLowerCase();
    return this.state.companies
      .filter((c) => !q || c.name.toLowerCase().includes(q) || (c.domain ?? "").includes(q))
      .map((c) => this.toCompanySummary(c))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private toCompanySummary(company: Company): CompanySummary {
    const contacts = this.state.contacts.filter((c) => c.companyId === company.id);
    const briefs = this.state.briefs.filter((b) => b.companyId === company.id && !b.deletedAt);
    const qualifiedStages: Stage[] = ["QUALIFIED", "SAMPLING", "COSTING", "COMMITTED", "IN_PRODUCTION", "COMPLETED"];
    const openPipeline = briefs
      .filter((b) => !["WON", "LOST", "DORMANT", "ARCHIVED"].includes(b.commercialStage))
      .reduce((sum, b) => sum + (b.estimatedValue ?? 0), 0);
    const activityDates = this.state.activities.filter((a) => a.companyId === company.id).map((a) => a.occurredAt);
    const briefDates = briefs.map((b) => b.lastActivityAt);
    const lastActivity = [...activityDates, ...briefDates].sort().at(-1) ?? null;
    const owner = this.state.staff.find((s) => s.id === company.ownerId);
    return {
      ...company,
      ownerName: owner?.fullName ?? null,
      contactCount: contacts.length,
      briefCount: briefs.length,
      qualifiedCount: briefs.filter((b) => qualifiedStages.includes(b.stage)).length,
      openPipelineValue: openPipeline,
      lastActivityAt: lastActivity,
    };
  }

  async getCompany(id: string): Promise<CompanySummary | null> {
    const company = this.state.companies.find((c) => c.id === id);
    return company ? this.toCompanySummary(company) : null;
  }

  async createCompany(input: { name: string; countryCode: string; website?: string; industry?: string; ownerId?: string }): Promise<Company> {
    const domain = domainOf(input.website);
    const existing = domain ? this.state.companies.find((c) => c.domain === domain) : undefined;
    if (existing) return clone(existing);
    const company: Company = {
      id: randomUUID(),
      name: input.name.trim(),
      legalName: null,
      countryCode: input.countryCode.toUpperCase(),
      website: input.website ?? null,
      domain,
      industry: input.industry ?? null,
      sizeBand: null,
      source: "Manual",
      ownerId: input.ownerId ?? null,
      createdAt: now(),
    };
    this.state.companies.push(company);
    return clone(company);
  }

  async updateCompany(id: string, patch: Partial<{ name: string; website: string; industry: string; countryCode: string; ownerId: string | null }>): Promise<Company> {
    const company = this.state.companies.find((c) => c.id === id);
    if (!company) throw new Error("Company not found.");
    if (patch.name !== undefined) company.name = patch.name;
    if (patch.website !== undefined) {
      company.website = patch.website;
      company.domain = domainOf(patch.website);
    }
    if (patch.industry !== undefined) company.industry = patch.industry;
    if (patch.countryCode !== undefined) company.countryCode = patch.countryCode.toUpperCase();
    if (patch.ownerId !== undefined) company.ownerId = patch.ownerId;
    return clone(company);
  }

  /* -------------------------------------------------------------- contacts */

  async listContacts(search?: string, companyId?: string): Promise<Contact[]> {
    const q = search?.toLowerCase();
    return this.state.contacts
      .filter((c) => (!companyId || c.companyId === companyId) && (!q || c.fullName.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)))
      .map((c) => ({
        ...c,
        companyName: this.state.companies.find((co) => co.id === c.companyId)?.name ?? null,
      }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }

  async createContact(input: { companyId?: string; fullName: string; email: string; phone?: string; roleTitle?: string }): Promise<Contact> {
    const existing = this.state.contacts.find(
      (c) => c.email.toLowerCase() === input.email.toLowerCase() && c.companyId === (input.companyId ?? null),
    );
    if (existing) return clone(existing);
    const contact: Contact = {
      id: randomUUID(),
      companyId: input.companyId ?? null,
      fullName: input.fullName.trim(),
      email: input.email.trim(),
      phone: input.phone ?? null,
      roleTitle: input.roleTitle ?? null,
      isPrimary: input.companyId ? !this.state.contacts.some((c) => c.companyId === input.companyId && c.isPrimary) : true,
      ownerId: null,
      createdAt: now(),
    };
    this.state.contacts.push(contact);
    return clone(contact);
  }

  async updateContact(
    id: string,
    patch: Partial<{ fullName: string; email: string; phone: string | null; roleTitle: string | null; isPrimary: boolean }>,
  ): Promise<Contact> {
    const contact = this.state.contacts.find((c) => c.id === id);
    if (!contact) throw new Error("Contact not found.");
    if (patch.fullName !== undefined) contact.fullName = patch.fullName.trim();
    if (patch.email !== undefined) contact.email = patch.email.trim();
    if (patch.phone !== undefined) contact.phone = patch.phone;
    if (patch.roleTitle !== undefined) contact.roleTitle = patch.roleTitle;
    if (patch.isPrimary !== undefined) {
      if (patch.isPrimary && contact.companyId) {
        for (const peer of this.state.contacts) {
          if (peer.companyId === contact.companyId) peer.isPrimary = false;
        }
      }
      contact.isPrimary = patch.isPrimary;
    }
    return clone(contact);
  }

  /* ------------------------------------------------- activities and tasks */

  async listActivities(filter: { briefId?: string; companyId?: string; contactId?: string; limit?: number }): Promise<Activity[]> {
    return this.state.activities
      .filter((a) => (!filter.briefId || a.briefId === filter.briefId) && (!filter.companyId || a.companyId === filter.companyId) && (!filter.contactId || a.contactId === filter.contactId))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, filter.limit ?? 50)
      .map((a) => ({ ...a, ownerName: this.state.staff.find((s) => s.id === a.ownerId)?.fullName ?? null }));
  }

  async createActivity(input: NewActivity & { ownerId: string }): Promise<Activity> {
    const activity: Activity = {
      id: randomUUID(),
      type: input.type,
      direction: input.direction ?? "INTERNAL",
      visibility: input.visibility ?? "TEAM",
      subject: input.subject ?? null,
      body: input.body ?? null,
      briefId: input.briefId ?? null,
      companyId: input.companyId ?? null,
      contactId: input.contactId ?? null,
      occurredAt: input.occurredAt ?? now(),
      durationMinutes: input.durationMinutes ?? null,
      ownerId: input.ownerId,
      createdAt: now(),
    };
    this.state.activities.push(activity);
    const brief = this.state.briefs.find((b) => b.id === activity.briefId);
    if (brief) brief.lastActivityAt = activity.occurredAt;
    return clone(activity);
  }

  async listTasks(filter: { assigneeId?: string; status?: TaskStatus; briefId?: string; companyId?: string; limit?: number }): Promise<Task[]> {
    return this.state.tasks
      .filter((t) => (!filter.assigneeId || t.assigneeId === filter.assigneeId) && (!filter.status || t.status === filter.status) && (!filter.briefId || t.briefId === filter.briefId) && (!filter.companyId || t.companyId === filter.companyId))
      .sort((a, b) => (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"))
      .slice(0, filter.limit ?? 100)
      .map((t) => ({
        ...t,
        assigneeName: this.state.staff.find((s) => s.id === t.assigneeId)?.fullName ?? null,
        briefReference: this.state.briefs.find((b) => b.id === t.briefId)?.reference ?? null,
      }));
  }

  async countOverdueTasks(assigneeId: string): Promise<number> {
    const nowMs = Date.now();
    return this.state.tasks.filter((task) =>
      task.assigneeId === assigneeId &&
      (task.status === "OPEN" || task.status === "IN_PROGRESS") &&
      task.dueAt !== null &&
      new Date(task.dueAt).getTime() < nowMs
    ).length;
  }

  async createTask(input: NewTask & { createdBy: string }): Promise<Task> {
    const task: Task = {
      id: randomUUID(),
      title: input.title,
      description: input.description ?? null,
      status: "OPEN",
      priority: input.priority ?? "NORMAL",
      briefId: input.briefId ?? null,
      companyId: input.companyId ?? null,
      contactId: input.contactId ?? null,
      assigneeId: input.assigneeId ?? input.createdBy,
      dueAt: input.dueAt ?? null,
      completedAt: null,
      createdAt: now(),
    };
    this.state.tasks.push(task);
    return clone(task);
  }

  async updateTask(id: string, patch: { status?: TaskStatus; assigneeId?: string | null; dueAt?: string | null; priority?: Priority }): Promise<Task> {
    const task = this.state.tasks.find((t) => t.id === id);
    if (!task) throw new Error("Task not found.");
    if (patch.status !== undefined) {
      task.status = patch.status;
      if (patch.status === "DONE" && !task.completedAt) task.completedAt = now();
      if (patch.status !== "DONE") task.completedAt = null;
    }
    if (patch.assigneeId !== undefined) task.assigneeId = patch.assigneeId;
    if (patch.dueAt !== undefined) task.dueAt = patch.dueAt;
    if (patch.priority !== undefined) task.priority = patch.priority;
    return clone(task);
  }

  /* ------------------------------------------------------------- knowledge */

  async listApprovedSources(): Promise<KbSource[]> {
    return this.state.kbSources.filter((s) => s.status === "APPROVED").map((s) => clone(s));
  }

  async listAllKbSources(): Promise<KbSource[]> {
    return [...this.state.kbSources]
      .sort((a, b) => a.category.localeCompare(b.category) || a.slug.localeCompare(b.slug) || b.version - a.version)
      .map((s) => clone(s));
  }

  async saveKbSource(input: { id?: string; slug: string; title: string; category: string; body: string; status: KbSource["status"]; actorId: string }): Promise<KbSource> {
    const slug = input.slug.trim().toLowerCase();
    const existingBySlug = this.state.kbSources.filter((s) => s.slug === slug);
    const maxVersion = existingBySlug.reduce((max, s) => Math.max(max, s.version), 0);
    const approvedOn = input.status === "APPROVED" ? new Date().toISOString().slice(0, 10) : null;

    if (input.id) {
      const target = this.state.kbSources.find((s) => s.id === input.id);
      if (!target) throw new Error("Knowledge source not found.");
      const before = { title: target.title, status: target.status, version: target.version };
      if (input.status === "APPROVED") {
        for (const peer of existingBySlug) {
          if (peer.id !== target.id && peer.status === "APPROVED") peer.status = "RETIRED";
        }
      }
      target.slug = slug;
      target.title = input.title.trim();
      target.category = input.category;
      target.body = input.body.trim();
      target.status = input.status;
      target.version = target.version + 1;
      target.approvedOn = approvedOn;
      await this.audit({
        actorType: "staff",
        actorId: input.actorId,
        action: "kb.saved",
        entityType: "KB_SOURCE",
        entityId: target.id,
        before,
        after: { slug: target.slug, status: target.status, version: target.version },
      });
      return clone(target);
    }

    if (input.status === "APPROVED") {
      for (const peer of existingBySlug) {
        if (peer.status === "APPROVED") peer.status = "RETIRED";
      }
    }
    const created: KbSource = {
      id: randomUUID(),
      slug,
      title: input.title.trim(),
      category: input.category,
      body: input.body.trim(),
      version: maxVersion + 1,
      status: input.status,
      approvedOn,
      locale: "en",
    };
    this.state.kbSources.push(created);
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "kb.saved",
      entityType: "KB_SOURCE",
      entityId: created.id,
      after: { slug: created.slug, status: created.status, version: created.version },
    });
    return clone(created);
  }

  async searchKnowledge(query: string, limit: number): Promise<KbMatch[]> {
    return searchApprovedKnowledge(this.state.kbSources, query, limit);
  }

  /* ------------------------------------------------------------- assistant */

  async createAssistantSession(input: { source: string; ipHash?: string }): Promise<{ id: string }> {
    const id = randomUUID();
    this.state.assistantSessions.push({ id, source: input.source, startedAt: now(), ipHash: input.ipHash });
    return { id };
  }

  async assistantSessionExists(id: string): Promise<boolean> {
    return this.state.assistantSessions.some((s) => s.id === id);
  }

  async appendAssistantMessage(input: { sessionId: string; role: "USER" | "ASSISTANT" | "SYSTEM"; content: string; citations?: string[]; fallbackReason?: string | null; latencyMs?: number }): Promise<void> {
    this.state.assistantMessages.push({
      id: randomUUID(),
      sessionId: input.sessionId,
      role: input.role,
      content: input.content,
      citations: input.citations ?? [],
      fallbackReason: input.fallbackReason ?? null,
      latencyMs: input.latencyMs ?? null,
      createdAt: now(),
    });
  }

  async assistantMessages(sessionId: string): Promise<Array<{ role: string; content: string; createdAt: string }>> {
    return this.state.assistantMessages.filter((m) => m.sessionId === sessionId).map((m) => ({ role: m.role, content: m.content, createdAt: m.createdAt }));
  }

  async assistantFallbackRate(): Promise<number> {
    const answers = this.state.assistantMessages.filter((m) => m.role === "ASSISTANT");
    if (answers.length === 0) return 0;
    return answers.filter((m) => m.fallbackReason).length / answers.length;
  }

  /* --------------------------------------------------------- notifications */

  async listNotifications(staffUserId: string, limit = 20): Promise<Notification[]> {
    return this.state.notifications
      .filter((n) => n.staffUserId === staffUserId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, actionUrl: n.actionUrl, readAt: n.readAt, createdAt: n.createdAt }));
  }

  async markNotificationRead(id: string, staffUserId: string): Promise<void> {
    const notification = this.state.notifications.find((n) => n.id === id && n.staffUserId === staffUserId);
    if (notification) notification.readAt = now();
  }

  async createNotification(input: { staffUserId: string; type: string; title: string; body?: string; entityType?: string; entityId?: string; actionUrl?: string; dedupeKey: string }): Promise<void> {
    if (this.state.notifications.some((n) => n.staffUserId === input.staffUserId && n.dedupeKey === input.dedupeKey)) return;
    this.state.notifications.push({
      id: randomUUID(),
      staffUserId: input.staffUserId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      actionUrl: input.actionUrl ?? null,
      readAt: null,
      createdAt: now(),
      dedupeKey: input.dedupeKey,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
    });
  }

  /* --------------------------------------------------------------- outbox */

  async enqueue(input: { eventType: string; aggregateType?: string; aggregateId?: string; payload: Record<string, unknown>; dedupeKey: string }): Promise<void> {
    if (this.state.outbox.some((e) => e.dedupeKey === input.dedupeKey)) return;
    this.state.outbox.push({
      id: randomUUID(),
      eventType: input.eventType,
      aggregateType: input.aggregateType ?? null,
      aggregateId: input.aggregateId ?? null,
      payload: input.payload,
      dedupeKey: input.dedupeKey,
      attempts: 0,
      maxAttempts: 5,
      status: "PENDING",
      runAt: now(),
      lockedBy: null,
    });
  }

  async claimOutbox(limit: number, workerId: string): Promise<OutboxEvent[]> {
    const due = this.state.outbox
      .filter((e) => (e.status === "PENDING" || e.status === "FAILED") && e.runAt <= now())
      .slice(0, limit);
    for (const event of due) {
      event.status = "PROCESSING";
      event.attempts += 1;
      event.lockedBy = workerId;
    }
    return due.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      aggregateType: e.aggregateType,
      aggregateId: e.aggregateId,
      payload: e.payload,
      dedupeKey: e.dedupeKey,
      attempts: e.attempts,
      maxAttempts: e.maxAttempts,
    }));
  }

  async completeOutbox(id: string): Promise<void> {
    const event = this.state.outbox.find((e) => e.id === id);
    if (event) event.status = "DONE";
  }

  async failOutbox(id: string, error: string): Promise<void> {
    const event = this.state.outbox.find((e) => e.id === id);
    if (!event) return;
    event.lockedBy = null;
    if (event.attempts >= event.maxAttempts) {
      event.status = "DEAD";
    } else {
      event.status = "FAILED";
      event.runAt = new Date(Date.now() + Math.min(300_000, 2 ** event.attempts * 1000)).toISOString();
    }
    void error;
  }

  /* ----------------------------------------------- quotations and revisions */

  private quotationRevisionView(revision: QuotationRevision): QuotationRevision {
    return clone(revision);
  }

  async listQuotations(filter: { briefId?: string; companyId?: string }): Promise<Quotation[]> {
    return this.state.quotations
      .filter((quotation) => (!filter.briefId || quotation.briefId === filter.briefId) && (!filter.companyId || quotation.companyId === filter.companyId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((quotation) => clone(quotation));
  }

  async getQuotation(id: string): Promise<Quotation | null> {
    const found = this.state.quotations.find((quotation) => quotation.id === id);
    return found ? clone(found) : null;
  }

  async createQuotation(input: NewQuotationInput): Promise<{ quotation: Quotation; revision: QuotationRevision }> {
    if (this.state.quotations.some((quotation) => quotation.quotationNumber.toLowerCase() === input.quotationNumber.toLowerCase())) {
      throw new Error("A quotation with that number already exists.");
    }
    const at = now();
    const status: QuotationStatus = input.status === "DRAFT" ? "DRAFT" : "ISSUED";
    const quotation: Quotation = {
      id: randomUUID(),
      quotationNumber: input.quotationNumber.trim(),
      briefId: input.briefId,
      companyId: input.companyId,
      currency: input.currency.toUpperCase(),
      currentRevision: 1,
      status,
      createdBy: input.createdBy,
      createdAt: at,
      updatedAt: at,
    };
    const revision: QuotationRevision = {
      id: randomUUID(),
      quotationId: quotation.id,
      revision: 1,
      status,
      currency: quotation.currency,
      content: clone(input.content),
      createdBy: input.createdBy,
      createdAt: at,
      approvedByCustomerUserId: null,
      approvedAt: null,
      approvalTermsRef: null,
      rejectionReason: null,
    };
    this.state.quotations.push(quotation);
    this.state.quotationRevisions.push(revision);
    await this.audit({
      actorType: "staff",
      actorId: input.createdBy,
      action: "quotation.created",
      entityType: "QUOTATION",
      entityId: quotation.id,
      after: { quotationNumber: quotation.quotationNumber, revision: 1, status },
    });
    return { quotation: clone(quotation), revision: this.quotationRevisionView(revision) };
  }

  async reviseQuotation(input: { quotationId: string; actorId: string; content: QuotationContent }): Promise<{ quotation: Quotation; revision: QuotationRevision }> {
    const quotation = this.state.quotations.find((item) => item.id === input.quotationId);
    if (!quotation) throw new Error("Quotation not found.");
    const priorRevisions = this.state.quotationRevisions.filter((item) => item.quotationId === quotation.id);
    const nextRevision = Math.max(0, ...priorRevisions.map((item) => item.revision)) + 1;
    const at = now();
    for (const prior of priorRevisions) {
      if (prior.status === "ISSUED") prior.status = "SUPERSEDED";
    }
    const revision: QuotationRevision = {
      id: randomUUID(),
      quotationId: quotation.id,
      revision: nextRevision,
      status: "ISSUED",
      currency: quotation.currency,
      content: clone(input.content),
      createdBy: input.actorId,
      createdAt: at,
      approvedByCustomerUserId: null,
      approvedAt: null,
      approvalTermsRef: null,
      rejectionReason: null,
    };
    this.state.quotationRevisions.push(revision);
    quotation.currentRevision = nextRevision;
    quotation.status = "ISSUED";
    quotation.updatedAt = at;
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "quotation.revised",
      entityType: "QUOTATION",
      entityId: quotation.id,
      before: { currentRevision: nextRevision - 1 },
      after: { revision: nextRevision, status: "ISSUED" },
    });
    return { quotation: clone(quotation), revision: this.quotationRevisionView(revision) };
  }

  async listQuotationRevisions(quotationId: string): Promise<QuotationRevision[]> {
    return this.state.quotationRevisions
      .filter((revision) => revision.quotationId === quotationId)
      .sort((a, b) => b.revision - a.revision)
      .map((revision) => this.quotationRevisionView(revision));
  }

  async getQuotationRevision(quotationId: string, revision: number): Promise<QuotationRevision | null> {
    const found = this.state.quotationRevisions.find((item) => item.quotationId === quotationId && item.revision === revision);
    return found ? this.quotationRevisionView(found) : null;
  }

  async approveQuotation(input: { quotationId: string; revision: number; customerUserId: string; termsRef: string }): Promise<QuotationRevision> {
    const quotation = this.state.quotations.find((item) => item.id === input.quotationId);
    if (!quotation) throw new Error("Quotation not found.");
    const revision = this.state.quotationRevisions.find((item) => item.quotationId === input.quotationId && item.revision === input.revision);
    if (!revision) throw new Error("Quotation revision not found.");
    if (revision.status === "APPROVED") throw new Error("This quotation revision is already approved and immutable.");
    if (revision.status !== "ISSUED") throw new Error("Only an issued quotation revision can be approved.");
    if (quotation.currentRevision !== revision.revision) throw new Error("A newer quotation revision has been issued.");
    const at = now();
    const before = { status: revision.status };
    revision.status = "APPROVED";
    revision.approvedByCustomerUserId = input.customerUserId;
    revision.approvedAt = at;
    revision.approvalTermsRef = input.termsRef;
    quotation.status = "APPROVED";
    quotation.updatedAt = at;
    await this.audit({
      actorType: "buyer",
      actorId: input.customerUserId,
      action: "quotation.approved",
      entityType: "QUOTATION",
      entityId: quotation.id,
      before,
      after: { revision: revision.revision, status: "APPROVED", approvedAt: at, termsRef: input.termsRef },
    });
    return this.quotationRevisionView(revision);
  }

  async rejectQuotation(input: { quotationId: string; revision: number; customerUserId: string; reason: string }): Promise<QuotationRevision> {
    const quotation = this.state.quotations.find((item) => item.id === input.quotationId);
    if (!quotation) throw new Error("Quotation not found.");
    const revision = this.state.quotationRevisions.find((item) => item.quotationId === input.quotationId && item.revision === input.revision);
    if (!revision) throw new Error("Quotation revision not found.");
    if (revision.status === "APPROVED") throw new Error("An approved quotation revision is immutable.");
    if (revision.status !== "ISSUED") throw new Error("Only an issued quotation revision can be rejected.");
    if (quotation.currentRevision !== revision.revision) throw new Error("A newer quotation revision has been issued.");
    const at = now();
    revision.status = "REJECTED";
    revision.rejectionReason = input.reason;
    quotation.status = "REJECTED";
    quotation.updatedAt = at;
    await this.audit({
      actorType: "buyer",
      actorId: input.customerUserId,
      action: "quotation.rejected",
      entityType: "QUOTATION",
      entityId: quotation.id,
      after: { revision: revision.revision, status: "REJECTED", reason: input.reason },
    });
    return this.quotationRevisionView(revision);
  }

  /* ------------------------------------------------------ orders & invoices */

  async listOrders(filter: { companyId?: string; briefId?: string }): Promise<OrderRecord[]> {
    return this.state.orders
      .filter((order) => (!filter.companyId || order.companyId === filter.companyId) && (!filter.briefId || order.briefId === filter.briefId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((order) => clone(order));
  }

  async getOrder(id: string): Promise<OrderRecord | null> {
    const found = this.state.orders.find((order) => order.id === id);
    return found ? clone(found) : null;
  }

  async createOrder(input: NewOrderInput): Promise<OrderRecord> {
    if (this.state.orders.some((order) => order.orderNumber.toLowerCase() === input.orderNumber.toLowerCase())) {
      throw new Error("An order with that number already exists.");
    }
    const at = now();
    const order: OrderRecord = {
      id: randomUUID(),
      orderNumber: input.orderNumber.trim(),
      companyId: input.companyId,
      briefId: input.briefId ?? null,
      quotationId: input.quotationId ?? null,
      quotationRevisionId: input.quotationRevisionId ?? null,
      status: input.status ?? "CONFIRMED",
      productionStage: input.productionStage ?? "Not started",
      sampleStatus: input.sampleStatus ?? "Pending",
      inspectionStatus: input.inspectionStatus ?? "Not scheduled",
      shipmentStatus: input.shipmentStatus ?? "Not shipped",
      carrier: input.carrier ?? null,
      trackingNumber: input.trackingNumber ?? null,
      estimatedDelivery: input.estimatedDelivery ?? null,
      createdAt: at,
      updatedAt: at,
    };
    this.state.orders.push(order);
    return clone(order);
  }

  async updateOrderMilestones(input: { id: string; actorId: string; status?: OrderStatus; productionStage?: string; sampleStatus?: string; inspectionStatus?: string; shipmentStatus?: string; carrier?: string; trackingNumber?: string; estimatedDelivery?: string }): Promise<OrderRecord> {
    const order = this.state.orders.find((item) => item.id === input.id);
    if (!order) throw new Error("Order not found.");
    const before = {
      status: order.status,
      productionStage: order.productionStage,
      sampleStatus: order.sampleStatus,
      inspectionStatus: order.inspectionStatus,
      shipmentStatus: order.shipmentStatus,
      carrier: order.carrier,
      trackingNumber: order.trackingNumber,
      estimatedDelivery: order.estimatedDelivery,
    };
    if (input.status !== undefined) order.status = input.status;
    if (input.productionStage !== undefined) order.productionStage = input.productionStage;
    if (input.sampleStatus !== undefined) order.sampleStatus = input.sampleStatus;
    if (input.inspectionStatus !== undefined) order.inspectionStatus = input.inspectionStatus;
    if (input.shipmentStatus !== undefined) order.shipmentStatus = input.shipmentStatus;
    if (input.carrier !== undefined) order.carrier = input.carrier;
    if (input.trackingNumber !== undefined) order.trackingNumber = input.trackingNumber;
    if (input.estimatedDelivery !== undefined) order.estimatedDelivery = input.estimatedDelivery;
    order.updatedAt = now();
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "order.milestones_updated",
      entityType: "ORDER",
      entityId: order.id,
      before,
      after: {
        status: order.status,
        productionStage: order.productionStage,
        sampleStatus: order.sampleStatus,
        inspectionStatus: order.inspectionStatus,
        shipmentStatus: order.shipmentStatus,
      },
    });
    return clone(order);
  }

  async listInvoices(filter: { companyId?: string; briefId?: string; orderId?: string }): Promise<Invoice[]> {
    return this.state.invoices
      .filter((invoice) => (!filter.companyId || invoice.companyId === filter.companyId) && (!filter.briefId || invoice.briefId === filter.briefId) && (!filter.orderId || invoice.orderId === filter.orderId))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
      .map((invoice) => clone(invoice));
  }

  async getInvoice(id: string): Promise<Invoice | null> {
    const found = this.state.invoices.find((invoice) => invoice.id === id);
    return found ? clone(found) : null;
  }

  async createInvoice(input: NewInvoiceInput): Promise<Invoice> {
    if (this.state.invoices.some((invoice) => invoice.invoiceNumber.toLowerCase() === input.invoiceNumber.toLowerCase())) {
      throw new Error("An invoice with that number already exists.");
    }
    const at = now();
    const invoice: Invoice = {
      id: randomUUID(),
      invoiceNumber: input.invoiceNumber.trim(),
      companyId: input.companyId,
      orderId: input.orderId ?? null,
      briefId: input.briefId ?? null,
      currency: input.currency.toUpperCase(),
      amount: input.amount,
      status: "ISSUED",
      dueDate: input.dueDate ?? null,
      issuedAt: input.issuedAt ?? at,
      paidAt: null,
      paymentReference: null,
      createdAt: at,
      updatedAt: at,
    };
    this.state.invoices.push(invoice);
    return clone(invoice);
  }

  async markInvoicePaid(input: { invoiceId: string; actorId: string; amount: number; method: string; reference: string; note?: string; ipHash?: string }): Promise<{ invoice: Invoice; payment: Payment }> {
    const actor = this.state.staff.find((item) => item.id === input.actorId && item.isActive);
    if (!actor || actor.role !== "MD") {
      await this.audit({
        actorType: "staff",
        actorId: input.actorId,
        action: "invoice.mark_paid_denied",
        entityType: "INVOICE",
        entityId: input.invoiceId,
        after: { reason: "role_not_authorized", role: actor?.role ?? null },
        ipHash: input.ipHash,
      });
      throw new Error("Only the Super Admin (MD/CEO) may mark an invoice as paid.");
    }
    const invoice = this.state.invoices.find((item) => item.id === input.invoiceId);
    if (!invoice) throw new Error("Invoice not found.");
    if (invoice.status === "PAID") throw new Error("This invoice is already marked paid.");
    if (invoice.status === "VOID") throw new Error("A void invoice cannot be paid.");
    if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Payment amount must be greater than zero.");
    const at = now();
    const payment: Payment = {
      id: randomUUID(),
      invoiceId: invoice.id,
      amount: input.amount,
      currency: invoice.currency,
      method: input.method,
      reference: input.reference,
      recordedByStaffId: input.actorId,
      recordedAt: at,
      note: input.note ?? null,
    };
    this.state.payments.push(payment);
    const totalPaid = this.state.payments
      .filter((item) => item.invoiceId === invoice.id)
      .reduce((sum, item) => sum + item.amount, 0);
    const before = { status: invoice.status };
    if (totalPaid + 0.005 >= invoice.amount) {
      invoice.status = "PAID";
      invoice.paidAt = at;
      invoice.paymentReference = input.reference;
    }
    invoice.updatedAt = at;
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "invoice.payment_recorded",
      entityType: "INVOICE",
      entityId: invoice.id,
      before,
      after: { status: invoice.status, paymentId: payment.id, amount: input.amount, method: input.method, reference: input.reference },
      ipHash: input.ipHash,
    });
    return { invoice: clone(invoice), payment: clone(payment) };
  }

  async listPayments(invoiceId: string): Promise<Payment[]> {
    return this.state.payments
      .filter((payment) => payment.invoiceId === invoiceId)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .map((payment) => clone(payment));
  }

  /* ---------------------------------------------------------- DPP module */

  async listDppParties(): Promise<DppParty[]> {
    return this.state.dppParties
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((party) => clone(party));
  }

  async createDppParty(input: NewDppPartyInput): Promise<DppParty> {
    if (input.companyId && !this.state.companies.some((company) => company.id === input.companyId)) {
      throw new DppError("INVALID_REFERENCE", 422, "CRM company not found.");
    }
    const at = now();
    const party: DppParty = {
      id: randomUUID(),
      companyId: input.companyId ?? null,
      partyKind: input.partyKind,
      name: input.name.trim(),
      externalReference: input.externalReference?.trim() || null,
      countryCode: input.countryCode?.toUpperCase() ?? null,
      verificationStatus: "unknown",
      createdBy: input.createdBy,
      createdAt: at,
      updatedAt: at,
    };
    this.state.dppParties.push(party);
    return clone(party);
  }

  async listDppFacilities(partyId?: string): Promise<DppFacility[]> {
    return this.state.dppFacilities
      .filter((facility) => !partyId || facility.partyId === partyId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((facility) => clone(facility));
  }

  async createDppFacility(input: NewDppFacilityInput): Promise<DppFacility> {
    if (!this.state.dppParties.some((party) => party.id === input.partyId)) {
      throw new DppError("NOT_FOUND", 404, "DPP party not found.");
    }
    const at = now();
    const facility: DppFacility = {
      id: randomUUID(),
      partyId: input.partyId,
      facilityCode: input.facilityCode?.trim() || null,
      name: input.name.trim(),
      countryCode: input.countryCode?.toUpperCase() ?? null,
      externalReference: input.externalReference?.trim() || null,
      verificationStatus: "unknown",
      createdBy: input.createdBy,
      createdAt: at,
      updatedAt: at,
    };
    this.state.dppFacilities.push(facility);
    return clone(facility);
  }

  async listDppProducts(): Promise<DppProduct[]> {
    return this.state.dppProducts
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((product) => clone(product));
  }

  async createDppProduct(input: NewDppProductInput): Promise<DppProduct> {
    const gtin = gtin14Schema.parse(input.gtin);
    if (this.state.dppProducts.some((product) => product.gtin === gtin)) {
      throw new DppError("CONFLICT", 409, "A DPP product with that GTIN already exists.");
    }
    if (!this.state.dppParties.some((party) => party.id === input.responsiblePartyId)) {
      throw new DppError("NOT_FOUND", 404, "Responsible DPP party not found.");
    }
    const at = now();
    const product: DppProduct = {
      id: randomUUID(),
      gtin,
      sku: input.sku?.trim() || null,
      styleCode: input.styleCode?.trim() || null,
      productName: input.productName?.trim() || null,
      responsiblePartyId: input.responsiblePartyId,
      createdBy: input.createdBy,
      createdAt: at,
      updatedAt: at,
    };
    this.state.dppProducts.push(product);
    return clone(product);
  }

  async listDppPassports(limit = 100): Promise<DppPassportSummary[]> {
    return this.state.dppPassports
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, Math.max(1, Math.min(200, limit)))
      .flatMap((passport) => {
        const product = this.state.dppProducts.find((item) => item.id === passport.productId);
        return product ? [{ ...clone(passport), product: clone(product) }] : [];
      });
  }

  async getDppPassport(id: string): Promise<DppPassportDetail | null> {
    const passport = this.state.dppPassports.find((item) => item.id === id);
    if (!passport) return null;
    const product = this.state.dppProducts.find((item) => item.id === passport.productId);
    const responsibleParty = product
      ? this.state.dppParties.find((party) => party.id === product.responsiblePartyId)
      : null;
    if (!product || !responsibleParty) return null;
    return {
      ...clone(passport),
      product: clone(product),
      responsibleParty: clone(responsibleParty),
      materials: this.state.dppMaterials
        .filter((item) => item.passportId === id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((item) => clone(item)),
      traceability: this.state.dppTraceability
        .filter((item) => item.passportId === id)
        .sort((a, b) => a.tier - b.tier || a.createdAt.localeCompare(b.createdAt))
        .map((item) => clone(item)),
      useGuidance: clone(this.state.dppUseGuidance.find((item) => item.passportId === id) ?? null),
      certificates: this.state.dppCertificates
        .filter((item) => item.passportId === id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((item) => clone(item)),
      lifecycleEvents: this.state.dppLifecycleEvents
        .filter((item) => item.passportId === id)
        .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
        .map((item) => clone(item)),
    };
  }

  async getPublishedDppPassport(gtin: string, batchLot: string): Promise<DppPassportDetail | null> {
    const normalizedGtin = gtin14Schema.parse(gtin);
    const product = this.state.dppProducts.find((item) => item.gtin === normalizedGtin);
    if (!product) return null;
    const passport = this.state.dppPassports.find(
      (item) =>
        item.productId === product.id &&
        item.batchLot === batchLot &&
        item.publicationStatus === "PUBLISHED",
    );
    return passport ? this.getDppPassport(passport.id) : null;
  }

  async createDppPassport(input: NewDppPassportInput): Promise<DppPassport> {
    if (!this.state.dppProducts.some((product) => product.id === input.productId)) {
      throw new DppError("NOT_FOUND", 404, "DPP product not found.");
    }
    if (input.orderId && !this.state.orders.some((order) => order.id === input.orderId)) {
      throw new DppError("NOT_FOUND", 404, "Order not found.");
    }
    if (input.briefId && !this.state.briefs.some((brief) => brief.id === input.briefId)) {
      throw new DppError("NOT_FOUND", 404, "Brief not found.");
    }
    if (this.state.dppPassports.some((passport) => passport.productId === input.productId && passport.batchLot === input.batchLot)) {
      throw new Error("A passport already exists for this product and batch/lot.");
    }
    const at = now();
    const passport: DppPassport = {
      id: randomUUID(),
      productId: input.productId,
      batchLot: input.batchLot.trim(),
      orderId: input.orderId ?? null,
      briefId: input.briefId ?? null,
      productionDate: input.productionDate ?? null,
      fabricWeightGsm: input.fabricWeightGsm ?? null,
      schemaVersion: "eu-espr-textile-draft-v1",
      publicationStatus: "DRAFT",
      verificationStatus: "pending_verification",
      identityStatus: "pending_verification",
      materialsStatus: input.fabricWeightGsm == null ? "unknown" : "pending_verification",
      traceabilityStatus: "unknown",
      sustainabilityStatus: "unknown",
      useCircularityStatus: "unknown",
      publishedAt: null,
      createdBy: input.createdBy,
      updatedBy: input.createdBy,
      createdAt: at,
      updatedAt: at,
    };
    this.state.dppPassports.push(passport);
    this.state.dppLifecycleEvents.push({
      id: randomUUID(),
      passportId: passport.id,
      eventType: "CREATED",
      occurredAt: at,
      actorId: input.createdBy,
      partyId: null,
      facilityId: null,
      details: {},
      sourceReference: null,
      createdAt: at,
    });
    return clone(passport);
  }

  async updateDppPassportDraft(input: UpdateDppPassportDraftInput): Promise<DppPassport> {
    const passport = this.state.dppPassports.find((item) => item.id === input.id);
    if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    if (passport.publicationStatus !== "DRAFT") {
      throw new DppError("INVALID_STATE", 409, "Only draft DPP passports can be edited.");
    }
    if (input.productionDate !== undefined) passport.productionDate = input.productionDate;
    if (input.fabricWeightGsm !== undefined) passport.fabricWeightGsm = input.fabricWeightGsm;
    passport.updatedBy = input.actorId;
    passport.updatedAt = now();
    return clone(passport);
  }

  async addDppMaterial(input: NewDppMaterialInput): Promise<DppMaterial> {
    const passport = this.requireDraftDppPassport(input.passportId);
    const material: DppMaterial = {
      id: randomUUID(),
      passportId: input.passportId,
      materialName: input.materialName.trim(),
      fibreName: input.fibreName.trim(),
      percentage: input.percentage,
      verificationStatus: "pending_verification",
      sourceReference: input.sourceReference?.trim() || null,
      createdBy: input.createdBy,
      createdAt: now(),
    };
    this.state.dppMaterials.push(material);
    passport.materialsStatus = "pending_verification";
    passport.updatedBy = input.createdBy;
    passport.updatedAt = material.createdAt;
    return clone(material);
  }

  async addDppTraceability(input: NewDppTraceabilityInput): Promise<DppTraceability> {
    const passport = this.requireDraftDppPassport(input.passportId);
    if (input.partyId && !this.state.dppParties.some((party) => party.id === input.partyId)) {
      throw new DppError("NOT_FOUND", 404, "DPP party not found.");
    }
    if (input.facilityId) {
      const facility = this.state.dppFacilities.find((item) => item.id === input.facilityId);
      if (!facility) throw new DppError("NOT_FOUND", 404, "DPP facility not found.");
      if (input.partyId && facility.partyId !== input.partyId) {
        throw new DppError("INVALID_REFERENCE", 422, "DPP facility does not belong to the selected party.");
      }
    }
    const traceability: DppTraceability = {
      id: randomUUID(),
      passportId: input.passportId,
      tier: input.tier,
      stage: input.stage,
      partyId: input.partyId ?? null,
      facilityId: input.facilityId ?? null,
      countryCode: input.countryCode?.toUpperCase() ?? null,
      publicVisible: input.publicVisible ?? false,
      verificationStatus: "pending_verification",
      sourceReference: input.sourceReference?.trim() || null,
      createdBy: input.createdBy,
      createdAt: now(),
    };
    this.state.dppTraceability.push(traceability);
    passport.traceabilityStatus = "pending_verification";
    passport.updatedBy = input.createdBy;
    passport.updatedAt = traceability.createdAt;
    return clone(traceability);
  }

  async upsertDppUseGuidance(input: UpsertDppUseGuidanceInput): Promise<DppUseGuidance> {
    const passport = this.requireDraftDppPassport(input.passportId);
    const at = now();
    let guidance = this.state.dppUseGuidance.find((item) => item.passportId === input.passportId);
    if (guidance) {
      guidance.careInstructions = input.careInstructions?.trim() || null;
      guidance.repairabilityGuidance = input.repairabilityGuidance?.trim() || null;
      guidance.endOfLifeInstructions = input.endOfLifeInstructions?.trim() || null;
      guidance.sourceReference = input.sourceReference?.trim() || null;
      guidance.verificationStatus = "pending_verification";
      guidance.updatedBy = input.actorId;
      guidance.updatedAt = at;
    } else {
      guidance = {
        id: randomUUID(),
        passportId: input.passportId,
        careInstructions: input.careInstructions?.trim() || null,
        repairabilityGuidance: input.repairabilityGuidance?.trim() || null,
        endOfLifeInstructions: input.endOfLifeInstructions?.trim() || null,
        verificationStatus: "pending_verification",
        sourceReference: input.sourceReference?.trim() || null,
        createdBy: input.actorId,
        updatedBy: input.actorId,
        createdAt: at,
        updatedAt: at,
      };
      this.state.dppUseGuidance.push(guidance);
    }
    passport.useCircularityStatus = "pending_verification";
    passport.updatedBy = input.actorId;
    passport.updatedAt = at;
    return clone(guidance);
  }

  async addDppCertificate(input: NewDppCertificateInput): Promise<DppCertificate> {
    const passport = this.requireDraftDppPassport(input.passportId);
    if (input.partyId && !this.state.dppParties.some((party) => party.id === input.partyId)) {
      throw new DppError("NOT_FOUND", 404, "DPP party not found.");
    }
    if (input.documentId && !this.state.documents.some((document) => document.id === input.documentId)) {
      throw new DppError("NOT_FOUND", 404, "Document not found.");
    }
    const certificate: DppCertificate = {
      id: randomUUID(),
      passportId: input.passportId,
      partyId: input.partyId ?? null,
      certificateType: input.certificateType.trim(),
      issuer: input.issuer?.trim() || null,
      reference: input.reference?.trim() || null,
      scope: input.scope?.trim() || null,
      validFrom: input.validFrom ?? null,
      validUntil: input.validUntil ?? null,
      verificationStatus: "pending_verification",
      evidenceUrl: input.evidenceUrl ?? null,
      documentId: input.documentId ?? null,
      sha256Hash: input.sha256Hash?.toLowerCase() ?? null,
      publicVisible: input.publicVisible ?? false,
      createdBy: input.createdBy,
      createdAt: now(),
    };
    this.state.dppCertificates.push(certificate);
    passport.sustainabilityStatus = "pending_verification";
    passport.updatedBy = input.createdBy;
    passport.updatedAt = certificate.createdAt;
    return clone(certificate);
  }

  async appendDppLifecycleEvent(input: NewDppLifecycleEventInput): Promise<DppLifecycleEvent> {
    const passport = this.state.dppPassports.find((item) => item.id === input.passportId);
    if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    if (passport.publicationStatus === "REVOKED") {
      throw new DppError("INVALID_STATE", 409, "A revoked DPP passport cannot receive lifecycle events.");
    }
    if (input.partyId && !this.state.dppParties.some((party) => party.id === input.partyId)) {
      throw new DppError("NOT_FOUND", 404, "DPP party not found.");
    }
    if (input.facilityId && !this.state.dppFacilities.some((facility) => facility.id === input.facilityId)) {
      throw new DppError("NOT_FOUND", 404, "DPP facility not found.");
    }
    const event: DppLifecycleEvent = {
      id: randomUUID(),
      passportId: input.passportId,
      eventType: input.eventType,
      occurredAt: input.occurredAt,
      actorId: input.actorId,
      partyId: input.partyId ?? null,
      facilityId: input.facilityId ?? null,
      details: clone(input.details ?? {}),
      sourceReference: input.sourceReference?.trim() || null,
      createdAt: now(),
    };
    this.state.dppLifecycleEvents.push(event);
    return clone(event);
  }

  async setDppPassportSectionStatus(input: {
    id: string;
    actorId: string;
    section: DppPassportSection;
    status: DppVerificationStatus;
  }): Promise<DppPassport> {
    const passport = this.state.dppPassports.find((item) => item.id === input.id);
    if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    if (passport.publicationStatus === "REVOKED") {
      throw new DppError("INVALID_STATE", 409, "A revoked DPP passport cannot be verified.");
    }
    if (input.status === "verified" && !this.dppSectionHasRecords(passport, input.section)) {
      throw new DppError("INVALID_STATE", 409, "A section cannot be verified without a supplied record.");
    }

    switch (input.section) {
      case "identity":
        passport.identityStatus = input.status;
        break;
      case "materials":
        passport.materialsStatus = input.status;
        for (const material of this.state.dppMaterials.filter((item) => item.passportId === passport.id)) {
          material.verificationStatus = input.status;
        }
        break;
      case "traceability":
        passport.traceabilityStatus = input.status;
        for (const record of this.state.dppTraceability.filter((item) => item.passportId === passport.id)) {
          record.verificationStatus = input.status;
        }
        break;
      case "sustainability":
        passport.sustainabilityStatus = input.status;
        for (const certificate of this.state.dppCertificates.filter((item) => item.passportId === passport.id)) {
          certificate.verificationStatus = input.status;
        }
        break;
      case "use_circularity":
        passport.useCircularityStatus = input.status;
        for (const guidance of this.state.dppUseGuidance.filter((item) => item.passportId === passport.id)) {
          guidance.verificationStatus = input.status;
          guidance.updatedBy = input.actorId;
          guidance.updatedAt = now();
        }
        break;
    }
    passport.verificationStatus = this.aggregateDppStatus(passport);
    passport.updatedBy = input.actorId;
    passport.updatedAt = now();
    return clone(passport);
  }

  async publishDppPassport(input: { id: string; actorId: string }): Promise<DppPassport> {
    const passport = this.state.dppPassports.find((item) => item.id === input.id);
    if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    if (passport.publicationStatus === "REVOKED") {
      throw new DppError("INVALID_STATE", 409, "A revoked DPP passport cannot be published.");
    }
    if (passport.publicationStatus === "DRAFT") {
      passport.publicationStatus = "PUBLISHED";
      passport.publishedAt = now();
    }
    passport.updatedBy = input.actorId;
    passport.updatedAt = now();
    return clone(passport);
  }

  async revokeDppPassport(input: { id: string; actorId: string }): Promise<DppPassport> {
    const passport = this.state.dppPassports.find((item) => item.id === input.id);
    if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    passport.publicationStatus = "REVOKED";
    passport.verificationStatus = "revoked";
    passport.publishedAt ??= now();
    passport.updatedBy = input.actorId;
    passport.updatedAt = now();
    return clone(passport);
  }

  private requireDraftDppPassport(id: string): DppPassport {
    const passport = this.state.dppPassports.find((item) => item.id === id);
    if (!passport) throw new DppError("NOT_FOUND", 404, "DPP passport not found.");
    if (passport.publicationStatus !== "DRAFT") {
      throw new DppError("INVALID_STATE", 409, "DPP passport content is immutable after publication.");
    }
    return passport;
  }

  private dppSectionHasRecords(passport: DppPassport, section: DppPassportSection): boolean {
    switch (section) {
      case "identity":
        return Boolean(this.state.dppProducts.find((item) => item.id === passport.productId)?.gtin);
      case "materials": {
        const materials = this.state.dppMaterials.filter((item) => item.passportId === passport.id);
        const percentageTotal = materials.reduce((sum, item) => sum + item.percentage, 0);
        return materials.length > 0 && Math.abs(percentageTotal - 100) <= 0.01;
      }
      case "traceability":
        return this.state.dppTraceability.some((item) => item.passportId === passport.id);
      case "sustainability":
        return this.state.dppCertificates.some(
          (item) =>
            item.passportId === passport.id &&
            (item.evidenceUrl !== null || item.documentId !== null),
        );
      case "use_circularity":
        return this.state.dppUseGuidance.some((item) => item.passportId === passport.id);
    }
  }

  private aggregateDppStatus(passport: DppPassport): DppVerificationStatus {
    const statuses = [
      passport.identityStatus,
      passport.materialsStatus,
      passport.traceabilityStatus,
      passport.sustainabilityStatus,
      passport.useCircularityStatus,
    ];
    if (statuses.includes("revoked")) return "revoked";
    if (statuses.includes("expired")) return "expired";
    if (statuses.every((status) => status === "unknown")) return "unknown";
    if (statuses.every((status) => status === "verified")) return "verified";
    return "pending_verification";
  }

  /* --------------------------------------------------------------- documents */

  async listDocuments(filter: { companyId?: string; briefId?: string; orderId?: string; invoiceId?: string; customerVisible?: boolean }): Promise<DocumentRecord[]> {
    return this.state.documents
      .filter((document) =>
        (!filter.companyId || document.companyId === filter.companyId) &&
        (!filter.briefId || document.briefId === filter.briefId) &&
        (!filter.orderId || document.orderId === filter.orderId) &&
        (!filter.invoiceId || document.invoiceId === filter.invoiceId) &&
        (filter.customerVisible === undefined || document.customerVisible === filter.customerVisible))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((document) => clone(document));
  }

  async getDocument(id: string): Promise<DocumentRecord | null> {
    const found = this.state.documents.find((document) => document.id === id);
    return found ? clone(found) : null;
  }

  async createDocument(input: NewDocumentInput): Promise<DocumentRecord> {
    if (!input.briefId && !input.orderId && !input.quotationRevisionId && !input.invoiceId) {
      throw new Error("A document must be linked to a business record.");
    }
    const at = now();
    const document: DocumentRecord = {
      id: randomUUID(),
      companyId: input.companyId,
      briefId: input.briefId ?? null,
      orderId: input.orderId ?? null,
      quotationRevisionId: input.quotationRevisionId ?? null,
      invoiceId: input.invoiceId ?? null,
      title: input.title.trim(),
      filename: input.filename.trim(),
      mime: input.mime,
      sizeBytes: input.sizeBytes,
      storageKey: input.storageKey ?? `private/${randomUUID()}`,
      contentText: input.contentText ?? null,
      customerVisible: input.customerVisible ?? false,
      uploadedByType: input.uploadedByType ?? "STAFF",
      uploadedById: input.uploadedById ?? null,
      createdAt: at,
    };
    this.state.documents.push(document);
    return clone(document);
  }

  /* ------------------------------------------------------- idempotency/audit */

  async getIdempotency(scope: string, key: string): Promise<IdempotencyRecord | null> {
    const record = this.state.idempotency.get(`${scope}:${key}`);
    if (!record || new Date(record.expiresAt).getTime() <= Date.now()) return null;
    return clone(record);
  }

  async putIdempotency(input: IdempotencyRecord): Promise<void> {
    this.state.idempotency.set(`${input.scope}:${input.key}`, clone(input));
  }

  async audit(input: { actorType: ActorType; actorId?: string; action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown; requestId?: string; ipHash?: string }): Promise<void> {
    this.state.audit.push({
      id: randomUUID(),
      actorType: input.actorType.toUpperCase(),
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
      requestId: input.requestId ?? null,
      ipHash: input.ipHash ?? null,
      createdAt: now(),
    });
  }

  async listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
    return [...this.state.audit]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit)
      .map((entry) => {
        const actorId = (entry.actorId as string | null) ?? null;
        const staff = actorId ? this.state.staff.find((s) => s.id === actorId) : null;
        const customer = actorId ? this.state.customers.find((c) => c.id === actorId) : null;
        return {
          id: String(entry.id),
          actorType: String(entry.actorType ?? "SYSTEM"),
          actorId,
          actorName: staff?.fullName ?? customer?.fullName ?? null,
          action: String(entry.action ?? ""),
          entityType: String(entry.entityType ?? ""),
          entityId: (entry.entityId as string | null) ?? null,
          before: entry.before ?? null,
          after: entry.after ?? null,
          createdAt: String(entry.createdAt),
        };
      });
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const countEvent = (event: string) =>
      this.state.audit.filter((a) => a.action === `analytics.${event}`).length;
    const answers = this.state.assistantMessages.filter((m) => m.role === "ASSISTANT");
    const questions = this.state.assistantMessages.filter((m) => m.role === "USER").length;
    const fallbackRate = answers.length === 0 ? 0 : answers.filter((m) => m.fallbackReason).length / answers.length;
    return {
      pageViews: countEvent("page_view"),
      categoryViews: countEvent("product_category_view"),
      formStarts: countEvent("inquiry_form_start"),
      formSubmits: countEvent("inquiry_form_submit") + this.state.briefs.filter((b) => b.submittedAt).length,
      assistantOpens: countEvent("ai_assistant_open"),
      assistantSessions: this.state.assistantSessions.length,
      assistantQuestions: questions,
      assistantFallbackRate: fallbackRate,
    };
  }

  private requireBrief(id: string): StoredBrief {
    const brief = this.state.briefs.find((b) => b.id === id && !b.deletedAt);
    if (!brief) throw new Error("Brief not found.");
    return brief;
  }
}
