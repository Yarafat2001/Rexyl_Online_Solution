import { login, setSessionCookie } from "@/lib/auth";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin requests are not allowed.");
  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`login:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many attempts. Please wait fifteen minutes and try again.");
  }

  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) {
    return fail(request, 422, "VALIDATION_FAILED", "Enter your email address and password.");
  }

  const result = await login(email, password);
  if (!result) {
    // Deliberately identical for unknown users and wrong passwords.
    return fail(request, 401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }

  await setSessionCookie(result.token);
  return ok({ staff: result.staff });
}
