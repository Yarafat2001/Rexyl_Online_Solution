/**
 * Customer-facing data boundary.
 *
 * Every projection in this file is an explicit allow-list. Internal records
 * (brief row, activity, tasks, staff workload, supplier data, internal cost or
 * margin) are never spread into a customer response. Add fields here only when
 * they are intentionally customer-visible and approved by the business.
 */

import {
  BUYER_TYPE_LABELS,
  CATEGORY_LABELS,
  FABRIC_LABELS,
  QUANTITY_LABELS,
  TIMELINE_LABELS,
  type Requirements,
} from "@/domain/brief";
import type { Stage } from "@/domain/stages";
import type {
  Brief,
  BriefMessage,
  CustomerMembership,
  CustomerUser,
  DocumentRecord,
  Invoice,
  OrderRecord,
  Payment,
  Quotation,
  QuotationContent,
  QuotationRevision,
} from "@/lib/types";

export type CustomerBriefDto = {
  id: string;
  reference: string;
  status: string;
  statusLabel: string;
  category: string | null;
  categoryLabel: string;
  quantityBand: string | null;
  quantityLabel: string;
  destinationCountry: string | null;
  timeline: string | null;
  timelineLabel: string;
  fabricSourcing: string | null;
  fabricLabel: string;
  techPackReady: boolean | null;
  sampleRequired: boolean | null;
  notes: string | null;
  targetPrice: string | null;
  buyerTypeLabel: string;
  coordinatorName: string | null;
  submittedAt: string | null;
  updatedAt: string;
  createdAt: string;
};

export type CustomerQuotationRevisionDto = {
  revision: number;
  status: string;
  currency: string;
  content: QuotationContent;
  createdAt: string;
  approvedAt: string | null;
  approvalTermsRef: string | null;
  rejectionReason: string | null;
};

export type CustomerQuotationDto = {
  id: string;
  quotationNumber: string;
  briefId: string;
  briefReference: string | null;
  currency: string;
  currentRevision: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  revisions: CustomerQuotationRevisionDto[];
};

export type CustomerOrderDto = {
  id: string;
  orderNumber: string;
  status: string;
  productionStage: string;
  sampleStatus: string;
  inspectionStatus: string;
  shipmentStatus: string;
  carrier: string | null;
  trackingNumber: string | null;
  estimatedDelivery: string | null;
  briefReference: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CustomerPaymentDto = {
  amount: number;
  currency: string;
  method: string;
  reference: string;
  recordedAt: string;
};

export type CustomerInvoiceDto = {
  id: string;
  invoiceNumber: string;
  status: string;
  currency: string;
  amount: number;
  dueDate: string | null;
  issuedAt: string;
  paidAt: string | null;
  paymentReference: string | null;
  orderNumber: string | null;
  payments: CustomerPaymentDto[];
};

export type CustomerDocumentDto = {
  id: string;
  title: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  createdAt: string;
  briefId: string | null;
  orderId: string | null;
  invoiceId: string | null;
};

export type CustomerMessageDto = {
  id: string;
  briefId: string;
  briefReference: string | null;
  direction: "INBOUND" | "OUTBOUND";
  channel: string;
  subject: string | null;
  bodyText: string;
  author: string;
  createdAt: string;
  sentAt: string | null;
};

export type CustomerProfileDto = {
  user: {
    id: string;
    email: string;
    fullName: string;
    phone: string | null;
    emailVerifiedAt: string | null;
  };
  memberships: Array<{
    companyId: string;
    companyName: string | null;
    role: string;
  }>;
};

const STAGE_VIEW: Record<Stage, { status: string; label: string }> = {
  DRAFT: { status: "DRAFT", label: "Draft" },
  SUBMITTED: { status: "RECEIVED", label: "Received" },
  TRIAGE: { status: "RECEIVED", label: "Received" },
  NEEDS_INFO: { status: "NEEDS_INFO", label: "Information needed" },
  UNDER_REVIEW: { status: "UNDER_REVIEW", label: "Under review" },
  QUALIFIED: { status: "QUALIFIED", label: "Qualified" },
  SAMPLING: { status: "SAMPLING", label: "Sampling" },
  COSTING: { status: "QUOTATION", label: "Quotation preparation" },
  COMMITTED: { status: "ORDER_CONFIRMED", label: "Order confirmed" },
  IN_PRODUCTION: { status: "IN_PRODUCTION", label: "In production" },
  COMPLETED: { status: "COMPLETED", label: "Completed" },
  DECLINED: { status: "CLOSED", label: "Closed" },
  WITHDRAWN: { status: "WITHDRAWN", label: "Withdrawn" },
  ABANDONED: { status: "CLOSED", label: "Closed" },
  SPAM_REJECTED: { status: "CLOSED", label: "Closed" },
  ARCHIVED: { status: "CLOSED", label: "Closed" },
};

export function customerBriefView(brief: Brief): CustomerBriefDto {
  const req: Requirements = brief.requirements ?? {};
  const stage = STAGE_VIEW[brief.stage];
  return {
    id: brief.id,
    reference: brief.reference,
    status: stage.status,
    statusLabel: stage.label,
    category: req.category ?? null,
    categoryLabel: req.category ? CATEGORY_LABELS[req.category] : "Not specified",
    quantityBand: req.quantityBand ?? null,
    quantityLabel: req.quantityBand ? QUANTITY_LABELS[req.quantityBand] : "Not specified",
    destinationCountry: req.destinationCountry ?? null,
    timeline: req.timeline ?? null,
    timelineLabel: req.timeline ? TIMELINE_LABELS[req.timeline] : "Not specified",
    fabricSourcing: req.fabricSourcing ?? null,
    fabricLabel: req.fabricSourcing ? FABRIC_LABELS[req.fabricSourcing] : "Not specified",
    techPackReady: typeof req.techPackReady === "boolean" ? req.techPackReady : null,
    sampleRequired: typeof req.sampleRequired === "boolean" ? req.sampleRequired : null,
    notes: req.notes ?? null,
    targetPrice: req.targetPrice ?? null,
    buyerTypeLabel: req.buyerType ? BUYER_TYPE_LABELS[req.buyerType] : "Not specified",
    coordinatorName: brief.ownerName ?? null,
    submittedAt: brief.submittedAt,
    updatedAt: brief.updatedAt,
    createdAt: brief.createdAt,
  };
}

export function customerQuotationView(
  quotation: Quotation,
  revisions: QuotationRevision[],
  briefReference: string | null = null,
): CustomerQuotationDto {
  return {
    id: quotation.id,
    quotationNumber: quotation.quotationNumber,
    briefId: quotation.briefId,
    briefReference,
    currency: quotation.currency,
    currentRevision: quotation.currentRevision,
    status: quotation.status,
    createdAt: quotation.createdAt,
    updatedAt: quotation.updatedAt,
    revisions: revisions
      .filter((revision) => revision.quotationId === quotation.id)
      .sort((a, b) => b.revision - a.revision)
      .map((revision) => ({
        revision: revision.revision,
        status: revision.status,
        currency: revision.currency,
        content: {
          lineItems: (revision.content.lineItems ?? []).map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unitPrice: item.unitPrice,
            total: item.total,
          })),
          subtotal: revision.content.subtotal,
          total: revision.content.total,
          leadTime: revision.content.leadTime,
          paymentTerms: revision.content.paymentTerms,
          validityDate: revision.content.validityDate,
          incoterms: revision.content.incoterms,
          notes: revision.content.notes,
        },
        createdAt: revision.createdAt,
        approvedAt: revision.approvedAt,
        approvalTermsRef: revision.approvalTermsRef,
        rejectionReason: revision.rejectionReason,
      })),
  };
}

