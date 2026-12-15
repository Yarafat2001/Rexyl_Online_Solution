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
import type { Requirements } from "@/domain/brief";
import type { Stage, ActorType } from "@/domain/stages";
import type { StaffRole } from "@/domain/permissions";

export type NewBriefInput = {
  contact: { fullName: string; email: string; phone?: string; roleTitle?: string };
  company: { name: string; website?: string; countryCode?: string };
  requirements: Requirements;
  marketingConsent?: boolean;
  source?: string;
  campaign?: { utmSource?: string; utmMedium?: string; utmCampaign?: string };
  ipHash?: string;
  userAgent?: string;
};

export type TransitionExtras = {
  decision?: "PROCEED" | "DECLINE";
  declineReason?: string;
  sampleApproved?: boolean;
  termsAccepted?: boolean;
  productionStarted?: boolean;
  estimatedValue?: number | null;
};

export type OutboxEvent = {
  id: string;
  eventType: string;
  aggregateType: string | null;
  aggregateId: string | null;
  payload: Record<string, unknown>;
  dedupeKey: string;
  attempts: number;
  maxAttempts: number;
};

export type IdempotencyRecord = {
  scope: string;
  key: string;
  requestHash: string;
  responseStatus: number | null;
  responseBody: unknown;
  expiresAt: string;
};

