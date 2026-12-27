import type { Stage } from "@/domain/stages";
import type { CommercialStage } from "@/domain/commercial";
import type { StaffRole } from "@/domain/permissions";
import type { Requirements } from "@/domain/brief";

export type UUID = string;

export type StaffUser = {
  id: UUID;
  email: string;
  fullName: string;
  role: StaffRole;
  isActive: boolean;
  mfaEnabled: boolean;
};

export type Company = {
  id: UUID;
  name: string;
  legalName: string | null;
  countryCode: string;
  website: string | null;
  domain: string | null;
  industry: string | null;
  sizeBand: string | null;
  source: string | null;
  ownerId: UUID | null;
  ownerName?: string | null;
  createdAt: string;
};

export type CompanySummary = Company & {
  contactCount: number;
  briefCount: number;
  qualifiedCount: number;
  openPipelineValue: number;
  lastActivityAt: string | null;
};

export type Contact = {
  id: UUID;
  companyId: UUID | null;
  companyName?: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  roleTitle: string | null;
  isPrimary: boolean;
  ownerId: UUID | null;
  createdAt: string;
};

export type Priority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type Brief = {
  id: UUID;
  reference: string;
  stage: Stage;
  commercialStage: CommercialStage;
  companyId: UUID | null;
  contactId: UUID | null;
  ownerId: UUID | null;
  campaignId: UUID | null;
  companyName: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone?: string | null;
  contactRole?: string | null;
  countryCode: string | null;
  ownerName: string | null;
  completenessScore: number;
  requirements: Requirements;
  version: number;
  source: string | null;
  priority: Priority;
  estimatedValue: number | null;
  currency: string;
  declineReason: string | null;
  lostNote: string | null;
  firstResponseAt: string | null;
  lastContactedAt: string | null;
  nextActionAt: string | null;
  submittedAt: string | null;
  slaDueAt: string | null;
  closedAt: string | null;
  stageEnteredAt: string;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
};

export type SlaState = "NONE" | "ON_TRACK" | "AT_RISK" | "BREACHED";

export type DeskQueueRow = Brief & {
  slaState: SlaState;
  hoursRemaining: number | null;
};

export type BriefEvent = {
  id: UUID;
  briefId?: UUID;
  fromStage: Stage | null;
  toStage: Stage;
  actorType: "BUYER" | "STAFF" | "SYSTEM";
  actorId: UUID | null;
  actorName: string | null;
  reason: string | null;
  createdAt: string;
};

export type BriefVersion = {
  briefId: UUID;
  version: number;
  payload: Requirements;
  completeness: number;
  createdByType: string;
  changeReason: string | null;
  createdAt: string;
};

export type AnalyticsEventName =
  | "page_view"
  | "product_category_view"
  | "inquiry_form_start"
  | "inquiry_form_submit"
  | "ai_assistant_open";

export type AnalyticsSummary = {
  pageViews: number;
  categoryViews: number;
  formStarts: number;
  formSubmits: number;
  assistantOpens: number;
  assistantSessions: number;
  assistantQuestions: number;
  assistantFallbackRate: number;
};

export type BriefMessage = {
  id: UUID;
  briefId?: UUID;
  direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
  channel: "EMAIL" | "PORTAL" | "PHONE" | "WHATSAPP";
  authorType: "BUYER" | "STAFF" | "SYSTEM";
  authorId: UUID | null;
  subject: string | null;
  bodyText: string;
  deliveryStatus: string;
  sentAt: string | null;
  createdAt: string;
};

export type ActivityType =
  | "CALL"
  | "EMAIL"
  | "MEETING"
  | "NOTE"
  | "WHATSAPP"
  | "LINKEDIN"
  | "SAMPLE"
  | "SYSTEM";

export type Activity = {
  id: UUID;
  type: ActivityType;
  direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
  visibility: "TEAM" | "PRIVATE";
  subject: string | null;
  body: string | null;
  briefId: UUID | null;
  companyId: UUID | null;
  contactId: UUID | null;
  occurredAt: string;
  durationMinutes: number | null;
  ownerId: UUID | null;
  ownerName?: string | null;
  createdAt: string;
};

export type TaskStatus = "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export type Task = {
  id: UUID;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  briefId: UUID | null;
  companyId: UUID | null;
  contactId: UUID | null;
  assigneeId: UUID | null;
  assigneeName?: string | null;
  briefReference?: string | null;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type PipelineRow = {
  code: CommercialStage;
  label: string;
  sortOrder: number;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  isPipelineActive: boolean;
  briefCount: number;
  totalValue: number;
  weightedValue: number;
};

export type KbSource = {
  id: UUID;
  slug: string;
  title: string;
  category: string;
  body: string;
  version: number;
  status: "DRAFT" | "APPROVED" | "RETIRED";
  approvedOn: string | null;
  locale: string;
};