export function customerOrderView(order: OrderRecord, briefReference: string | null = null): CustomerOrderDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    productionStage: order.productionStage,
    sampleStatus: order.sampleStatus,
    inspectionStatus: order.inspectionStatus,
    shipmentStatus: order.shipmentStatus,
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    estimatedDelivery: order.estimatedDelivery,
    briefReference,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export function customerPaymentView(payment: Payment): CustomerPaymentDto {
  return {
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method,
    reference: payment.reference,
    recordedAt: payment.recordedAt,
  };
}

export function customerInvoiceView(invoice: Invoice, payments: Payment[], orderNumber: string | null = null): CustomerInvoiceDto {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    currency: invoice.currency,
    amount: invoice.amount,
    dueDate: invoice.dueDate,
    issuedAt: invoice.issuedAt,
    paidAt: invoice.paidAt,
    paymentReference: invoice.paymentReference,
    orderNumber,
    payments: payments.map(customerPaymentView),
  };
}

export function customerDocumentView(document: DocumentRecord): CustomerDocumentDto {
  return {
    id: document.id,
    title: document.title,
    filename: document.filename,
    mime: document.mime,
    sizeBytes: document.sizeBytes,
    createdAt: document.createdAt,
    briefId: document.briefId,
    orderId: document.orderId,
    invoiceId: document.invoiceId,
  };
}

export function customerMessageView(
  message: BriefMessage,
  briefReference: string | null = null,
  briefId: string | null = null,
): CustomerMessageDto | null {
  if (message.direction === "INTERNAL" || message.channel === "PHONE") return null;
  return {
    id: message.id,
    briefId: briefId ?? message.briefId ?? "",
    briefReference,
    direction: message.direction,
    channel: message.channel,
    subject: message.subject,
    bodyText: message.bodyText,
    author: message.authorType === "BUYER" ? "You" : "Rexyl team",
    createdAt: message.createdAt,
    sentAt: message.sentAt,
  };
}

export function customerProfileView(customer: CustomerUser, memberships: CustomerMembership[]): CustomerProfileDto {
  return {
    user: {
      id: customer.id,
      email: customer.email,
      fullName: customer.fullName,
      phone: customer.phone,
      emailVerifiedAt: customer.emailVerifiedAt,
    },
    memberships: memberships.map((membership) => ({
      companyId: membership.companyId,
      companyName: membership.companyName ?? null,
      role: membership.role,
    })),
  };
}
