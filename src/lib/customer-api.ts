import { currentCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import type { CustomerSessionAuth } from "@/lib/repo";

export type CustomerApiContext = { auth: CustomerSessionAuth; repo: Awaited<ReturnType<typeof getRepo>> };

/** Resolve a customer session for an API route. Staff cookies are ignored. */
export async function customerApiContext(): Promise<CustomerApiContext | null> {
  const auth = await currentCustomer();
  if (!auth) return null;
  const repo = await getRepo();
  return { auth, repo };
}

export function companyIds(auth: CustomerSessionAuth): string[] {
  return auth.memberships.filter((membership) => membership.isActive).map((membership) => membership.companyId);
}

export function canAccessCompany(auth: CustomerSessionAuth, companyId: string | null | undefined): boolean {
  if (!companyId) return false;
  return auth.memberships.some((membership) => membership.isActive && membership.companyId === companyId);
}

/**
 * Record sensitive customer record access. The audit event contains only the
 * actor, company scope and record identifiers — never document contents or
 * supplier/commercial internals.
 */
export async function auditCustomerAccess(
  context: CustomerApiContext,
  input: { entityType: "BRIEF" | "QUOTATION" | "ORDER" | "INVOICE" | "DOCUMENT"; entityId: string; companyId: string; action?: string },
): Promise<void> {
  await context.repo.audit({
    actorType: "buyer",
    actorId: context.auth.customer.id,
    action: input.action ?? "customer.record_accessed",
    entityType: input.entityType,
    entityId: input.entityId,
    after: { companyId: input.companyId },
  });
}
