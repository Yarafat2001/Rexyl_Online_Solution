import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { randomToken, sha256, verifyPassword } from "@/lib/crypto";
import type { CustomerSessionAuth, Repository } from "@/lib/repo";
import type { CustomerUser } from "@/lib/types";
import { getRepo, onRepoReset } from "@/lib/repo-index";

/**
 * Customer identity and session boundary.
 *
 * The customer portal uses a distinct cookie (`rexyl_customer_session`) and a
 * distinct table (`customer_sessions`). A staff cookie is never accepted here,
 * and a customer cookie is never accepted by `requireStaff`. That separation is
 * enforced in storage and in every guard — not by trusting a shared token.
 */

export const CUSTOMER_SESSION_COOKIE = "rexyl_customer_session";
export const CUSTOMER_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const CUSTOMER_SESSION_TTL_MS = CUSTOMER_SESSION_TTL_SECONDS * 1000;
export const CUSTOMER_MAGIC_LINK_TTL_MS = 20 * 60 * 1000;
/** Activation / profile-setup links sent upon admin approval remain valid for 48 hours. */
export const CUSTOMER_ACTIVATION_LINK_TTL_MS = 48 * 60 * 60 * 1000;
const CUSTOMER_SESSION_CACHE_TTL_MS = 5000;
const CUSTOMER_SESSION_CACHE_MAX = 500;

const customerSessionCache = new Map<string, { auth: CustomerSessionAuth; expiresAt: number }>();
onRepoReset(() => customerSessionCache.clear());

export function invalidateCustomerSessionCache(target?: { tokenHash?: string; customerUserId?: string }): void {
  if (!target) {
    customerSessionCache.clear();
    return;
  }
  if (target.tokenHash) {
    customerSessionCache.delete(target.tokenHash);
  }
  if (target.customerUserId) {
    for (const [key, entry] of customerSessionCache.entries()) {
      if (entry.auth.customer.id === target.customerUserId) {
        customerSessionCache.delete(key);
      }
    }
  }
}

