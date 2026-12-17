import { customerOrderView } from "@/domain/customer";
import { auditCustomerAccess, customerApiContext } from "@/lib/customer-api";
import { getCustomerOrder, listCustomerBriefs } from "@/lib/customer-data";
import { fail, ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const { id } = await params;
  const order = await getCustomerOrder(context.repo, context.auth, id);
  if (!order) return fail(request, 404, "NOT_FOUND", "Order not found.");

  const briefs = await listCustomerBriefs(context.repo, context.auth);
  const reference = order.briefId ? briefs.find((brief) => brief.id === order.briefId)?.reference ?? null : null;
  await auditCustomerAccess(context, {
    entityType: "ORDER",
    entityId: order.id,
    companyId: order.companyId,
    action: "customer.order_accessed",
  });
  return ok({ order: customerOrderView(order, reference) });
}
