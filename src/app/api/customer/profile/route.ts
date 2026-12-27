import { z } from "zod";
import { customerApiContext } from "@/lib/customer-api";
import { invalidateCustomerSessionCache } from "@/lib/customer-auth";
import { fail, ok, sameOrigin } from "@/lib/http";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(200),
  phone: z.string().trim().max(40).nullable().optional(),
});

export async function PATCH(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") {
    return fail(request, 404, "NOT_FOUND", "This feature is not enabled.");
  }

  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  if (context.auth.customer.status !== "APPROVED") {
    return fail(request, 403, "ACCOUNT_PENDING", "Portal access is available after Rexyl desk approval.");
  }

  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Review the name and phone fields.");
  }

  const customer = await context.repo.updateCustomerProfile({
    customerUserId: context.auth.customer.id,
    fullName: parsed.data.name,
    phone: parsed.data.phone ?? null,
  });
  invalidateCustomerSessionCache({ customerUserId: customer.id });
  return ok({
    customer: {
      id: customer.id,
      email: customer.email,
      fullName: customer.fullName,
      phone: customer.phone,
      status: customer.status,
    },
  });
}
