import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { randomToken, sha256 } from "@/lib/crypto";
import type { CustomerSessionAuth } from "@/lib/repo";
import type { Repository } from "@/lib/repo";
import type { CustomerUser } from "@/lib/types";
import { getRepo } from "@/lib/repo-index";

/**
 * Customer identity and session boundary.
 *
 * The customer portal uses a distinct cookie (`rexyl_customer_session`) and a
 * distinct table (`customer_sessions`). A staff cookie is never accepted here,
 * and a customer cookie is never accepted by `requireStaff`. That separation is
 * enforced in storage and in every guard — not by trusting a shared token.
 */

export const CUSTOMER_SESSION_COOKIE = "rexyl_customer_session";
const CUSTOMER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const CUSTOMER_MAGIC_LINK_TTL_MS = 20 * 60 * 1000;

function isHttpsRequest(hdrs: Headers, host: string): boolean {
  const proto = hdrs.get("x-forwarded-proto") ?? "";
  const origin = hdrs.get("origin") ?? "";
  const fwdHost = hdrs.get("x-forwarded-host") ?? "";
  return (
    proto.includes("https") ||
    origin.startsWith("https://") ||
    fwdHost.includes(".run.app") ||
    host.includes(".run.app") ||
    config.isProduction
  );
}

export async function setCustomerSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  const hdrs = await headers();
  const isHttps = isHttpsRequest(hdrs, hdrs.get("host") ?? "");
  store.set(CUSTOMER_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: isHttps ? "none" : "lax",
    secure: isHttps,
    path: "/",
    maxAge: CUSTOMER_SESSION_TTL_MS / 1000,
  });
}

export async function clearCustomerSessionCookie(): Promise<void> {
  const store = await cookies();
  const token = store.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (token) {
    const repo = await getRepo();
    await repo.revokeCustomerSession(sha256(token));
  }
  store.delete(CUSTOMER_SESSION_COOKIE);
}

export async function currentCustomer(): Promise<CustomerSessionAuth | null> {
  const store = await cookies();
  const token = store.get(CUSTOMER_SESSION_COOKIE)?.value;
  if (!token) return null;
  const repo = await getRepo();
  return repo.getCustomerSession(sha256(token));
}

/** Server-component guard for the customer portal. */
export async function requireCustomer(nextPath = "/customer/dashboard"): Promise<CustomerSessionAuth> {
  const auth = await currentCustomer();
  if (!auth) redirect(`/customer/login?next=${encodeURIComponent(nextPath)}`);
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && auth.customer.status !== "APPROVED") {
    redirect("/customer/login");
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
  const expiresAt = new Date(Date.now() + CUSTOMER_MAGIC_LINK_TTL_MS).toISOString();
  await repo.createCustomerLoginToken({
    customerUserId: customer.id,
    tokenHash,
    purpose,
    expiresAt,
    ipHash: options.ipHash,
  });
  const next = safeCustomerNext(options.nextPath);
  const url = `${config.appUrl}/customer/auth/verify?token=${encodeURIComponent(token)}${next === "/customer/dashboard" ? "" : `&next=${encodeURIComponent(next)}`}`;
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

  const link = await customerMagicLinkFor(repo, customer, {
    purpose: customer.emailVerifiedAt ? "LOGIN" : "VERIFY_EMAIL",
    ipHash: input.ipHash,
    nextPath: input.nextPath,
  });
  await repo.enqueue({
    eventType: "email.customer_magic_link",
    aggregateType: "CUSTOMER",
    aggregateId: customer.id,
    payload: {
      customerUserId: customer.id,
      to: customer.email,
      name: customer.fullName,
      url: link.url,
      purpose: customer.emailVerifiedAt ? "LOGIN" : "VERIFY_EMAIL",
      expiresAt: link.expiresAt,
    },
    // A new link supersedes earlier unused links for the same user/purpose, so
    // use a fresh dedupe key per link request.
    dedupeKey: `customer-magic:${customer.id}:${randomToken(8)}`,
  });
  await repo.audit({
    actorType: "buyer",
    actorId: customer.id,
    action: "customer.magic_link_requested",
    entityType: "CUSTOMER",
    entityId: customer.id,
    after: { purpose: customer.emailVerifiedAt ? "LOGIN" : "VERIFY_EMAIL", expiresAt: link.expiresAt },
    ipHash: input.ipHash,
  });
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
}): Promise<{ customer: CustomerUser; sessionToken: string } | null> {
  if (!input.token) return null;
  const repo = await getRepo();
  const tokenHash = sha256(input.token);
  let customer: CustomerUser | null = null;
  const preferred = input.purpose ?? "LOGIN";
  const purposes: Array<"LOGIN" | "VERIFY_EMAIL"> = preferred === "LOGIN" ? ["LOGIN", "VERIFY_EMAIL"] : ["VERIFY_EMAIL", "LOGIN"];
  for (const purpose of purposes) {
    customer = await repo.consumeCustomerLoginToken({ tokenHash, purpose });
    if (customer) break;
  }
  if (!customer) return null;
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && customer.status !== "APPROVED") return null;
  const memberships = await repo.listCustomerMemberships(customer.id);
  if (memberships.length === 0) return null;

  const sessionToken = randomToken(32);
  const expiresAt = new Date(Date.now() + CUSTOMER_SESSION_TTL_MS).toISOString();
  await repo.createCustomerSession({
    tokenHash: sha256(sessionToken),
    customerUserId: customer.id,
    expiresAt,
    ipHash: input.ipHash,
    userAgent: input.userAgent,
  });
  await repo.audit({
    actorType: "buyer",
    actorId: customer.id,
    action: "customer.login",
    entityType: "CUSTOMER",
    entityId: customer.id,
    after: { emailVerified: Boolean(customer.emailVerifiedAt) },
    ipHash: input.ipHash,
  });
  return { customer, sessionToken };
}

export function belongsToCompany(auth: CustomerSessionAuth, companyId: string): boolean {
  return auth.memberships.some((membership) => membership.isActive && membership.companyId === companyId);
}

export function companyIdsFor(auth: CustomerSessionAuth): string[] {
  return auth.memberships.filter((membership) => membership.isActive).map((membership) => membership.companyId);
}
