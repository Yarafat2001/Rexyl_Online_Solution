import { customerQuotationView } from "@/domain/customer";
import { customerApiContext, companyIds } from "@/lib/customer-api";
import { fail, ok, readJson, sameOrigin } from "@/lib/http";

type Body = { revision?: unknown; termsRef?: unknown };

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const { id } = await params;
  const parsed = await readJson<Body>(request);
  if (!parsed.ok) return parsed.response;
  const revision = typeof parsed.value.revision === "number" ? parsed.value.revision : Number(parsed.value.revision);

  const quotation = await context.repo.getQuotation(id);
  if (!quotation || !companyIds(context.auth).includes(quotation.companyId)) {
    return fail(request, 404, "NOT_FOUND", "Quotation not found.");
  }
  if (!Number.isInteger(revision) || revision < 1) {
    return fail(request, 422, "VALIDATION_FAILED", "Choose a quotation revision to approve.");
  }
  const termsRef =
    typeof parsed.value.termsRef === "string" && parsed.value.termsRef.trim()
      ? parsed.value.termsRef.trim().slice(0, 200)
      : `customer-portal:${quotation.quotationNumber}:r${revision}`;
  try {
    const updated = await context.repo.approveQuotation({
      quotationId: quotation.id,
      revision,
      customerUserId: context.auth.customer.id,
      termsRef,
    });
    const existing = (await context.repo.listOrders({ companyId: quotation.companyId })).find(
      (order) => order.quotationId === quotation.id,
    );
    if (!existing) {
      const order = await context.repo.createOrder({
        orderNumber: `ORD-${quotation.quotationNumber}`,
        companyId: quotation.companyId,
        briefId: quotation.briefId,
        quotationId: quotation.id,
        quotationRevisionId: updated.id,
        status: "CONFIRMED",
      });
      await context.repo.audit({
        actorType: "buyer",
        actorId: context.auth.customer.id,
        action: "order.created_from_quotation",
        entityType: "ORDER",
        entityId: order.id,
        after: { orderNumber: order.orderNumber, quotationId: quotation.id, revision },
      });
    }
    const revisions = await context.repo.listQuotationRevisions(quotation.id);
    const refreshed = (await context.repo.getQuotation(quotation.id)) ?? quotation;
    return ok({ quotation: customerQuotationView(refreshed, revisions) });
  } catch (error) {
    return fail(
      request,
      409,
      "QUOTATION_NOT_APPROVABLE",
      error instanceof Error ? error.message : "The quotation could not be approved.",
    );
  }
}
