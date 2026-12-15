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
