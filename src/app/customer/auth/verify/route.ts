import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import {
  CUSTOMER_SESSION_COOKIE,
  customerSessionCookieOptions,
  isHttpsRequest,
  previewCustomerMagicLink,
  safeCustomerNext,
  verifyCustomerMagicLink,
  type CustomerMagicLinkPreview,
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

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      ...securityHeaders(),
    },
  });
}

function invalidRedirect(origin: string): NextResponse {
  return NextResponse.redirect(new URL("/customer/login?error=invalid", origin), {
    status: 303,
    headers: securityHeaders(),
  });
}

function pageShell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="referrer" content="no-referrer" />
  <title>${escapeHtml(title)}</title>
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
    .who {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0 0 18px;
      padding: 12px 14px;
      border-radius: 10px;
      background: #f8f4ec;
      border: 1px solid #e7dbc8;
    }
    .avatar {
      flex: 0 0 auto;
      width: 38px;
      height: 38px;
      display: grid;
      place-items: center;
      border-radius: 999px;
      background: #a43d35;
      color: #fff;
      font-weight: 700;
      font-size: 0.95rem;
    }
    .who strong { display: block; font-size: 0.95rem; color: #293b3d; }
    .who span.line { display: block; font-size: 0.8rem; color: #5a6b6d; word-break: break-word; }
    button, a.button {
      display: block;
      width: 100%;
      border: 0;
      border-radius: 8px;
      padding: 12px 16px;
      background: #a43d35;
      color: #ffffff;
      font: inherit;
      font-weight: 600;
      text-align: center;
      text-decoration: none;
      cursor: pointer;
    }
    button:hover, a.button:hover { background: #81332d; }
    button:focus-visible, a.button:focus-visible { outline: 3px solid #e0b4ae; outline-offset: 2px; }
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
    ${body}
  </main>
</body>
</html>`;
}

/**
 * Confirmation page shown before redeeming a magic link. The token is NOT
 * consumed on GET: email security scanners and link previews routinely open
 * links before the buyer does, and consuming on GET would burn the single-use
 * link before the human clicks it. The hidden form POSTs back to this route.
 */
function confirmationHtml(token: string, next: string, preview: CustomerMagicLinkPreview): string {
  const safeToken = escapeHtml(token);
  const safeNext = escapeHtml(next);
  const initial = escapeHtml((preview.fullName.trim()[0] || preview.email[0] || "R").toUpperCase());
  const company = preview.companyName ? ` · ${escapeHtml(preview.companyName)}` : "";
  const body = `
    <h1>Confirm sign in</h1>
    <div class="who">
      <span class="avatar" aria-hidden="true">${initial}</span>
      <div>
        <strong>${escapeHtml(preview.fullName)}</strong>
        <span class="line">${escapeHtml(preview.email)}${company}</span>
      </div>
    </div>
    <p>${
      preview.firstVerification
        ? "This is your first sign-in. Confirm below to verify your email and finish setting up your buyer workspace."
        : "Confirm below to open your buyer portal workspace."
    }</p>
    <form method="post" action="/customer/auth/verify" autocomplete="off">
      <input type="hidden" name="token" value="${safeToken}" />
      <input type="hidden" name="next" value="${safeNext}" />
      <button type="submit">${preview.firstVerification ? "Continue &amp; set up profile" : "Continue to buyer portal"}</button>
    </form>
    <p class="meta">For your security, this single-use link is only redeemed when you press the button. If this is not you, simply close this page.</p>`;
  return pageShell("Confirm sign in — Rexyl Sourcing Desk", body);
}

function invalidLinkHtml(): string {
  const body = `
    <h1>This sign-in link is no longer valid</h1>
    <p>Sign-in links are single-use and time-limited. Request a fresh link from the buyer portal to continue.</p>
    <a class="button" href="/customer/login?error=invalid">Request a fresh sign-in link</a>
    <p class="meta">If you already requested a newer link, the most recent one is the only active link.</p>`;
  return pageShell("Sign-in link expired — Rexyl Sourcing Desk", body);
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = requestOrigin(request, url);
  const token = url.searchParams.get("token") ?? "";
  const rawNext = url.searchParams.get("next") ?? "";
  if (!token || token.length > MAX_TOKEN_LENGTH || rawNext.length > 1024) {
    return invalidRedirect(origin);
  }
  let preview: CustomerMagicLinkPreview | null = null;
  try {
    preview = await previewCustomerMagicLink({ token });
  } catch {
    preview = null;
  }
  if (!preview) return htmlResponse(invalidLinkHtml());
  return htmlResponse(confirmationHtml(token, rawNext, preview));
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
