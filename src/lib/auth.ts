import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { config } from "@/lib/config";
import { randomToken, sha256, verifyPassword } from "@/lib/crypto";
import type { StaffUser } from "@/lib/types";
import type { Permission } from "@/domain/permissions";
import { can } from "@/domain/permissions";
import { getRepo, onRepoReset } from "@/lib/repo-index";

export const SESSION_COOKIE = "rexyl_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const BRIEF_TTL = "30d";
const SESSION_CACHE_TTL_MS = 5000;
const SESSION_CACHE_MAX = 500;

type CachedStaffSession = {
  staff: StaffUser;
  expiresAt: number;
};

const staffSessionCache = new Map<string, CachedStaffSession>();
onRepoReset(() => staffSessionCache.clear());

function getCachedStaffSession(tokenHash: string): StaffUser | undefined {
  const hit = staffSessionCache.get(tokenHash);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    staffSessionCache.delete(tokenHash);
    return undefined;
  }
  return hit.staff;
}

function setCachedStaffSession(tokenHash: string, staff: StaffUser, sessionExpiresIso?: string): void {
  if (staffSessionCache.size >= SESSION_CACHE_MAX) {
    const oldestKey = staffSessionCache.keys().next().value;
    if (oldestKey) staffSessionCache.delete(oldestKey);
  }
  const sessionExpiry = sessionExpiresIso ? Date.parse(sessionExpiresIso) : Number.POSITIVE_INFINITY;
  const expiresAt = Math.min(Date.now() + SESSION_CACHE_TTL_MS, Number.isFinite(sessionExpiry) ? sessionExpiry : Date.now() + SESSION_CACHE_TTL_MS);
  if (expiresAt > Date.now()) {
    staffSessionCache.set(tokenHash, { staff, expiresAt });
  }
}

/**
 * Evicts cached staff sessions immediately on logout, role change, deactivation,
 * password rotation, or test repository reset so authorization remains airtight.
 */
export function invalidateStaffSessionCache(target?: { tokenHash?: string; staffUserId?: string }): void {
  if (!target) {
    staffSessionCache.clear();
    return;
  }
  if (target.tokenHash) {
    staffSessionCache.delete(target.tokenHash);
  }
  if (target.staffUserId) {
    for (const [key, entry] of staffSessionCache.entries()) {
      if (entry.staff.id === target.staffUserId) {
        staffSessionCache.delete(key);
      }
    }
  }
}

function secret(): Uint8Array {
  return new TextEncoder().encode(config.sessionSecret);
}

function isLoopbackHost(host: string): boolean {
  const clean = host.split(",")[0]?.trim().toLowerCase() ?? "";
  return /^(\[::1\]|localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(clean);
}

function isSecureRequest(hdrs: Headers): boolean {
  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "";
  const proto = (hdrs.get("x-forwarded-proto") ?? "").toLowerCase();
  const origin = (hdrs.get("origin") ?? "").toLowerCase();
  if (proto.includes("https") || origin.startsWith("https://")) return true;
  if (isLoopbackHost(host)) return false;
  return host.includes(".run.app") || (config.isProduction && config.appUrl.startsWith("https://"));
}

/* ------------------------------------------------------------------ staff */

export async function login(email: string, password: string): Promise<{ staff: StaffUser; token: string } | null> {
  const repo = await getRepo();
  const credentials = await repo.getStaffCredentials(email);
  if (!credentials) {
    // Equalise timing a little even when the account does not exist.
    await verifyPassword(password, "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAA==");
    return null;
  }
  const valid = await verifyPassword(password, credentials.passwordHash);
  if (!valid) return null;
  const staff = credentials.staff;
  const token = randomToken(32);
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await repo.recordStaffLogin({
    tokenHash,
    staffUserId: staff.id,
    expiresAt,
  });
  setCachedStaffSession(tokenHash, staff, expiresAt);
  await repo.audit({ actorType: "staff", actorId: staff.id, action: "staff.login", entityType: "STAFF", entityId: staff.id });
  return { staff, token };
}

export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  const hdrs = await headers();
  const secure = isSecureRequest(hdrs);

  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = sha256(token);
    invalidateStaffSessionCache({ tokenHash });
    const repo = await getRepo();
    await repo.revokeSession(tokenHash);
  }
  store.delete(SESSION_COOKIE);
}

/**
 * Request-scoped + short-TTL verified staff lookup so layout + page + nested server
 * components and rapid sidebar transitions avoid redundant session DB round-trips.
 */
export const currentStaff = cache(async (): Promise<StaffUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = sha256(token);
  const cached = getCachedStaffSession(tokenHash);
  if (cached) return cached;
  const repo = await getRepo();
  const session = await repo.getSession(tokenHash);
  if (session?.staff) {
    setCachedStaffSession(tokenHash, session.staff, session.session.expiresAt);
    return session.staff;
  }
  return null;
});

/** Server-component guard. Redirects to admin login, preserving the destination. */
export async function requireStaff(nextPath = "/admin"): Promise<StaffUser> {
  const staff = await currentStaff();
  if (!staff) redirect(`/admin/login?next=${encodeURIComponent(nextPath)}`);
  return staff;
}

export async function requirePermission(permission: Permission, nextPath = "/admin"): Promise<StaffUser> {
  const staff = await requireStaff(nextPath);
  if (!can(staff.role, permission)) redirect("/admin?denied=" + encodeURIComponent(permission));
  return staff;
}

/* ------------------------------------------------------------------ brief */

/** Signed, expiring access token for an account-free buyer brief. */
export async function signBriefToken(briefId: string): Promise<string> {
  return new SignJWT({ scope: "brief" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(briefId)
    .setIssuedAt()
    .setExpirationTime(BRIEF_TTL)
    .sign(secret());
}

export async function verifyBriefToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (payload.scope !== "brief" || typeof payload.sub !== "string") return null;
    return payload.sub;
  } catch {
    return null;
  }
}

/** Bearer or `?token=` access for buyer endpoints. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  const url = new URL(request.url);
  return url.searchParams.get("token");
}
