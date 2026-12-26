import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import {
  CUSTOMER_SESSION_COOKIE,
  customerSessionCookieOptions,
  isHttpsRequest,
  safeCustomerNext,
  verifyCustomerMagicLink,
} from "@/lib/customer-auth";
import { ipHash } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Resolve the browser-facing origin for redirects. Behind reverse proxies
 * (Render, Cloud Run, Nginx) or when bound to 127.0.0.1/0.0.0.0, `request.url`
 * can carry the internal listener hostname (e.g. `localhost`), which would drop
 * the host-scoped session cookie on redirect if used directly.
 */
function requestOrigin(request: Request, fallbackUrl: URL): string {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "")
    .split(",")[0]
    ?.trim();
  if (host) {
    const proto = (request.headers.get("x-forwarded-proto") ?? "")
      .split(",")[0]
      ?.trim() || fallbackUrl.protocol.replace(":", "") || "http";
    return `${proto}://${host}`;
  }
  return config.appUrl.replace(/\/+$/, "") || fallbackUrl.origin;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = requestOrigin(request, url);
  const token = url.searchParams.get("token") ?? "";
  const rawNext = url.searchParams.get("next");
  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`customer:verify:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.redirect(new URL("/customer/login?error=rate_limited", origin));
  }
  if (!token) {
    return NextResponse.redirect(new URL("/customer/login?error=invalid", origin));
  }
  try {
    const result = await verifyCustomerMagicLink({
      token,
      ipHash: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    if (!result) {
      return NextResponse.redirect(new URL("/customer/login?error=invalid", origin));
    }
    const destination = rawNext
      ? safeCustomerNext(rawNext)
      : result.firstVerification
        ? "/customer/profile?setup=1"
        : "/customer/dashboard";
    const response = NextResponse.redirect(new URL(destination, origin));
    const secure = isHttpsRequest(request.headers, url.host);
    response.cookies.set(
      CUSTOMER_SESSION_COOKIE,
      result.sessionToken,
      customerSessionCookieOptions(secure),
    );
    return response;
  } catch {
    return NextResponse.redirect(new URL("/customer/login?error=invalid", origin));
  }
}