export type SessionRecord = {
  tokenHash: string;
  staffUserId: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type KbMatch = {
  source: KbSource;
  score: number;
  excerpt: string;
};

export type NewActivity = {
  type: Activity["type"];
  direction?: Activity["direction"];
  visibility?: Activity["visibility"];
  subject?: string;
  body?: string;
  briefId?: string;
  companyId?: string;
  contactId?: string;
  occurredAt?: string;
  durationMinutes?: number;
  ownerId?: string;
};

export type NewTask = {
  title: string;
  description?: string;
  priority?: Priority;
  briefId?: string;
  companyId?: string;
  contactId?: string;
  assigneeId?: string;
  dueAt?: string;
};

/**
 * Storage contract for the whole application.
 *
 * Two adapters implement it: PostgreSQL (production) and memory (development and
 * tests without a database). Business rules live in `src/domain` and the service
 * layer, not in either adapter, so the two cannot drift apart.
 */
export interface Repository {
  readonly kind: "postgres" | "memory";
  init(): Promise<void>;

  /* ---------------------------------------------------------------- staff */
  findStaffByEmail(email: string): Promise<StaffUser | null>;
  getStaffCredentials(email: string): Promise<{ staff: StaffUser; passwordHash: string } | null>;
  getStaffPasswordHash(email: string): Promise<string | null>;
  getStaff(id: string): Promise<StaffUser | null>;
  listStaff(): Promise<StaffUser[]>;
  listAllStaff(): Promise<StaffUser[]>;
  createStaff(input: { email: string; fullName: string; role: StaffRole; passwordHash: string }): Promise<StaffUser>;
  setStaffPasswordHash(id: string, passwordHash: string): Promise<void>;
  updateStaffUser(input: { id: string; actorId: string; role?: StaffRole; isActive?: boolean }): Promise<StaffUser>;
  recordStaffLogin(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void>;
  setStaffLogin(id: string): Promise<void>;
  createSession(input: { tokenHash: string; staffUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void>;
  getSession(tokenHash: string): Promise<{ session: SessionRecord; staff: StaffUser } | null>;
  revokeSession(tokenHash: string): Promise<void>;
  revokeAllSessions(staffUserId: string): Promise<void>;

  /* --------------------------------------------------------------- briefs */
  createDraft(input: NewBriefInput): Promise<Brief>;
  getBrief(id: string): Promise<Brief | null>;
  getBriefByReference(reference: string): Promise<Brief | null>;
  updateDraft(id: string, patch: { requirements?: Requirements; company?: Partial<NewBriefInput["company"]>; contact?: Partial<NewBriefInput["contact"]>; completeness?: number }): Promise<Brief>;
  updateBriefRequirements(input: { id: string; actorId: string; requirements: Requirements; changeReason: string }): Promise<Brief>;
  listBriefVersions(briefId: string): Promise<BriefVersion[]>;
  recordConsent(input: { briefId: string; type: "PRIVACY" | "MARKETING" | "DATA_TRANSFER"; textVersion: string; granted: boolean; ipHash?: string; userAgent?: string }): Promise<void>;
  submitBrief(id: string, ctx: { ipHash?: string; userAgent?: string; token?: string }): Promise<Brief>;
  listBriefs(filter: BriefFilter): Promise<Paginated<Brief>>;
  deskQueue(limit?: number): Promise<DeskQueueRow[]>;
  transitionBrief(input: { id: string; to: Stage; actorType: ActorType; actorId?: string; reason: string; extras?: TransitionExtras }): Promise<Brief>;
  assignBrief(input: { id: string; ownerId: string; actorId: string; reason: string }): Promise<Brief>;
  setNextAction(id: string, nextActionAt: string | null): Promise<void>;
  listStageEvents(briefId: string): Promise<BriefEvent[]>;
  listMessages(briefId: string): Promise<BriefMessage[]>;
  addMessage(input: { briefId: string; direction: BriefMessage["direction"]; channel?: BriefMessage["channel"]; authorType: BriefMessage["authorType"]; authorId?: string; subject?: string; bodyText: string; deliveryStatus?: string }): Promise<BriefMessage>;
  markMessageStatus(id: string, status: "QUEUED" | "SENT" | "DELIVERED" | "FAILED"): Promise<void>;
  pipeline(): Promise<PipelineRow[]>;
  dashboard(): Promise<DashboardStats>;

  /* ------------------------------------------------------------ companies */
  listCompanies(search?: string): Promise<CompanySummary[]>;
  getCompany(id: string): Promise<CompanySummary | null>;
  createCompany(input: { name: string; countryCode: string; website?: string; industry?: string; ownerId?: string }): Promise<Company>;
  updateCompany(id: string, patch: Partial<{ name: string; website: string; industry: string; countryCode: string; ownerId: string | null }>): Promise<Company>;

  /* -------------------------------------------------------------- contacts */
  listContacts(search?: string): Promise<Contact[]>;
  createContact(input: { companyId?: string; fullName: string; email: string; phone?: string; roleTitle?: string }): Promise<Contact>;
  updateContact(id: string, patch: Partial<{ fullName: string; email: string; phone: string | null; roleTitle: string | null; isPrimary: boolean }>): Promise<Contact>;

  /* ------------------------------------------------- activities and tasks */
  listActivities(filter: { briefId?: string; companyId?: string; contactId?: string; limit?: number }): Promise<Activity[]>;
  createActivity(input: NewActivity & { ownerId: string }): Promise<Activity>;
  listTasks(filter: { assigneeId?: string; status?: TaskStatus; briefId?: string; companyId?: string; limit?: number }): Promise<Task[]>;
  countOverdueTasks(assigneeId: string): Promise<number>;
  createTask(input: NewTask & { createdBy: string }): Promise<Task>;
  updateTask(id: string, patch: { status?: TaskStatus; assigneeId?: string | null; dueAt?: string | null; priority?: Priority }): Promise<Task>;

  /* ------------------------------------------------------------- knowledge */
  listApprovedSources(): Promise<KbSource[]>;
  listAllKbSources(): Promise<KbSource[]>;
  saveKbSource(input: { id?: string; slug: string; title: string; category: string; body: string; status: KbSource["status"]; actorId: string }): Promise<KbSource>;
  searchKnowledge(query: string, limit: number): Promise<KbMatch[]>;

  /* ------------------------------------------------------------- assistant */
  createAssistantSession(input: { source: string; ipHash?: string }): Promise<{ id: string }>;
  assistantSessionExists(id: string): Promise<boolean>;
  appendAssistantMessage(input: { sessionId: string; role: "USER" | "ASSISTANT" | "SYSTEM"; content: string; citations?: string[]; fallbackReason?: string | null; latencyMs?: number }): Promise<void>;
  assistantMessages(sessionId: string): Promise<Array<{ role: string; content: string; createdAt: string }>>;
  assistantFallbackRate(): Promise<number>;

  /* --------------------------------------------------------- notifications */
  listNotifications(staffUserId: string, limit?: number): Promise<Notification[]>;
  markNotificationRead(id: string, staffUserId: string): Promise<void>;
  createNotification(input: { staffUserId: string; type: string; title: string; body?: string; entityType?: string; entityId?: string; actionUrl?: string; dedupeKey: string }): Promise<void>;

  /* --------------------------------------------------------------- outbox */
  enqueue(input: { eventType: string; aggregateType?: string; aggregateId?: string; payload: Record<string, unknown>; dedupeKey: string }): Promise<void>;
  claimOutbox(limit: number, workerId: string): Promise<OutboxEvent[]>;
  completeOutbox(id: string): Promise<void>;
  failOutbox(id: string, error: string): Promise<void>;

  /* ------------------------------------------------------- idempotency/audit */
  getIdempotency(scope: string, key: string): Promise<IdempotencyRecord | null>;
  putIdempotency(input: IdempotencyRecord): Promise<void>;
  audit(input: { actorType: ActorType; actorId?: string; action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown; requestId?: string; ipHash?: string }): Promise<void>;
  listAuditLogs(limit?: number): Promise<AuditLogEntry[]>;
  getAnalyticsSummary(): Promise<AnalyticsSummary>;
}

export type { Brief, BriefFilter };
