import { clearSessionCookie } from "@/lib/auth";
import { fail, ok, sameOrigin } from "@/lib/http";

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin requests are not allowed.");
  await clearSessionCookie();
  return ok({ signedOut: true });
}
