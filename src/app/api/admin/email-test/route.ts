import { z } from "zod";
import { currentStaff } from "@/lib/auth";
import { config } from "@/lib/config";
import { sendEmail } from "@/lib/email";
import { getRepo } from "@/lib/repo-index";
import { fail, ok, sameOrigin } from "@/lib/http";

const testEmailSchema = z.object({
  to: z.string().trim().email("Enter a valid recipient email address.").max(254),
});

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  }
  const staff = await currentStaff();
  if (!staff) return fail(request, 401, "UNAUTHENTICATED", "Sign in to continue.");
  if (staff.role !== "MD") {
    return fail(request, 403, "FORBIDDEN", "Only the Super Admin (MD/CEO) can test email delivery.");
  }

  const parsed = testEmailSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Enter a valid email address.");
  }

  try {
    const result = await sendEmail({
      to: parsed.data.to,
      subject: "Rexyl Sourcing Desk — Email channel verification",
      text: [
        `Hello ${staff.fullName},`,
        "",
        "This is a live test email from your Rexyl Sourcing Desk admin console.",
        `Active provider: ${config.email.provider || "console"}`,
        `Sender: ${config.email.from}`,
        `Timestamp: ${new Date().toISOString()}`,
        "",
        "Your transactional email channel is configured and ready for buyer acknowledgments, portal approvals, and written replies.",
      ].join("\n"),
    });

    const repo = await getRepo();
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "system.email_test_sent",
      entityType: "STAFF",
      entityId: staff.id,
      after: { to: parsed.data.to, provider: result.provider, messageId: result.id ?? null },
    });

    return ok({
      provider: result.provider,
      messageId: result.id ?? null,
      message:
        result.provider === "console"
          ? `Logged test email for ${parsed.data.to} to the server console. Add EMAIL_PROVIDER (resend / brevo / postmark) and EMAIL_API_KEY to .env.local to send real emails.`
          : `Test email delivered via ${result.provider.toUpperCase()} to ${parsed.data.to}${result.id ? ` (ID: ${result.id})` : ""}.`,
    });
  } catch (error) {
    return fail(
      request,
      502,
      "EMAIL_DELIVERY_FAILED",
      error instanceof Error ? error.message : "Email provider rejected the test message.",
    );
  }
}
