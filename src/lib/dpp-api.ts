import { can, type Permission } from "@/domain/permissions";
import { DppError } from "@/domain/dpp";
import { currentStaff } from "@/lib/auth";
import { fail, ipHash, requestId, sameOrigin } from "@/lib/http";
import { getRepo } from "@/lib/repo-index";
import type { Repository } from "@/lib/repo";
import type { StaffUser } from "@/lib/types";

export type DppStaffContext = {
  repo: Repository;
  staff: StaffUser;
};

export async function dppStaffContext(
  request: Request,
  permission: Permission,
  write = false,
): Promise<DppStaffContext | Response> {
  if (write && !sameOrigin(request)) {
    return fail(request, 403, "FORBIDDEN", "The request origin is not allowed.");
  }
  const staff = await currentStaff();
  if (!staff) return fail(request, 401, "UNAUTHENTICATED", "Sign in to access DPP records.");
  if (!can(staff.role, permission)) {
    return fail(request, 403, "FORBIDDEN", "Your role cannot perform this DPP operation.");
  }
  return { repo: await getRepo(), staff };
}

export function isDppStaffContext(value: DppStaffContext | Response): value is DppStaffContext {
  return !(value instanceof Response);
}

export function dppExpectedFailure(request: Request, error: unknown): Response | null {
  if (error instanceof DppError) {
    return fail(request, error.status, error.code, error.message);
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    if (code === "23505") return fail(request, 409, "CONFLICT", "A DPP record with those identifiers already exists.");
    if (code === "23503") return fail(request, 422, "INVALID_REFERENCE", "A referenced DPP or commercial record does not exist.");
    if (code === "23514" || code === "22P02") {
      return fail(request, 422, "INVALID_VALUE", "A DPP value violates a data constraint.");
    }
  }
  return null;
}

export async function auditDppChange(
  context: DppStaffContext,
  request: Request,
  input: {
    action: string;
    entityType: string;
    entityId?: string;
    before?: unknown;
    after?: unknown;
  },
): Promise<void> {
  await context.repo.audit({
    actorType: "staff",
    actorId: context.staff.id,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    before: input.before,
    after: input.after,
    requestId: requestId(request),
    ipHash: ipHash(request),
  });
}