export type AssistantMessage = {
  id: UUID;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  content: string;
  citations: Array<{ sourceId: UUID; title: string; approvedOn: string | null }>;
  fallback: boolean;
  fallbackReason: string | null;
  createdAt: string;
};

export type DashboardStats = {
  openBriefs: number;
  newThisWeek: number;
  slaAtRisk: number;
  slaBreached: number;
  qualifiedThisMonth: number;
  wonThisMonth: number;
  openPipelineValue: number;
  weightedPipelineValue: number;
  unassigned: number;
  openTasks: number;
  overdueTasks: number;
};

export type Notification = {
  id: UUID;
  type: string;
  title: string;
  body: string | null;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
};

export type BriefFilter = {
  stage?: Stage;
  commercialStage?: CommercialStage;
  ownerId?: string;
  companyId?: string;
  unassigned?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
};

export type Paginated<T> = { items: T[]; total: number; offset?: number; limit?: number };

export const KB_CATEGORIES = [
  "company",
  "categories",
  "materials",
  "markets",
  "process",
  "contact",
  "faq",
] as const;

export type AuditLogEntry = {
  id: string;
  actorType: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
};

/* ------------------------------------------------- customer identity & portal */

export type CustomerRole = "COMPANY_ADMIN" | "MEMBER";
export type CustomerStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED";

export type CustomerUser = {
  id: UUID;
  email: string;
  fullName: string;
  phone: string | null;
  status: CustomerStatus;
  hasPassword?: boolean;
  isActive: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
};

export type CustomerMembership = {
  id: UUID;
  customerUserId: UUID;
  companyId: UUID;
  companyName?: string | null;
  role: CustomerRole;
  isActive: boolean;
  createdAt: string;
};

export type StaffInvitation = {
  id: UUID;
  email: string;
  fullName: string;
  role: StaffRole;
  invitedBy: UUID | null;
  invitedByName?: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  acceptedBy: UUID | null;
  revokedAt: string | null;
  createdAt: string;
};

export type BootstrapState = {
  completedAt: string | null;
  completedByEmail: string | null;
  superAdminId: UUID | null;
  hasActiveSuperAdmin: boolean;
  enabled: boolean;
};

/* ---------------------------------------- quotations, orders, invoices, docs */

export type QuotationStatus = "DRAFT" | "ISSUED" | "APPROVED" | "REJECTED" | "SUPERSEDED";

export type QuotationLineItem = {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  total: number;
};

export type QuotationContent = {
  lineItems: QuotationLineItem[];
  subtotal: number;
  total: number;
  leadTime: string;
  paymentTerms: string;
  validityDate: string;
  incoterms?: string;
  notes?: string;
};

export type Quotation = {
  id: UUID;
  quotationNumber: string;
  briefId: UUID;
  companyId: UUID;
  currency: string;
  currentRevision: number;
  status: QuotationStatus;
  createdBy: UUID | null;
  createdAt: string;
  updatedAt: string;
};

export type QuotationRevision = {
  id: UUID;
  quotationId: UUID;
  revision: number;
  status: QuotationStatus;
  currency: string;
  content: QuotationContent;
  createdBy: UUID | null;
  createdAt: string;
  approvedByCustomerUserId: UUID | null;
  approvedAt: string | null;
  approvalTermsRef: string | null;
  rejectionReason: string | null;
};

