import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { config } from "@/lib/config";
import { randomToken, sha256, verifyPassword } from "@/lib/crypto";
import type { StaffUser } from "@/lib/types";
import type { Permission } from "@/domain/permissions";
import { can } from "@/domain/permissions";
import { getRepo } from "@/lib/repo-index";

export const SESSION_COOKIE = "rexyl_session";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const BRIEF_TTL = "30d";

function secret(): Uint8Array {
  return new TextEncoder().encode(config.sessionSecret);
}

/* ------------------------------------------------------------------ staff */

export async function login(email: string, password: string): Promise<{ staff: StaffUser; token: string } | null> {
  const repo = await getRepo();
  const hash = await repo.getStaffPasswordHash(email);
  if (!hash) {
    // Equalise timing a little even when the account does not exist.
    await verifyPassword(password, "scrypt$16384$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAA==");
    return null;
  }
  const valid = await verifyPassword(password, hash);
  if (!valid) return null;
  const staff = await repo.findStaffByEmail(email);
  if (!staff) return null;
  const token = randomToken(32);
  await repo.createSession({
    tokenHash: sha256(token),
    staffUserId: staff.id,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  });
  await repo.setStaffLogin(staff.id);
  await repo.audit({ actorType: "staff", actorId: staff.id, action: "staff.login", entityType: "STAFF", entityId: staff.id });
  return { staff, token };
}

export async function setSessionCookie(token: string): Promise<void> {
  const store = await cookies();
  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto") ?? "";
  const origin = hdrs.get("origin") ?? "";
  const fwdHost = hdrs.get("x-forwarded-host") ?? "";
  const host = hdrs.get("host") ?? "";
  const isHttps =
    proto.includes("https") ||
    origin.startsWith("https://") ||
    fwdHost.includes(".run.app") ||
    host.includes(".run.app") ||
    config.isProduction;

  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: isHttps ? "none" : "lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const repo = await getRepo();
    await repo.revokeSession(sha256(token));
  }
  store.delete(SESSION_COOKIE);
}

export async function currentStaff(): Promise<StaffUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const repo = await getRepo();
  const session = await repo.getSession(sha256(token));
  return session?.staff ?? null;
}

/** Server-component guard. Redirects to login, preserving the destination. */
export async function requireStaff(nextPath = "/desk"): Promise<StaffUser> {
  const staff = await currentStaff();
  if (!staff) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return staff;
}

export async function requirePermission(permission: Permission, nextPath = "/desk"): Promise<StaffUser> {
  const staff = await requireStaff(nextPath);
  if (!can(staff.role, permission)) redirect("/desk?denied=" + encodeURIComponent(permission));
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
