import type { Repository, CustomerSessionAuth } from "@/lib/repo";
import type {
  Brief,
  BriefMessage,
  CustomerMembership,
  DocumentRecord,
  Invoice,
  OrderRecord,
  Quotation,
  QuotationRevision,
} from "@/lib/types";
import {
  customerBriefView,
  customerDocumentView,
  customerInvoiceView,
  customerMessageView,
  customerOrderView,
  customerQuotationView,
  type CustomerBriefDto,
  type CustomerDocumentDto,
  type CustomerInvoiceDto,
  type CustomerMessageDto,
  type CustomerOrderDto,
  type CustomerQuotationDto,
} from "@/domain/customer";

export function companyIds(auth: CustomerSessionAuth): string[] {
  return auth.memberships.filter((membership) => membership.isActive).map((membership) => membership.companyId);
}

export function canAccessCompany(auth: CustomerSessionAuth, companyId: string | null | undefined): boolean {
  if (!companyId) return false;
  return auth.memberships.some((membership) => membership.isActive && membership.companyId === companyId);
}

export function primaryMembership(auth: CustomerSessionAuth): CustomerMembership | null {
  return auth.memberships.find((membership) => membership.isActive) ?? null;
}

export async function listCustomerBriefs(repo: Repository, auth: CustomerSessionAuth): Promise<Brief[]> {
  const ids = companyIds(auth);
  const pages = await Promise.all(
    ids.map((companyId) => repo.listBriefs({ companyId, limit: 100 })),
  );
  const byId = new Map<string, Brief>();
  for (const page of pages) for (const brief of page.items) byId.set(brief.id, brief);
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCustomerBrief(repo: Repository, auth: CustomerSessionAuth, id: string): Promise<Brief | null> {
  const brief = await repo.getBrief(id);
  if (!brief || !canAccessCompany(auth, brief.companyId)) return null;
  return brief;
}

export async function listCustomerQuotations(repo: Repository, auth: CustomerSessionAuth): Promise<Quotation[]> {
  const ids = companyIds(auth);
  const lists = await Promise.all(ids.map((companyId) => repo.listQuotations({ companyId })));
  const byId = new Map<string, Quotation>();
  for (const list of lists) for (const quotation of list) byId.set(quotation.id, quotation);
  return [...byId.values()]
    .filter((quotation) => quotation.status !== "DRAFT")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCustomerQuotation(repo: Repository, auth: CustomerSessionAuth, id: string): Promise<Quotation | null> {
  const quotation = await repo.getQuotation(id);
  if (!quotation || quotation.status === "DRAFT" || !canAccessCompany(auth, quotation.companyId)) return null;
  return quotation;
}

export async function listCustomerOrders(repo: Repository, auth: CustomerSessionAuth): Promise<OrderRecord[]> {
  const ids = companyIds(auth);
  const lists = await Promise.all(ids.map((companyId) => repo.listOrders({ companyId })));
  const byId = new Map<string, OrderRecord>();
  for (const list of lists) for (const order of list) byId.set(order.id, order);
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getCustomerOrder(repo: Repository, auth: CustomerSessionAuth, id: string): Promise<OrderRecord | null> {
  const order = await repo.getOrder(id);
  if (!order || !canAccessCompany(auth, order.companyId)) return null;
  return order;
}

export async function listCustomerInvoices(repo: Repository, auth: CustomerSessionAuth): Promise<Invoice[]> {
  const ids = companyIds(auth);
  const lists = await Promise.all(ids.map((companyId) => repo.listInvoices({ companyId })));
  const byId = new Map<string, Invoice>();
  for (const list of lists) for (const invoice of list) byId.set(invoice.id, invoice);
  return [...byId.values()].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

export async function getCustomerInvoice(repo: Repository, auth: CustomerSessionAuth, id: string): Promise<Invoice | null> {
  const invoice = await repo.getInvoice(id);
  if (!invoice || !canAccessCompany(auth, invoice.companyId)) return null;
  return invoice;
}

export async function listCustomerDocuments(
  repo: Repository,
  auth: CustomerSessionAuth,
  filter: { briefId?: string; orderId?: string; invoiceId?: string } = {},
): Promise<DocumentRecord[]> {
  const ids = companyIds(auth);
  const lists = await Promise.all(
    ids.map((companyId) => repo.listDocuments({ companyId, customerVisible: true, ...filter })),
  );
  const byId = new Map<string, DocumentRecord>();
  for (const list of lists) for (const document of list) byId.set(document.id, document);
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getCustomerDocument(repo: Repository, auth: CustomerSessionAuth, id: string): Promise<DocumentRecord | null> {
  const document = await repo.getDocument(id);
  if (!document || !document.customerVisible || !canAccessCompany(auth, document.companyId)) return null;
  // A document is only visible through its related business record; the
  // company check is necessary but not sufficient.
  if (document.briefId) {
    const brief = await repo.getBrief(document.briefId);
    if (!brief || !canAccessCompany(auth, brief.companyId)) return null;
  }
  if (document.orderId) {
    const order = await repo.getOrder(document.orderId);
    if (!order || !canAccessCompany(auth, order.companyId)) return null;
  }
  if (document.invoiceId) {
    const invoice = await repo.getInvoice(document.invoiceId);
    if (!invoice || !canAccessCompany(auth, invoice.companyId)) return null;
  }
  return document;
}

export async function listCustomerMessages(
  repo: Repository,
  auth: CustomerSessionAuth,
): Promise<Array<{ brief: Brief; message: BriefMessage }>> {
  const briefs = await listCustomerBriefs(repo, auth);
  const rows: Array<{ brief: Brief; message: BriefMessage }> = [];
  for (const brief of briefs) {
    const messages = await repo.listMessages(brief.id);
    for (const message of messages) rows.push({ brief, message });
  }
  return rows.sort((a, b) => b.message.createdAt.localeCompare(a.message.createdAt));
}

export async function customerBriefDtos(repo: Repository, auth: CustomerSessionAuth): Promise<CustomerBriefDto[]> {
  return (await listCustomerBriefs(repo, auth)).map(customerBriefView);
}

export async function customerQuotationDtos(repo: Repository, auth: CustomerSessionAuth): Promise<CustomerQuotationDto[]> {
  const quotations = await listCustomerQuotations(repo, auth);
  const briefs = await listCustomerBriefs(repo, auth);
  const references = new Map(briefs.map((brief) => [brief.id, brief.reference]));
  return Promise.all(
    quotations.map(async (quotation) => {
      const revisions = await repo.listQuotationRevisions(quotation.id);
      return customerQuotationView(quotation, revisions, references.get(quotation.briefId) ?? null);
    }),
  );
}

export async function customerOrderDtos(repo: Repository, auth: CustomerSessionAuth): Promise<CustomerOrderDto[]> {
  const orders = await listCustomerOrders(repo, auth);
  const briefs = await listCustomerBriefs(repo, auth);
  const references = new Map(briefs.map((brief) => [brief.id, brief.reference]));
  return orders.map((order) => customerOrderView(order, order.briefId ? references.get(order.briefId) ?? null : null));
}

export async function customerInvoiceDtos(repo: Repository, auth: CustomerSessionAuth): Promise<CustomerInvoiceDto[]> {
  const invoices = await listCustomerInvoices(repo, auth);
  return Promise.all(
    invoices.map(async (invoice) => {
      const payments = await repo.listPayments(invoice.id);
      const order = invoice.orderId ? await repo.getOrder(invoice.orderId) : null;
      return customerInvoiceView(invoice, payments, order?.orderNumber ?? null);
    }),
  );
}

export async function customerDocumentDtos(
  repo: Repository,
  auth: CustomerSessionAuth,
  filter: { briefId?: string; orderId?: string; invoiceId?: string } = {},
): Promise<CustomerDocumentDto[]> {
  return (await listCustomerDocuments(repo, auth, filter)).map(customerDocumentView);
}

export async function customerMessageDtos(repo: Repository, auth: CustomerSessionAuth): Promise<CustomerMessageDto[]> {
  const rows = await listCustomerMessages(repo, auth);
  return rows
    .map(({ brief, message }) => customerMessageView(message, brief.reference, brief.id))
    .filter((message): message is CustomerMessageDto => message !== null);
}

export type CustomerQuotationWithRevisions = {
  quotation: Quotation;
  revisions: QuotationRevision[];
  brief: Brief | null;
};

export async function customerQuotationWithRevisions(
  repo: Repository,
  auth: CustomerSessionAuth,
  id: string,
): Promise<CustomerQuotationWithRevisions | null> {
  const quotation = await getCustomerQuotation(repo, auth, id);
  if (!quotation) return null;
  const [revisions, brief] = await Promise.all([
    repo.listQuotationRevisions(quotation.id),
    repo.getBrief(quotation.briefId),
  ]);
  return { quotation, revisions, brief: brief && canAccessCompany(auth, brief.companyId) ? brief : null };
}