export type OrderStatus = "CONFIRMED" | "IN_PRODUCTION" | "INSPECTION" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export type OrderRecord = {
  id: UUID;
  orderNumber: string;
  companyId: UUID;
  briefId: UUID | null;
  quotationId: UUID | null;
  quotationRevisionId: UUID | null;
  status: OrderStatus;
  productionStage: string;
  sampleStatus: string;
  inspectionStatus: string;
  shipmentStatus: string;
  carrier: string | null;
  trackingNumber: string | null;
  estimatedDelivery: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InvoiceStatus = "ISSUED" | "PAID" | "VOID";

export type Invoice = {
  id: UUID;
  invoiceNumber: string;
  companyId: UUID;
  orderId: UUID | null;
  briefId: UUID | null;
  currency: string;
  amount: number;
  status: InvoiceStatus;
  dueDate: string | null;
  issuedAt: string;
  paidAt: string | null;
  paymentReference: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Payment = {
  id: UUID;
  invoiceId: UUID;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  recordedByStaffId: UUID | null;
  recordedAt: string;
  note: string | null;
};

export type DocumentRecord = {
  id: UUID;
  companyId: UUID;
  briefId: UUID | null;
  orderId: UUID | null;
  quotationRevisionId: UUID | null;
  invoiceId: UUID | null;
  title: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  storageKey: string;
  contentText: string | null;
  customerVisible: boolean;
  uploadedByType: "STAFF" | "CUSTOMER" | "SYSTEM";
  uploadedById: UUID | null;
  createdAt: string;
};

export type DppVerificationStatus =
  | "unknown"
  | "pending_verification"
  | "verified"
  | "expired"
  | "revoked";

export type DppPartyKind = "BRAND" | "SUPPLIER" | "MANUFACTURER" | "OTHER";
export type DppPublicationStatus = "DRAFT" | "PUBLISHED" | "REVOKED";
export type DppPassportSection =
  | "identity"
  | "materials"
  | "traceability"
  | "sustainability"
  | "use_circularity";
export type DppTraceabilityStage = "MATERIAL_ORIGIN" | "MANUFACTURING" | "ASSEMBLY" | "OTHER";
export type DppLifecycleEventType =
  | "CREATED"
  | "DYED"
  | "SEWN"
  | "QC_PASSED"
  | "SHIPPED"
  | "REPAIRED"
  | "RECYCLED";

export type DppParty = {
  id: UUID;
  companyId: UUID | null;
  partyKind: DppPartyKind;
  name: string;
  externalReference: string | null;
  countryCode: string | null;
  verificationStatus: DppVerificationStatus;
  createdBy: UUID | null;
  createdAt: string;
  updatedAt: string;
};

export type DppFacility = {
  id: UUID;
  partyId: UUID;
  facilityCode: string | null;
  name: string;
  countryCode: string | null;
  externalReference: string | null;
  verificationStatus: DppVerificationStatus;
  createdBy: UUID | null;
  createdAt: string;
  updatedAt: string;
};

export type DppProduct = {
  id: UUID;
  gtin: string;
  sku: string | null;
  styleCode: string | null;
  productName: string | null;
  responsiblePartyId: UUID;
  createdBy: UUID | null;
  createdAt: string;
  updatedAt: string;
};

export type DppPassport = {
  id: UUID;
  productId: UUID;
  batchLot: string;
  orderId: UUID | null;
  briefId: UUID | null;
  productionDate: string | null;
  fabricWeightGsm: number | null;
  schemaVersion: string;
  publicationStatus: DppPublicationStatus;
  verificationStatus: DppVerificationStatus;
  identityStatus: DppVerificationStatus;
  materialsStatus: DppVerificationStatus;
  traceabilityStatus: DppVerificationStatus;
  sustainabilityStatus: DppVerificationStatus;
  useCircularityStatus: DppVerificationStatus;
  publishedAt: string | null;
  createdBy: UUID | null;
  updatedBy: UUID | null;
  createdAt: string;
  updatedAt: string;
};

export type DppPassportSummary = DppPassport & {
  product: DppProduct;
};

export type DppMaterial = {
  id: UUID;
  passportId: UUID;
  materialName: string;
  fibreName: string;
  percentage: number;
  verificationStatus: DppVerificationStatus;
  sourceReference: string | null;
  createdBy: UUID | null;
  createdAt: string;
};

export type DppTraceability = {
  id: UUID;
  passportId: UUID;
  tier: 1 | 2 | 3;
  stage: DppTraceabilityStage;
  partyId: UUID | null;
  facilityId: UUID | null;
  countryCode: string | null;
  publicVisible: boolean;
  verificationStatus: DppVerificationStatus;
  sourceReference: string | null;
  createdBy: UUID | null;
  createdAt: string;
};

export type DppUseGuidance = {
  id: UUID;
  passportId: UUID;
  careInstructions: string | null;
  repairabilityGuidance: string | null;
  endOfLifeInstructions: string | null;
  verificationStatus: DppVerificationStatus;
  sourceReference: string | null;
  createdBy: UUID | null;
  updatedBy: UUID | null;
  createdAt: string;
  updatedAt: string;
};

export type DppCertificate = {
  id: UUID;
  passportId: UUID;
  partyId: UUID | null;
  certificateType: string;
  issuer: string | null;
  reference: string | null;
  scope: string | null;
  validFrom: string | null;
  validUntil: string | null;
  verificationStatus: DppVerificationStatus;
  evidenceUrl: string | null;
  documentId: UUID | null;
  sha256Hash: string | null;
  publicVisible: boolean;
  createdBy: UUID | null;
  createdAt: string;
};

export type DppLifecycleEvent = {
  id: UUID;
  passportId: UUID;
  eventType: DppLifecycleEventType;
  occurredAt: string;
  actorId: UUID | null;
  partyId: UUID | null;
  facilityId: UUID | null;
  details: Record<string, unknown>;
  sourceReference: string | null;
  createdAt: string;
};

export type DppPassportDetail = DppPassport & {
  product: DppProduct;
  responsibleParty: DppParty;
  materials: DppMaterial[];
  traceability: DppTraceability[];
  useGuidance: DppUseGuidance | null;
  certificates: DppCertificate[];
  lifecycleEvents: DppLifecycleEvent[];
};