function isLoopbackHost(host: string): boolean {
  const clean = host.split(",")[0]?.trim().toLowerCase() ?? "";
  return /^(\[::1\]|localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(clean);
}

type HeaderReader = { get(name: string): string | null };

function loopbackHostFromHeaders(hdrs: HeaderReader): string {
  return (hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
}

export function isLoopbackHostHeaders(hdrs: HeaderReader): boolean {
  return isLoopbackHost(loopbackHostFromHeaders(hdrs));
}

export function isLoopbackAppUrl(value: string = config.appUrl): boolean {
  try {
    return isLoopbackUrlHostname(new URL(value).hostname);
  } catch {
    return false;
  }
}

/**
 * Local developer convenience: only when NO email provider is configured and
 * the request arrives on a strict loopback host do we reveal a sign-in link in
 * the browser instead of emailing it. Production (or any non-loopback host)
 * never qualifies, so account existence and tokens are never exposed there.
 */
export function isLocalPreviewMode(hdrs: HeaderReader): boolean {
  if (config.email.provider) return false;
  return isLoopbackHostHeaders(hdrs);
}

function isLoopbackUrlHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

/**
 * Validate a candidate local-preview URL before it is put on a page or in a
 * redirect. Only a loopback `/customer/auth/verify?token=...` URL in local
 * preview mode is accepted; arbitrary URLs (including external ones) are
 * rejected. The token is still verified and consumed server-side on POST.
 */
export function validateLocalPreviewUrl(raw: string | null | undefined, hdrs: HeaderReader): string | null {
  if (!raw || !isLocalPreviewMode(hdrs)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!isLoopbackUrlHostname(url.hostname)) return null;
    if (url.username || url.password) return null;
    if (url.pathname !== "/customer/auth/verify") return null;
    const token = url.searchParams.get("token") ?? "";
    if (!token || token.length > 512) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Validate a generated magic link against the current request headers. */
export async function localPreviewUrlForCurrentRequest(raw: string | null | undefined): Promise<string | null> {
  if (!raw) return null;
  try {
    const hdrs = await headers();
    return validateLocalPreviewUrl(raw, hdrs);
  } catch {
    return null;
  }
}

/**
 * When APP_URL is not explicitly configured outside production, local testing
 * (for example a dev server on port 3100) needs links on the running loopback
 * origin instead of the hardcoded port-3000 default. Only strict loopback hosts
 * are accepted; any other host falls back to the configured APP_URL.
 */
function loopbackRequestOrigin(hdrs: Headers): string | null {
  if ((process.env.APP_URL ?? "").trim()) return null;
  const host = (hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "").split(",")[0]?.trim().toLowerCase();
  if (!host || !isLoopbackHost(host)) return null;
  const forwardedProto = (hdrs.get("x-forwarded-proto") ?? "").split(",")[0]?.trim().toLowerCase();
  return `${forwardedProto === "https" ? "https" : "http"}://${host}`;
}

export function isLoopbackRequest(request: Request): boolean {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  return Boolean(host) && isLoopbackHost(host);
}

export function loopbackOriginFromRequest(request: Request): string | undefined {
  if ((process.env.APP_URL ?? "").trim()) return undefined;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  if (!host || !isLoopbackHost(host)) return undefined;
  const proto = (request.headers.get("x-forwarded-proto") ?? "").split(",")[0]?.trim().toLowerCase();
  return `${proto === "https" ? "https" : "http"}://${host}`;
}

async function magicLinkOrigin(): Promise<string> {
  try {
    const hdrs = await headers();
    const origin = loopbackRequestOrigin(hdrs);
    if (origin) return origin;
  } catch {
    // Outside a request scope (unit tests, scripts): use configured APP_URL.
  }
  return config.appUrl.replace(/\/+$/, "");
}

export function isHttpsRequest(hdrs: Headers, hostFallback = ""): boolean {
  const proto = (hdrs.get("x-forwarded-proto") ?? "").toLowerCase();
  const origin = (hdrs.get("origin") ?? "").toLowerCase();
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? hostFallback;
  if (proto.includes("https") || origin.startsWith("https://")) return true;
  if (isLoopbackHost(host)) return false;
  return host.includes(".run.app") || (config.isProduction && config.appUrl.startsWith("https://"));
}

export function customerSessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: CUSTOMER_SESSION_TTL_SECONDS,
  };
}

export async function setCustomerSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  const hdrs = await headers();
  const secure = isHttpsRequest(hdrs, hdrs.get("host") ?? "");
  store.set(CUSTOMER_SESSION_COOKIE, token, customerSessionCookieOptions(secure));
}

export async function clearCustomerSessionCookie(): Promise<void> {
  const store = await cookies();
  const token = store.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = sha256(token);
    invalidateCustomerSessionCache({ tokenHash });
    const repo = await getRepo();
    await repo.revokeCustomerSession(tokenHash);
  }
  store.delete(CUSTOMER_SESSION_COOKIE);
}

/** Request-scoped + short-TTL cached customer session lookup. */
export const currentCustomer = cache(async (): Promise<CustomerSessionAuth | null> => {
  const store = await cookies();
  const token = store.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = sha256(token);
  const hit = customerSessionCache.get(tokenHash);
  if (hit && hit.expiresAt > Date.now()) return hit.auth;
  if (hit) customerSessionCache.delete(tokenHash);
  const repo = await getRepo();
  const auth = await repo.getCustomerSession(tokenHash);
  if (auth) {
    if (customerSessionCache.size >= CUSTOMER_SESSION_CACHE_MAX) {
      const oldest = customerSessionCache.keys().next().value;
      if (oldest) customerSessionCache.delete(oldest);
    }
    customerSessionCache.set(tokenHash, { auth, expiresAt: Date.now() + CUSTOMER_SESSION_CACHE_TTL_MS });
  }
  return auth;
});

/** Server-component guard for the customer portal. */
export async function requireCustomer(nextPath = "/customer/dashboard"): Promise<CustomerSessionAuth> {
  const auth = await currentCustomer();
  if (!auth) redirect(`/customer/login?next=${encodeURIComponent(nextPath)}`);
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && auth.customer.status !== "APPROVED") {
    redirect("/customer/login?error=pending");
  }
  return auth;
}

export function safeCustomerNext(value: string | null | undefined): string {
  if (!value) return "/customer/dashboard";
  if (!value.startsWith("/customer/") && value !== "/customer") return "/customer/dashboard";
  if (value.startsWith("/customer/login") || value.startsWith("/customer/auth/")) return "/customer/dashboard";
  return value;
}

