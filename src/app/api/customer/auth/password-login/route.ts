import { z } from "zod";
import {
  CUSTOMER_SESSION_COOKIE,
  customerSessionCookieOptions,
  isHttpsRequest,
  loginCustomerWithPassword,
  safeCustomerNext,
} from "@/lib/customer-auth";
import { sha256 } from "@/lib/crypto";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(200),
  next: z.string().optional(),
});

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  }

  const ip = ipHash(request) ?? "unknown";
  const ipLimit = rateLimit(`customer:pwlogin:ip:${ip}`, 15, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many sign-in attempts. Please wait a few minutes and try again.");
  }

  const parsed = loginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Enter a valid business email and password.");
  }

  const email = parsed.data.email.toLowerCase();
  const emailLimit = rateLimit(`customer:pwlogin:email:${sha256(email)}`, 8, 15 * 60 * 1000);
  if (!emailLimit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many sign-in attempts for this account. Try again shortly.");
  }

  const result = await loginCustomerWithPassword({
    email,
    password: parsed.data.password,
    ipHash: ip,
    userAgent: request.headers.get("user-agent") ?? undefined,
  });

  if (!result.ok) {
    if (result.code === "PENDING_APPROVAL") {
      return fail(
        request,
        403,
        "ACCOUNT_PENDING",
        "Your account is pending review by the Rexyl desk. Portal access will be emailed once approved.",
      );
    }
    if (result.code === "REJECTED") {
      return fail(
        request,
        403,
        "ACCOUNT_INACTIVE",
        "Your buyer portal request is not currently active. Contact sourcing@rexyl.net for assistance.",
      );
    }
    if (result.code === "NO_PASSWORD_SET") {
      return fail(
        request,
        401,
        "NO_PASSWORD_SET",
        "No password has been set for this account yet. Use “Email sign-in link” to sign in, then set a password on your Profile page.",
      );
    }
    return fail(request, 401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }

  const response = ok(
    {
      authenticated: true,
      redirectTo: safeCustomerNext(parsed.data.next),
      customer: {
        id: result.customer.id,
        email: result.customer.email,
        fullName: result.customer.fullName,
      },
    },
    { headers: rateLimitHeaders(emailLimit) },
  );

  const opts = customerSessionCookieOptions(isHttpsRequest(request.headers, new URL(request.url).host));
  const cookieParts = [
    `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(result.sessionToken)}`,
    `Path=${opts.path}`,
    `Max-Age=${opts.maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(opts.secure ? ["Secure"] : []),
  ];
  response.headers.append("Set-Cookie", cookieParts.join("; "));
  return response;
}
