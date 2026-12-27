import { after } from "next/server";
import { submitSchema } from "@/domain/brief";
import { buyerBriefPayload, resolveBriefToken } from "@/lib/brief-access";
import { customerMagicLinkFor, isLoopbackRequest } from "@/lib/customer-auth";
import { enrollCustomerForBrief } from "@/lib/customer-enrollment";
import { signBriefToken } from "@/lib/auth";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";
import { processOutbox } from "@/lib/outbox";
import { rateLimit } from "@/lib/rate-limit";

const CONSENT_VERSION = "2026-01";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  const { token } = await params;
  const resolved = await resolveBriefToken(token);
  if (!resolved) return fail(request, 404, "BRIEF_NOT_FOUND", "This brief link is invalid or has expired.");

  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`brief:submit:${ip}`, 10, 60 * 60 * 1000);
  if (!limit.allowed) return fail(request, 429, "RATE_LIMITED", "Too many submissions. Please try again later.");

  const parsed = submitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Consent is required before submitting.", {
      fields: Object.fromEntries(parsed.error.issues.map((i) => [i.path.join(".") || "_", i.message])),
    });
  }

  const { brief, repo } = resolved;
  if (brief.stage !== "DRAFT") {
    return fail(request, 409, "ALREADY_SUBMITTED", "This brief has already been submitted.");
  }

  try {
    await repo.recordConsent({
      briefId: brief.id,
      type: "PRIVACY",
      textVersion: CONSENT_VERSION,
      granted: true,
      ipHash: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    if (parsed.data.marketingConsent) {
      await repo.recordConsent({
        briefId: brief.id,
        type: "MARKETING",
        textVersion: CONSENT_VERSION,
        granted: true,
        ipHash: ip,
      });
    }
    // Re-issue the signed token so the acknowledgment email can carry a link
    // that outlives this browser tab.
    const emailToken = await signBriefToken(brief.id);
    // Auto-enroll the guest buyer as a customer identity. Under the approval
    // experiment the portal link is only sent after desk approval, so the
    // acknowledgment email carries review copy instead of a magic link.
    const experimentPending = process.env.NEXT_PUBLIC_EXPERIMENT === "1";
    const enrolled = await enrollCustomerForBrief(repo, brief, { ipHash: ip, source: brief.source ?? "inquiry" });
    let portalUrl: string | undefined;
    let portalPending = false;
    if (enrolled?.customer) {
      if (experimentPending && enrolled.customer.status !== "APPROVED") {
        portalPending = true;
      } else {
        const link = await customerMagicLinkFor(repo, enrolled.customer, {
          purpose: enrolled.customer.emailVerifiedAt ? "LOGIN" : "VERIFY_EMAIL",
          ipHash: ip,
          nextPath: "/customer/briefs",
        });
        portalUrl = link.url;
      }
    }
    const requestOrigin = !(process.env.APP_URL ?? "").trim() && isLoopbackRequest(request)
      ? new URL(request.url).origin
      : undefined;
    const submitted = await repo.submitBrief(brief.id, {
      ipHash: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
      token: emailToken,
      portalUrl,
      portalPending,
      appUrl: requestOrigin,
    });
    // With the in-memory adapter a separate worker cannot see this process's
    // outbox, so the acknowledgment is drained after the response. With
    // PostgreSQL the worker does the same work and this is a no-op race that
    // the atomic claim resolves.
    const drain = async () => {
      try {
        await processOutbox(repo, { limit: 5, workerId: "request-inline" });
      } catch (error) {
        console.error(JSON.stringify({
          level: "error",
          msg: "outbox.inline_drain_failed",
          error: error instanceof Error ? error.message : String(error),
        }));
      }
    };
    if (repo.kind === "memory" || !process.env.EMAIL_PROVIDER) {
      await drain();
    } else {
      after(drain);
    }
    return ok({ brief: buyerBriefPayload(submitted), token: emailToken }, { headers: { location: `/status/${emailToken}` } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The brief could not be submitted.";
    return fail(request, 422, "SUBMIT_FAILED", message);
  }
}