export async function customerMagicLinkFor(
  repo: Repository,
  customer: CustomerUser,
  options: { purpose?: "LOGIN" | "VERIFY_EMAIL"; ipHash?: string; nextPath?: string } = {},
): Promise<{ url: string; expiresAt: string }> {
  const purpose = options.purpose ?? "LOGIN";
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const ttlMs = purpose === "VERIFY_EMAIL" ? CUSTOMER_ACTIVATION_LINK_TTL_MS : CUSTOMER_MAGIC_LINK_TTL_MS;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  await repo.createCustomerLoginToken({
    customerUserId: customer.id,
    tokenHash,
    purpose,
    expiresAt,
    ipHash: options.ipHash,
  });
  const next = safeCustomerNext(options.nextPath);
  const origin = await magicLinkOrigin();
  const url = `${origin}/customer/auth/verify?token=${encodeURIComponent(token)}${next === "/customer/dashboard" ? "" : `&next=${encodeURIComponent(next)}`}`;
  return { url, expiresAt };
}

/**
 * Request a passwordless sign-in link. Always resolves with the same shape and
 * message regardless of whether the email exists (anti-enumeration).
 */
export async function requestCustomerLoginLink(input: {
  email: string;
  ipHash?: string;
  nextPath?: string;
}): Promise<{ requested: true }> {
  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes("@")) return { requested: true };
  const repo = await getRepo();
  const customer = await repo.getCustomerByEmail(email);
  if (!customer || !customer.isActive) return { requested: true };
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && customer.status !== "APPROVED") return { requested: true };
  const memberships = await repo.listCustomerMemberships(customer.id);
  if (memberships.length === 0) return { requested: true };

  const isFirstVerification = !customer.emailVerifiedAt;
  const link = await customerMagicLinkFor(repo, customer, {
    purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
    ipHash: input.ipHash,
    nextPath: input.nextPath ?? (isFirstVerification ? "/customer/profile?setup=1" : "/customer/dashboard"),
  });
  await Promise.all([
    repo.enqueue({
      eventType: "email.customer_magic_link",
      aggregateType: "CUSTOMER",
      aggregateId: customer.id,
      payload: {
        customerUserId: customer.id,
        to: customer.email,
        name: customer.fullName,
        url: link.url,
        purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
        expiresAt: link.expiresAt,
      },
      // A new link supersedes earlier unused links for the same user/purpose, so
      // use a fresh dedupe key per link request.
      dedupeKey: `customer-magic:${customer.id}:${randomToken(8)}`,
    }),
    repo.audit({
      actorType: "buyer",
      actorId: customer.id,
      action: "customer.magic_link_requested",
      entityType: "CUSTOMER",
      entityId: customer.id,
      after: { purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN", expiresAt: link.expiresAt },
      ipHash: input.ipHash,
    }),
  ]);
  return { requested: true };
}

/**
 * Consume a single-use magic link and issue a customer-scoped session cookie.
 * Returns null for expired, used or unknown tokens.
 */
export async function verifyCustomerMagicLink(input: {
  token: string;
  ipHash?: string;
  userAgent?: string;
  purpose?: "LOGIN" | "VERIFY_EMAIL";
}): Promise<{ customer: CustomerUser; sessionToken: string; firstVerification: boolean } | null> {
  if (!input.token) return null;
  const repo = await getRepo();
  const tokenHash = sha256(input.token);
  let customer: CustomerUser | null = null;
  let matchedPurpose: "LOGIN" | "VERIFY_EMAIL" | null = null;
  const preferred = input.purpose ?? "LOGIN";
  const purposes: Array<"LOGIN" | "VERIFY_EMAIL"> = preferred === "LOGIN" ? ["LOGIN", "VERIFY_EMAIL"] : ["VERIFY_EMAIL", "LOGIN"];
  for (const purpose of purposes) {
    customer = await repo.consumeCustomerLoginToken({ tokenHash, purpose });
    if (customer) {
      matchedPurpose = purpose;
      break;
    }
  }
  if (!customer) return null;
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && customer.status !== "APPROVED") return null;
  const memberships = await repo.listCustomerMemberships(customer.id);
  if (memberships.length === 0) return null;

  const sessionToken = randomToken(32);
  const expiresAt = new Date(Date.now() + CUSTOMER_SESSION_TTL_MS).toISOString();
  await Promise.all([
    repo.createCustomerSession({
      tokenHash: sha256(sessionToken),
      customerUserId: customer.id,
      expiresAt,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
    }),
    repo.audit({
      actorType: "buyer",
      actorId: customer.id,
      action: "customer.login",
      entityType: "CUSTOMER",
      entityId: customer.id,
      after: { emailVerified: Boolean(customer.emailVerifiedAt), purpose: matchedPurpose },
      ipHash: input.ipHash,
    }),
  ]);
  return { customer, sessionToken, firstVerification: matchedPurpose === "VERIFY_EMAIL" };
}

