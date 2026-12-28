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

const MAX_TOKEN_LENGTH = 512;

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function securityHeaders(): Record<string, string> {
  return {
    "cache-control": "no-store, no-cache, must-revalidate, private",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex, nofollow",
    "content-security-policy":
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  };
}

function invalidRedirect(origin: string): NextResponse {
  return NextResponse.redirect(new URL("/customer/login?error=invalid", origin), {
    status: 303,
    headers: securityHeaders(),
  });
}

/**
 * Confirmation page shown before redeeming a magic link. The token is NOT
 * consumed on GET: email security scanners and link previews routinely open
 * links before the buyer does, and consuming on GET would burn the single-use
 * link before the human clicks it. The hidden form POSTs back to this route.
 */
function confirmationHtml(token: string, next: string): string {
  const safeToken = escapeHtml(token);
  const safeNext = escapeHtml(next);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="referrer" content="no-referrer" />
  <title>Confirm sign in — Rexyl Sourcing Desk</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #f1e8d8;
      color: #293b3d;
      font-family: "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.5;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #fffdf9;
      border: 1px solid #e2d6c3;
      border-radius: 14px;
      padding: 30px 28px;
      box-shadow: 0 12px 34px rgba(41, 59, 61, 0.10);
    }
    .brand {
      display: inline-block;
      margin-bottom: 18px;
      color: #a43d35;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    h1 { margin: 0 0 8px; font-size: 1.5rem; line-height: 1.25; }
    p { margin: 0 0 18px; font-size: 0.92rem; color: #45585a; }
    button {
      width: 100%;
      border: 0;
      border-radius: 8px;
      padding: 12px 16px;
      background: #a43d35;
      color: #ffffff;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #81332d; }
    button:focus-visible { outline: 3px solid #e0b4ae; outline-offset: 2px; }
    .meta {
      margin: 16px 0 0;
      font-size: 0.78rem;
      color: #6b7a7c;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="brand">Rexyl Sourcing Desk</span>
    <h1>Confirm sign in</h1>
    <p>Click below to verify this single-use link and open your buyer portal workspace. For your security, the link is only used when you press the button.</p>
    <form method="post" action="/customer/auth/verify" autocomplete="off">
      <input type="hidden" name="token" value="${safeToken}" />
      <input type="hidden" name="next" value="${safeNext}" />
      <button type="submit">Continue to buyer portal</button>
    </form>
    <p class="meta">This link is single-use and expires automatically. If it has expired, request a fresh sign-in link from the buyer portal login page.</p>
  </main>
</body>
</html>`;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = requestOrigin(request, url);
  const token = url.searchParams.get("token") ?? "";
  const rawNext = url.searchParams.get("next") ?? "";
  if (!token || token.length > MAX_TOKEN_LENGTH || rawNext.length > 1024) {
    return invalidRedirect(origin);
  }
  return new Response(confirmationHtml(token, rawNext), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      ...securityHeaders(),
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = requestOrigin(request, url);
  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`customer:verify:${ip}`, 20, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.redirect(new URL("/customer/login?error=rate_limited", origin), {
      status: 303,
      headers: securityHeaders(),
    });
  }

  let token = "";
  let rawNext: string | null = null;
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  try {
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { token?: unknown; next?: unknown } | null;
      if (typeof body?.token === "string") token = body.token;
      if (typeof body?.next === "string") rawNext = body.next;
    } else {
      const form = await request.formData();
      const tokenValue = form.get("token");
      const nextValue = form.get("next");
      if (typeof tokenValue === "string") token = tokenValue;
      if (typeof nextValue === "string") rawNext = nextValue;
    }
  } catch {
    return invalidRedirect(origin);
  }

  if (!token || token.length > MAX_TOKEN_LENGTH || (rawNext !== null && rawNext.length > 1024)) {
    return invalidRedirect(origin);
  }

  try {
    const result = await verifyCustomerMagicLink({
      token,
      ipHash: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    if (!result) return invalidRedirect(origin);

    const destination = rawNext
      ? safeCustomerNext(rawNext)
      : result.firstVerification
        ? "/customer/profile?setup=1"
        : "/customer/dashboard";
    const response = NextResponse.redirect(new URL(destination, origin), {
      status: 303,
      headers: securityHeaders(),
    });
    const secure = isHttpsRequest(request.headers, url.host);
    response.cookies.set(
      CUSTOMER_SESSION_COOKIE,
      result.sessionToken,
      customerSessionCookieOptions(secure),
    );
    return response;
  } catch {
    return invalidRedirect(origin);
  }
}
