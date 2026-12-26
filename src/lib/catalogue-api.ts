import { can, type Permission } from "@/domain/permissions";
import { currentStaff } from "@/lib/auth";
import { CatalogueError, getCatalogueStore, type CatalogueStore } from "@/lib/catalogue-store";
import { fail, ipHash, sameOrigin } from "@/lib/http";
import { getRepo } from "@/lib/repo-index";
import type { StaffUser } from "@/lib/types";

export type CatalogueApiAuth =
  | { ok: true; staff: StaffUser; store: CatalogueStore }
  | { ok: false; response: Response };

/**
 * Server-side authorization gate for every catalogue API route.
 * Never relies on UI hiding: verifies authenticated staff session, CSRF origin
 * on writes, and explicit permission; audits every unauthorized attempt.
 */
export async function requireCatalogueApi(
  request: Request,
  permission: Permission,
  options: { write?: boolean } = {},
): Promise<CatalogueApiAuth> {
  if (options.write && !sameOrigin(request)) {
    return { ok: false, response: fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.") };
  }
  const staff = await currentStaff();
  if (!staff) {
    return { ok: false, response: fail(request, 401, "UNAUTHENTICATED", "Sign in to the Admin console to continue.") };
  }
  if (!can(staff.role, permission)) {
    const repo = await getRepo();
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "catalogue.access_denied",
      entityType: "CATALOGUE_POLICY",
      after: {
        role: staff.role,
        requiredPermission: permission,
        method: request.method,
        path: new URL(request.url).pathname,
      },
      ipHash: ipHash(request) ?? undefined,
    });
    return {
      ok: false,
      response: fail(
        request,
        403,
        "FORBIDDEN",
        `Permission "${permission}" is restricted to Super Admin (MD/CEO).`,
      ),
    };
  }
  return { ok: true, staff, store: getCatalogueStore() };
}

export function handleCatalogueError(request: Request, error: unknown): Response {
  if (error instanceof CatalogueError) {
    return fail(request, error.status, error.code, error.message, error.details);
  }
  return fail(
    request,
    500,
    "INTERNAL_ERROR",
    error instanceof Error ? error.message : "Catalogue operation failed.",
  );
}
