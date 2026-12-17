import { NextResponse } from "next/server";
import { safeCustomerNext, verifyCustomerMagicLink } from "@/lib/customer-auth";
import { ipHash } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const next = safeCustomerNext(url.searchParams.get("next"));
  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`customer:verify:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.redirect(new URL("/customer/login?error=rate_limited", url.origin));
  }
  if (!token) {
    return NextResponse.redirect(new URL("/customer/login?error=invalid", url.origin));
  }
  try {
    const result = await verifyCustomerMagicLink({
      token,
      ipHash: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    if (!result) {
      return NextResponse.redirect(new URL("/customer/login?error=invalid", url.origin));
    }
    const { setCustomerSessionCookie } = await import("@/lib/customer-auth");
    await setCustomerSessionCookie(result.sessionToken);
    return NextResponse.redirect(new URL(next, url.origin));
  } catch {
    return NextResponse.redirect(new URL("/customer/login?error=invalid", url.origin));
  }
}
