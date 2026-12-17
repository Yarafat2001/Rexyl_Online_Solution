import { clearCustomerSessionCookie } from "@/lib/customer-auth";
import { fail, ok, sameOrigin } from "@/lib/http";

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  await clearCustomerSessionCookie();
  return ok({ signedOut: true });
}
