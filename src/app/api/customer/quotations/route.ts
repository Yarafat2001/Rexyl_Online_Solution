import { customerApiContext } from "@/lib/customer-api";
import { customerQuotationDtos } from "@/lib/customer-data";
import { fail, ok } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const quotations = await customerQuotationDtos(context.repo, context.auth);
  return ok({ quotations });
}
