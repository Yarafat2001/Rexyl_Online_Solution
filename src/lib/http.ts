import { NextResponse } from "next/server";
import { hashIp, randomToken } from "@/lib/crypto";

export type ApiError = {
  error: { code: string; message: string; details?: unknown; requestId: string };
};

/**
 * CSRF defence for cookie-authenticated writes. Browsers send Origin on
 * state-changing requests; a missing Origin is allowed for server-to-server and
 * tests. SameSite=Lax is the second layer.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originUrl = new URL(origin);
    const originHost = originUrl.host;
    const originHostname = originUrl.hostname;

    const expectedHosts = new Set<string>();
    expectedHosts.add(new URL(request.url).host);
    expectedHosts.add(new URL(request.url).hostname);

    const fwdHost = request.headers.get("x-forwarded-host");
    if (fwdHost) {
      const raw = fwdHost.split(",")[0]!.trim();
      expectedHosts.add(raw);
      expectedHosts.add(raw.split(":")[0]!);
    }
    const hostHeader = request.headers.get("host");
    if (hostHeader) {
      const raw = hostHeader.split(",")[0]!.trim();
      expectedHosts.add(raw);
      expectedHosts.add(raw.split(":")[0]!);
    }

    if (expectedHosts.has(originHost) || expectedHosts.has(originHostname)) {
      return true;
    }

    // AI Studio preview environment allowance for Cloud Run and parent frames
    if (
      originHostname.endsWith(".run.app") ||
      originHostname.endsWith(".google.com") ||
      originHostname === "localhost" ||
      originHostname === "127.0.0.1"
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export function requestId(request: Request): string {
  return request.headers.get("x-request-id") ?? randomToken(9);
}

export function clientIp(request: Request): string | undefined {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim();
  return request.headers.get("x-real-ip") ?? undefined;
}

export function ipHash(request: Request): string | undefined {
  return hashIp(clientIp(request));
}

export function ok<T>(data: T, init?: ResponseInit): NextResponse<T> {
  return NextResponse.json(data, {
    ...init,
    headers: { "cache-control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function created<T>(data: T, location?: string): NextResponse<T> {
  const headers: Record<string, string> = { "cache-control": "no-store" };
  if (location) headers.location = location;
  return NextResponse.json(data, { status: 201, headers });
}

export function fail(
  request: Request,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse<ApiError> {
  return NextResponse.json(
    { error: { code, message, details, requestId: requestId(request) } },
    { status, headers: { "cache-control": "no-store", "x-request-id": requestId(request) } },
  );
}

export async function readJson<T>(request: Request): Promise<{ ok: true; value: T } | { ok: false; response: NextResponse<ApiError> }> {
  try {
    const value = (await request.json()) as T;
    return { ok: true, value };
  } catch {
    return { ok: false, response: fail(request, 400, "INVALID_JSON", "The request body must be valid JSON.") };
  }
}

/** First error message per dotted path, for form field mapping. */
export function fieldErrors(issues: Array<{ path: PropertyKey[]; message: string }>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.filter((p) => typeof p === "string" || typeof p === "number").join(".") || "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
