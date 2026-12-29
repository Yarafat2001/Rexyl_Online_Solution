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
  InvoiceStatus,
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
import type { Requirements } from "@/domain/brief";
import type { Stage, ActorType } from "@/domain/stages";
import type { StaffRole } from "@/domain/permissions";

export type NewBriefInput = {
  contact: { fullName: string; email: string; phone?: string; roleTitle?: string };
  company: { name: string; website?: string; countryCode?: string };
  /** Attach the draft to an existing company record instead of matching or creating one. */
  companyId?: string;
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

export type CustomerSessionRecord = {
  tokenHash: string;
  customerUserId: string;
  expiresAt: string;
  revokedAt: string | null;
};

export type CustomerSessionAuth = {
  customer: CustomerUser;
  memberships: CustomerMembership[];
};

export type NewQuotationInput = {
  briefId: string;
  companyId: string;
  quotationNumber: string;
  currency: string;
  createdBy: string;
  content: QuotationContent;
  status?: QuotationStatus;
};

export type NewOrderInput = {
  orderNumber: string;
  companyId: string;
  briefId?: string;
  quotationId?: string;
  quotationRevisionId?: string;
  status?: OrderStatus;
  productionStage?: string;
  sampleStatus?: string;
  inspectionStatus?: string;
  shipmentStatus?: string;
  carrier?: string;
  trackingNumber?: string;
  estimatedDelivery?: string;
};

export type NewInvoiceInput = {
  invoiceNumber: string;
  companyId: string;
  orderId?: string;
  briefId?: string;
  currency: string;
  amount: number;
  dueDate?: string;
  issuedAt?: string;
};

export type NewDocumentInput = {
  companyId: string;
  briefId?: string;
  orderId?: string;
  quotationRevisionId?: string;
  invoiceId?: string;
  title: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  storageKey?: string;
  contentText?: string;
  customerVisible?: boolean;
  uploadedByType?: DocumentRecord["uploadedByType"];
  uploadedById?: string;
};

export type NewDppPartyInput = {
  partyKind: DppPartyKind;
  name: string;
  companyId?: string;
  externalReference?: string;
  countryCode?: string;
  createdBy: string;
};

export type NewDppFacilityInput = {
  partyId: string;
  facilityCode?: string;
  name: string;
  countryCode?: string;
  externalReference?: string;
  createdBy: string;
};

export type NewDppProductInput = {
  gtin: string;
  sku?: string;
  styleCode?: string;
  productName?: string;
  responsiblePartyId: string;
  createdBy: string;
};

export type NewDppPassportInput = {
  productId: string;
  batchLot: string;
  orderId?: string;
  briefId?: string;
  productionDate?: string;
  fabricWeightGsm?: number;
  createdBy: string;
};

export type UpdateDppPassportDraftInput = {
  id: string;
  actorId: string;
  productionDate?: string | null;
  fabricWeightGsm?: number | null;
};

export type NewDppMaterialInput = {
  passportId: string;
  materialName: string;
  fibreName: string;
  percentage: number;
  sourceReference?: string;
  createdBy: string;
};

export type NewDppTraceabilityInput = {
  passportId: string;
  tier: 1 | 2 | 3;
  stage: DppTraceabilityStage;
  partyId?: string;
  facilityId?: string;
  countryCode?: string;
  publicVisible?: boolean;
  sourceReference?: string;
  createdBy: string;
};

export type UpsertDppUseGuidanceInput = {
  passportId: string;
  careInstructions?: string;
  repairabilityGuidance?: string;
  endOfLifeInstructions?: string;
  sourceReference?: string;
  actorId: string;
};

export type NewDppCertificateInput = {
  passportId: string;
  partyId?: string;
  certificateType: string;
  issuer?: string;
  reference?: string;
  scope?: string;
  validFrom?: string;
  validUntil?: string;
  evidenceUrl?: string;
  documentId?: string;
  sha256Hash?: string;
  publicVisible?: boolean;
  createdBy: string;
};

export type NewDppLifecycleEventInput = {
  passportId: string;
  eventType: DppLifecycleEventType;
  occurredAt: string;
  actorId: string;
  partyId?: string;
  facilityId?: string;
  details?: Record<string, unknown>;
  sourceReference?: string;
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

  /* -------------------------------------------- staff invitations/bootstrap */
  createStaffInvitation(input: { email: string; fullName: string; role: StaffRole; invitedBy: string; tokenHash: string; expiresAt: string }): Promise<StaffInvitation>;
  listStaffInvitations(): Promise<StaffInvitation[]>;
  getInvitationByTokenHash(tokenHash: string): Promise<StaffInvitation | null>;
  revokeStaffInvitation(input: { id: string; actorId: string }): Promise<StaffInvitation>;
  acceptStaffInvitation(input: { tokenHash: string; passwordHash: string }): Promise<{ staff: StaffUser; invitation: StaffInvitation }>;
  getBootstrapState(): Promise<BootstrapState>;
  completeBootstrap(input: { email: string; fullName: string; passwordHash: string; actorLabel?: string }): Promise<{ staff: StaffUser; state: BootstrapState }>;

  /* ------------------------------------------------------ customer identity */
  ensureCustomerForInquiry(input: { email: string; fullName: string; phone?: string; roleTitle?: string; companyId: string; status?: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" }): Promise<{ customer: CustomerUser; membership: CustomerMembership; created: boolean }>;
  getCustomerUser(id: string): Promise<CustomerUser | null>;
  getCustomerByEmail(email: string): Promise<CustomerUser | null>;
  getCustomerCredentials(email: string): Promise<{ customer: CustomerUser; passwordHash: string | null } | null>;
  setCustomerPasswordHash(customerUserId: string, passwordHash: string): Promise<void>;
  setCustomerStatus(input: { customerUserId: string; status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED"; approvedByStaffId?: string }): Promise<CustomerUser>;
  updateCustomerProfile(input: { customerUserId: string; fullName: string; phone: string | null }): Promise<CustomerUser>;
  listCustomerMemberships(customerUserId: string): Promise<CustomerMembership[]>;
  listCompanyCustomerUsers(companyId: string): Promise<CustomerUser[]>;
  addCustomerMembership(input: { customerUserId: string; companyId: string; role?: CustomerRole }): Promise<CustomerMembership>;
  createCustomerLoginToken(input: { customerUserId: string; tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL"; expiresAt: string; ipHash?: string }): Promise<void>;
  consumeCustomerLoginToken(input: { tokenHash: string; purpose: "LOGIN" | "VERIFY_EMAIL" }): Promise<CustomerUser | null>;
  /** Non-consuming lookup used to show who is signing in before the token is redeemed by POST. */
  peekCustomerLoginToken(tokenHash: string): Promise<CustomerSessionAuth | null>;
  createCustomerSession(input: { tokenHash: string; customerUserId: string; expiresAt: string; ipHash?: string; userAgent?: string }): Promise<void>;
  getCustomerSession(tokenHash: string): Promise<CustomerSessionAuth | null>;
  revokeCustomerSession(tokenHash: string): Promise<void>;
  revokeAllCustomerSessions(customerUserId: string): Promise<void>;

  /* --------------------------------------------------------------- briefs */
  createDraft(input: NewBriefInput): Promise<Brief>;
  getBrief(id: string): Promise<Brief | null>;
  getBriefByReference(reference: string): Promise<Brief | null>;
  updateDraft(id: string, patch: { requirements?: Requirements; company?: Partial<NewBriefInput["company"]>; contact?: Partial<NewBriefInput["contact"]>; completeness?: number }): Promise<Brief>;
  updateBriefRequirements(input: { id: string; actorId: string; requirements: Requirements; changeReason: string }): Promise<Brief>;
  listBriefVersions(briefId: string): Promise<BriefVersion[]>;
  recordConsent(input: { briefId: string; type: "PRIVACY" | "MARKETING" | "DATA_TRANSFER"; textVersion: string; granted: boolean; ipHash?: string; userAgent?: string }): Promise<void>;
  submitBrief(id: string, ctx: { ipHash?: string; userAgent?: string; token?: string; portalUrl?: string; portalPending?: boolean; appUrl?: string }): Promise<Brief>;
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
  listContacts(search?: string, companyId?: string): Promise<Contact[]>;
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

  /* ----------------------------------------------- quotations and revisions */
  listQuotations(filter: { briefId?: string; companyId?: string }): Promise<Quotation[]>;
  getQuotation(id: string): Promise<Quotation | null>;
  createQuotation(input: NewQuotationInput): Promise<{ quotation: Quotation; revision: QuotationRevision }>;
  reviseQuotation(input: { quotationId: string; actorId: string; content: QuotationContent }): Promise<{ quotation: Quotation; revision: QuotationRevision }>;
  listQuotationRevisions(quotationId: string): Promise<QuotationRevision[]>;
  getQuotationRevision(quotationId: string, revision: number): Promise<QuotationRevision | null>;
  approveQuotation(input: { quotationId: string; revision: number; customerUserId: string; termsRef: string }): Promise<QuotationRevision>;
  rejectQuotation(input: { quotationId: string; revision: number; customerUserId: string; reason: string }): Promise<QuotationRevision>;

  /* ------------------------------------------------------ orders & invoices */
  listOrders(filter: { companyId?: string; briefId?: string }): Promise<OrderRecord[]>;
  getOrder(id: string): Promise<OrderRecord | null>;
  createOrder(input: NewOrderInput): Promise<OrderRecord>;
  updateOrderMilestones(input: { id: string; actorId: string; status?: OrderStatus; productionStage?: string; sampleStatus?: string; inspectionStatus?: string; shipmentStatus?: string; carrier?: string; trackingNumber?: string; estimatedDelivery?: string }): Promise<OrderRecord>;
  listInvoices(filter: { companyId?: string; briefId?: string; orderId?: string }): Promise<Invoice[]>;
  getInvoice(id: string): Promise<Invoice | null>;
  createInvoice(input: NewInvoiceInput): Promise<Invoice>;
  markInvoicePaid(input: { invoiceId: string; actorId: string; amount: number; method: string; reference: string; note?: string; ipHash?: string }): Promise<{ invoice: Invoice; payment: Payment }>;
  listPayments(invoiceId: string): Promise<Payment[]>;

  /* ---------------------------------------------------------- DPP module */
  listDppParties(): Promise<DppParty[]>;
  createDppParty(input: NewDppPartyInput): Promise<DppParty>;
  listDppFacilities(partyId?: string): Promise<DppFacility[]>;
  createDppFacility(input: NewDppFacilityInput): Promise<DppFacility>;
  listDppProducts(): Promise<DppProduct[]>;
  createDppProduct(input: NewDppProductInput): Promise<DppProduct>;
  listDppPassports(limit?: number): Promise<DppPassportSummary[]>;
  getDppPassport(id: string): Promise<DppPassportDetail | null>;
  getPublishedDppPassport(gtin: string, batchLot: string): Promise<DppPassportDetail | null>;
  createDppPassport(input: NewDppPassportInput): Promise<DppPassport>;
  updateDppPassportDraft(input: UpdateDppPassportDraftInput): Promise<DppPassport>;
  addDppMaterial(input: NewDppMaterialInput): Promise<DppMaterial>;
  addDppTraceability(input: NewDppTraceabilityInput): Promise<DppTraceability>;
  upsertDppUseGuidance(input: UpsertDppUseGuidanceInput): Promise<DppUseGuidance>;
  addDppCertificate(input: NewDppCertificateInput): Promise<DppCertificate>;
  appendDppLifecycleEvent(input: NewDppLifecycleEventInput): Promise<DppLifecycleEvent>;
  setDppPassportSectionStatus(input: {
    id: string;
    actorId: string;
    section: DppPassportSection;
    status: DppVerificationStatus;
  }): Promise<DppPassport>;
  publishDppPassport(input: { id: string; actorId: string }): Promise<DppPassport>;
  revokeDppPassport(input: { id: string; actorId: string }): Promise<DppPassport>;

  /* --------------------------------------------------------------- documents */
  listDocuments(filter: { companyId?: string; briefId?: string; orderId?: string; invoiceId?: string; customerVisible?: boolean }): Promise<DocumentRecord[]>;
  getDocument(id: string): Promise<DocumentRecord | null>;
  createDocument(input: NewDocumentInput): Promise<DocumentRecord>;

  /* ------------------------------------------------------- idempotency/audit */
  getIdempotency(scope: string, key: string): Promise<IdempotencyRecord | null>;
  putIdempotency(input: IdempotencyRecord): Promise<void>;
  audit(input: { actorType: ActorType; actorId?: string; action: string; entityType: string; entityId?: string; before?: unknown; after?: unknown; requestId?: string; ipHash?: string }): Promise<void>;
  listAuditLogs(limit?: number): Promise<AuditLogEntry[]>;
  getAnalyticsSummary(): Promise<AnalyticsSummary>;
}

export type { Brief, BriefFilter };
