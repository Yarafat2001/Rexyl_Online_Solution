import { customerInvoiceView } from "@/domain/customer";
import { auditCustomerAccess, customerApiContext } from "@/lib/customer-api";
import { getCustomerInvoice } from "@/lib/customer-data";
import { fail, ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const { id } = await params;
  const invoice = await getCustomerInvoice(context.repo, context.auth, id);
  if (!invoice) return fail(request, 404, "NOT_FOUND", "Invoice not found.");

  const [payments, order] = await Promise.all([
    context.repo.listPayments(invoice.id),
    invoice.orderId ? context.repo.getOrder(invoice.orderId) : Promise.resolve(null),
  ]);
  await auditCustomerAccess(context, {
    entityType: "INVOICE",
    entityId: invoice.id,
    companyId: invoice.companyId,
    action: "customer.invoice_accessed",
  });
  return ok({ invoice: customerInvoiceView(invoice, payments, order?.orderNumber ?? null) });
}
