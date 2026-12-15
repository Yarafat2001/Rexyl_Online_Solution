import { randomUUID } from "node:crypto";
import type {
  Activity,
  AnalyticsSummary,
  AuditLogEntry,
  Brief,
  BriefEvent,
  BriefFilter,
  BriefMessage,
  BriefVersion,
  Company,
  CompanySummary,
  Contact,
  DashboardStats,
  DeskQueueRow,
  KbSource,
  Notification,
  Paginated,
  PipelineRow,
  Priority,
  StaffUser,
  Task,
  TaskStatus,
} from "@/lib/types";
import type {
  IdempotencyRecord,
  KbMatch,
  NewActivity,
  NewBriefInput,
  NewTask,
  OutboxEvent,
  Repository,
  SessionRecord,
  TransitionExtras,
} from "@/lib/repo";
import { scoreBrief, type Requirements } from "@/domain/brief";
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
import { seedMemory } from "@/lib/seed-memory";

type StoredStaff = StaffUser & { passwordHash: string; lastLoginAt: string | null };
type StoredBrief = Brief & { deletedAt: string | null };

type MemoryState = {
  staff: StoredStaff[];
  sessions: SessionRecord[];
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

  constructor() {
    this.state = this.buildSeed();
  }

  private buildSeed(): MemoryState {
    const seed = seedMemory();
    return {
      staff: seed.staff.map((s) => ({ ...s, lastLoginAt: null })),
      sessions: [],
      companies: seed.companies,
      contacts: seed.contacts,
      briefs: seed.briefs.map((b) => ({ ...b, deletedAt: null })),
      stageEvents: seed.stageEvents,
      messages: seed.messages,
      activities: seed.activities,
      tasks: seed.tasks,
      ownership: [],
      consents: seed.consents,
      briefVersions: seed.briefVersions,
      kbSources: seed.kbSources,
      assistantSessions: [],
      assistantMessages: [],
      notifications: [],
      outbox: [],
      idempotency: new Map(),
      audit: [],
      referenceSeq: seed.referenceSeq,
    };
  }

  async init(): Promise<void> {
    /* already seeded in the constructor */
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
    if (staff.id === input.actorId && input.isActive === false) {
      throw new Error("You cannot deactivate your own active session.");
    }
    const before = { role: staff.role, isActive: staff.isActive };
    if (input.role !== undefined) staff.role = input.role;
    if (input.isActive !== undefined) {
      staff.isActive = input.isActive;
      if (!input.isActive) await this.revokeAllSessions(staff.id);
    }
    await this.audit({
      actorType: "staff",
      actorId: input.actorId,
      action: "staff.updated",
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

  private publicStaff(staff: StoredStaff): StaffUser {
    const { passwordHash: _passwordHash, lastLoginAt: _lastLoginAt, ...rest } = staff;
    return rest;
  }

  /* --------------------------------------------------------------- briefs */

  async createDraft(input: NewBriefInput): Promise<Brief> {
    const company = this.upsertCompany(input.company, input.source);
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

  async submitBrief(id: string, ctx: { ipHash?: string; userAgent?: string; token?: string }): Promise<Brief> {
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
    const coordinator = this.state.staff.find((s) => s.role === "COORDINATOR" && s.isActive) ?? this.state.staff.find((s) => s.isActive);
    if (coordinator) {
      await this.createNotification({
        staffUserId: coordinator.id,
        type: "BRIEF_NEW",
        title: `New brief ${brief.reference}`,
        body: `${brief.contactName} at ${brief.companyName} submitted a ${brief.requirements.category ?? "sourcing"} requirement.`,
        entityType: "BRIEF",
        entityId: brief.id,
        actionUrl: `/desk/briefs/${brief.id}`,
        dedupeKey: `brief-new:${brief.id}`,
      });
      await this.enqueue({
        eventType: "email.brief_acknowledgment",
        aggregateType: "BRIEF",
        aggregateId: brief.id,
        payload: { briefId: brief.id, to: brief.contactEmail, reference: brief.reference, token: ctx.token },
        dedupeKey: `ack:${brief.id}`,
      });
      await this.enqueue({
        eventType: "notification.staff_new_brief",
        aggregateType: "BRIEF",
        aggregateId: brief.id,
        payload: { briefId: brief.id, staffUserId: coordinator.id },
        dedupeKey: `notify-new:${brief.id}`,
      });
    }
    await this.audit({ actorType: "buyer", action: "brief.submitted", entityType: "BRIEF", entityId: brief.id, after: { stage: "SUBMITTED" }, ipHash: ctx.ipHash });
    return clone(this.toBrief(brief));
  }

  async listBriefs(filter: BriefFilter): Promise<Paginated<Brief>> {
    let rows = this.state.briefs.filter((b) => !b.deletedAt).map((b) => this.toBrief(b));
    if (filter.stage) rows = rows.filter((b) => b.stage === filter.stage);
    if (filter.commercialStage) rows = rows.filter((b) => b.commercialStage === filter.commercialStage);
    if (filter.ownerId) rows = rows.filter((b) => b.ownerId === filter.ownerId);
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

  async listContacts(search?: string): Promise<Contact[]> {
    const q = search?.toLowerCase();
    return this.state.contacts
      .filter((c) => !q || c.fullName.toLowerCase().includes(q) || c.email.toLowerCase().includes(q))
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
    const rawTerms = query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOPWORDS.has(t));
    if (rawTerms.length === 0) return [];
    const expanded = new Set<string>(rawTerms);
    for (const term of rawTerms) {
      const syns = KB_SYNONYMS[term];
      if (syns) {
        for (const s of syns) expanded.add(s);
      }
      if (term.endsWith("s") && term.length > 4) expanded.add(term.slice(0, -1));
    }
    const terms = [...expanded];
    const matches: KbMatch[] = [];
    for (const source of this.state.kbSources.filter((s) => s.status === "APPROVED")) {
      const title = source.title.toLowerCase();
      const category = source.category.toLowerCase();
      const body = source.body.toLowerCase();
      let score = 0;
      for (const term of terms) {
        const weight = rawTerms.includes(term) ? 1 : 0.65;
        if (title.includes(term)) score += 2 * weight;
        if (category.includes(term)) score += 1.5 * weight;
        const occurrences = body.split(term).length - 1;
        if (occurrences > 0) score += Math.min(2, (0.6 + occurrences * 0.2) * weight);
      }
      const normalised = Math.min(1, score / (rawTerms.length * 2));
      if (normalised >= 0.18) {
        const firstTerm = terms.find((t) => body.includes(t));
        const index = firstTerm ? Math.max(0, body.indexOf(firstTerm) - 120) : 0;
        const excerpt = source.body.slice(index, index + 420).trim();
        matches.push({ source: clone(source), score: normalised, excerpt });
      }
    }
    return matches.sort((a, b) => b.score - a.score).slice(0, limit);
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
        return {
          id: String(entry.id),
          actorType: String(entry.actorType ?? "SYSTEM"),
          actorId,
          actorName: staff?.fullName ?? null,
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

const KB_SYNONYMS: Record<string, string[]> = {
  polo: ["polos", "knits"],
  tshirt: ["t-shirts", "knits"],
  tee: ["t-shirts", "knits"],
  hoodie: ["hoodies", "sweatshirts", "knits"],
  jeans: ["denim"],
  denim: ["jeans"],
  sweater: ["sweaters", "knit"],
  cardigan: ["sweaters", "knit"],
  workwear: ["workwear", "uniforms"],
  uniform: ["workwear", "uniforms"],
  uniforms: ["workwear", "uniforms"],
  office: ["baridhara", "gulshan", "dhaka", "address"],
  address: ["baridhara", "gulshan", "dhaka", "road-12"],
  location: ["dhaka", "bangladesh", "baridhara"],
  dhaka: ["bangladesh", "baridhara", "hours"],
  hours: ["sunday", "thursday", "dhaka"],
  director: ["khairul", "managing"],
  khairul: ["managing", "director"],
  phone: ["01713042328", "contact"],
  email: ["info@rexyl.net", "sourcing@rexyl.net", "contact"],
  reach: ["contact", "email", "brief"],
  submit: ["brief", "six-step", "acknowledgment"],
  after: ["acknowledgment", "qualify", "brief"],
  timing: ["hours", "acknowledgment", "standard"],
  response: ["acknowledgment", "hours", "standard"],
  fabric: ["fabrics", "materials", "imported"],
  yarns: ["yarn", "materials"],
  trim: ["trims", "materials"],
  factory: ["factories", "manufacturing", "partners"],
  factories: ["partners", "manufacturing"],
  usa: ["united", "states", "markets"],
  nordic: ["europe", "markets"],
  middle: ["east", "markets"],
};

const STOPWORDS = new Set([
  "the", "and", "for", "you", "your", "with", "that", "this", "what", "how", "does", "did", "are", "can",
  "our", "have", "has", "from", "about", "into", "will", "would", "could", "should", "there", "their", "them",
  "then", "than", "when", "where", "which", "who", "why", "not", "but", "all", "any", "may", "also", "just",
]);