export type CustomerMagicLinkPreview = {
  fullName: string;
  email: string;
  companyName: string | null;
  firstVerification: boolean;
};

/**
 * Read-only lookup for the confirmation screen: shows who the link belongs to
 * without consuming it. Returns null for unknown, used, expired or inactive
 * tokens, or for customers that still lack approval/membership.
 */
export async function previewCustomerMagicLink(input: { token: string }): Promise<CustomerMagicLinkPreview | null> {
  if (!input.token || input.token.length > 512) return null;
  const repo = await getRepo();
  const auth = await repo.peekCustomerLoginToken(sha256(input.token));
  if (!auth) return null;
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && auth.customer.status !== "APPROVED") return null;
  const membership = auth.memberships.find((item) => item.isActive);
  if (!membership) return null;
  return {
    fullName: auth.customer.fullName,
    email: auth.customer.email,
    companyName: membership.companyName ?? null,
    firstVerification: !auth.customer.emailVerifiedAt,
  };
}

export function belongsToCompany(auth: CustomerSessionAuth, companyId: string): boolean {
  return auth.memberships.some((membership) => membership.isActive && membership.companyId === companyId);
}

/**
 * Password sign-in for approved buyers who have configured a personal password
 * on their profile page. Strictly separate from staff authentication and still
 * enforces APPROVED status and active company membership.
 */
export async function loginCustomerWithPassword(input: {
  email: string;
  password: string;
  ipHash?: string;
  userAgent?: string;
}): Promise<
  | { ok: true; customer: CustomerUser; sessionToken: string }
  | { ok: false; code: "INVALID_CREDENTIALS" | "NO_PASSWORD_SET" | "PENDING_APPROVAL" | "REJECTED" }
> {
  const email = input.email.trim().toLowerCase();
  const repo = await getRepo();
  const credentials = await repo.getCustomerCredentials(email);
  if (!credentials || !credentials.customer.isActive) {
    await verifyPassword(input.password, "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAA==");
    return { ok: false, code: "INVALID_CREDENTIALS" };
  }
  if (credentials.customer.status === "PENDING_APPROVAL") return { ok: false, code: "PENDING_APPROVAL" };
  if (credentials.customer.status === "REJECTED") return { ok: false, code: "REJECTED" };
  if (!credentials.passwordHash) {
    await verifyPassword(input.password, "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAA==");
    return { ok: false, code: "NO_PASSWORD_SET" };
  }
  const valid = await verifyPassword(input.password, credentials.passwordHash);
  if (!valid) return { ok: false, code: "INVALID_CREDENTIALS" };

  const memberships = await repo.listCustomerMemberships(credentials.customer.id);
  if (memberships.length === 0) return { ok: false, code: "INVALID_CREDENTIALS" };

  const sessionToken = randomToken(32);
  const expiresAt = new Date(Date.now() + CUSTOMER_SESSION_TTL_MS).toISOString();
  await Promise.all([
    repo.createCustomerSession({
      tokenHash: sha256(sessionToken),
      customerUserId: credentials.customer.id,
      expiresAt,
      ipHash: input.ipHash,
      userAgent: input.userAgent,
    }),
    repo.audit({
      actorType: "buyer",
      actorId: credentials.customer.id,
      action: "customer.login_password",
      entityType: "CUSTOMER",
      entityId: credentials.customer.id,
      after: { method: "password" },
      ipHash: input.ipHash,
    }),
  ]);
  return { ok: true, customer: credentials.customer, sessionToken };
}

export function companyIdsFor(auth: CustomerSessionAuth): string[] {
  return auth.memberships.filter((membership) => membership.isActive).map((membership) => membership.companyId);
}
