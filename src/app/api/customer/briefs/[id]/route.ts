import { customerBriefView, customerMessageView, customerQuotationView } from "@/domain/customer";
import { auditCustomerAccess, customerApiContext } from "@/lib/customer-api";
import { getCustomerBrief } from "@/lib/customer-data";
import { fail, ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const { id } = await params;
  const brief = await getCustomerBrief(context.repo, context.auth, id);
  if (!brief) return fail(request, 404, "NOT_FOUND", "Brief not found.");

  const [allQuotations, messages] = await Promise.all([
    context.repo.listQuotations({ briefId: brief.id }),
    context.repo.listMessages(brief.id),
  ]);
  const quotations = allQuotations.filter((quotation) => quotation.status !== "DRAFT");
  const quotationDtos = await Promise.all(
    quotations.map(async (quotation) =>
      customerQuotationView(quotation, await context.repo.listQuotationRevisions(quotation.id), brief.reference),
    ),
  );
  const messageDtos = messages
    .map((message) => customerMessageView(message, brief.reference, brief.id))
    .filter((message): message is NonNullable<typeof message> => message !== null);

  await auditCustomerAccess(context, {
    entityType: "BRIEF",
    entityId: brief.id,
    companyId: brief.companyId!,
    action: "customer.brief_accessed",
  });

  return ok({
    brief: customerBriefView(brief),
    quotations: quotationDtos,
    messages: messageDtos,
  });
}
