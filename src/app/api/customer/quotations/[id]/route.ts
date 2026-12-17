import { customerQuotationView } from "@/domain/customer";
import { auditCustomerAccess, customerApiContext } from "@/lib/customer-api";
import { customerQuotationWithRevisions } from "@/lib/customer-data";
import { fail, ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const { id } = await params;
  const found = await customerQuotationWithRevisions(context.repo, context.auth, id);
  if (!found) return fail(request, 404, "NOT_FOUND", "Quotation not found.");

  await auditCustomerAccess(context, {
    entityType: "QUOTATION",
    entityId: found.quotation.id,
    companyId: found.quotation.companyId,
    action: "customer.quotation_accessed",
  });

  return ok({
    quotation: customerQuotationView(found.quotation, found.revisions, found.brief?.reference ?? null),
  });
}
