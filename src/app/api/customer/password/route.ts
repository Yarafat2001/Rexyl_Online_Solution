import { z } from "zod";
import { customerApiContext } from "@/lib/customer-api";
import { invalidateCustomerSessionCache } from "@/lib/customer-auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";

const passwordSchema = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(200, "Password is too long.")
    .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
      message: "Use at least one letter and one number.",
    }),
});

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  }
  const context = await customerApiContext();
  if (!context) {
    return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  }
  if (process.env.NEXT_PUBLIC_EXPERIMENT === "1" && context.auth.customer.status !== "APPROVED") {
    return fail(request, 403, "ACCOUNT_PENDING", "Portal access is available after Rexyl desk approval.");
  }

  const parsed = passwordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Check your password fields.");
  }

  const credentials = await context.repo.getCustomerCredentials(context.auth.customer.email);
  if (!credentials) {
    return fail(request, 404, "NOT_FOUND", "Customer account could not be found.");
  }

  // If the customer already has a password, verify their current password before replacing it.
  if (credentials.passwordHash) {
    if (!parsed.data.currentPassword) {
      return fail(request, 422, "CURRENT_PASSWORD_REQUIRED", "Enter your current password to set a new one.");
    }
    const matches = await verifyPassword(parsed.data.currentPassword, credentials.passwordHash);
    if (!matches) {
      return fail(request, 401, "INVALID_CREDENTIALS", "Your current password is incorrect.");
    }
  }

  const hashed = await hashPassword(parsed.data.newPassword);
  await context.repo.setCustomerPasswordHash(context.auth.customer.id, hashed);
  invalidateCustomerSessionCache({ customerUserId: context.auth.customer.id });

  await context.repo.audit({
    actorType: "buyer",
    actorId: context.auth.customer.id,
    action: credentials.passwordHash ? "customer.password_changed" : "customer.password_set",
    entityType: "CUSTOMER",
    entityId: context.auth.customer.id,
    ipHash: ipHash(request) ?? undefined,
  });

  return ok({
    hasPassword: true,
    message: credentials.passwordHash
      ? "Password updated. You can now sign in anytime with your email and new password."
      : "Password saved. After signing out, you can sign back in anytime with your email and password or request a fresh email link.",
  });
}
