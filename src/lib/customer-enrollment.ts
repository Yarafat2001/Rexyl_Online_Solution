import type { Repository } from "@/lib/repo";
import type { Brief, CustomerMembership, CustomerUser } from "@/lib/types";

/**
 * Guest inquiry → customer identity auto-enrollment (PDF §8.1–§8.2).
 *
 * The buyer never registers publicly. After a validated inquiry creates (or
 * matches) the company and contact, the same email is enrolled as a customer
 * user and linked to that company with a membership. Duplicate identities are
 * avoided by normalising email and reusing the existing customer/company.
 */
export async function enrollCustomerForBrief(
  repo: Repository,
  brief: Brief,
  options: { ipHash?: string; source?: string } = {},
): Promise<{ customer: CustomerUser; membership: CustomerMembership; created: boolean } | null> {
  const email = brief.contactEmail?.trim().toLowerCase();
  if (!email || !email.includes("@") || !brief.companyId) return null;
  const companyId = brief.companyId;
  const result = await repo.ensureCustomerForInquiry({
    email,
    fullName: brief.contactName?.trim() || email.split("@")[0] || "Buyer",
    phone: brief.contactPhone?.trim() || undefined,
    roleTitle: brief.contactRole?.trim() || undefined,
    companyId,
    status: process.env.NEXT_PUBLIC_EXPERIMENT === "1" ? "PENDING_APPROVAL" : "APPROVED",
  });
  if (result.created) {
    await repo.audit({
      actorType: "buyer",
      actorId: result.customer.id,
      action: "customer.enrolled",
      entityType: "CUSTOMER",
      entityId: result.customer.id,
      after: {
        email: result.customer.email,
        companyId,
        membershipRole: result.membership.role,
        source: options.source ?? "inquiry",
      },
      ipHash: options.ipHash,
    });
  }
  return result;
}
