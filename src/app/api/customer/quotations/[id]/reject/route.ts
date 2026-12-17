import { customerQuotationView } from "@/domain/customer";
import { customerApiContext, companyIds } from "@/lib/customer-api";
import { fail, ok, readJson, sameOrigin } from "@/lib/http";

type Body = { revision?: unknown; reason?: unknown };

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
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim() : "";

  const quotation = await context.repo.getQuotation(id);
  if (!quotation || !companyIds(context.auth).includes(quotation.companyId)) {
    return fail(request, 404, "NOT_FOUND", "Quotation not found.");
  }
  if (!Number.isInteger(revision) || revision < 1) {
    return fail(request, 422, "VALIDATION_FAILED", "Choose a quotation revision to reject.");
  }
  if (reason.length < 3) {
    return fail(request, 422, "VALIDATION_FAILED", "Add a short reason for the rejection.");
  }
  try {
    await context.repo.rejectQuotation({
      quotationId: quotation.id,
      revision,
      customerUserId: context.auth.customer.id,
      reason: reason.slice(0, 1000),
    });
    const revisions = await context.repo.listQuotationRevisions(quotation.id);
    const refreshed = (await context.repo.getQuotation(quotation.id)) ?? quotation;
    return ok({ quotation: customerQuotationView(refreshed, revisions) });
  } catch (error) {
    return fail(
      request,
      409,
      "QUOTATION_NOT_REJECTABLE",
      error instanceof Error ? error.message : "The quotation could not be rejected.",
    );
  }
}
