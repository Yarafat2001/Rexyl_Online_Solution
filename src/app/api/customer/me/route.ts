import { customerProfileView } from "@/domain/customer";
import { customerApiContext } from "@/lib/customer-api";
import { fail, ok } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  return ok({
    profile: customerProfileView(context.auth.customer, context.auth.memberships),
    memberships: context.auth.memberships.map((membership) => ({
      companyId: membership.companyId,
      companyName: membership.companyName ?? null,
      role: membership.role,
    })),
  });
}
