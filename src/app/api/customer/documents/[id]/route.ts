import { customerDocumentView } from "@/domain/customer";
import { auditCustomerAccess, customerApiContext } from "@/lib/customer-api";
import { getCustomerDocument } from "@/lib/customer-data";
import { fail, ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const { id } = await params;
  const document = await getCustomerDocument(context.repo, context.auth, id);
  if (!document) return fail(request, 404, "NOT_FOUND", "Document not found.");

  await auditCustomerAccess(context, {
    entityType: "DOCUMENT",
    entityId: document.id,
    companyId: document.companyId,
    action: "customer.document_accessed",
  });
  return ok({ document: customerDocumentView(document) });
}
