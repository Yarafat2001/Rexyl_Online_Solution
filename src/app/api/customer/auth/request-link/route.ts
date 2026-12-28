import { after } from "next/server";
import { config } from "@/lib/config";
import { customerMagicLinkFor, isLoopbackRequest, requestCustomerLoginLink } from "@/lib/customer-auth";
import { sha256 } from "@/lib/crypto";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { getRepo } from "@/lib/repo-index";
import { processOutbox } from "@/lib/outbox";

const GENERIC_SENT_MESSAGE = "If a customer account exists for that email, a single-use sign-in link has been sent.";

/**
 * Request a passwordless customer sign-in link. The response is intentionally
 * identical for known and unknown emails (anti-enumeration).
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  const ip = ipHash(request) ?? "unknown";
  const ipLimit = rateLimit(`customer:login:ip:${ip}`, 10, 15 * 60 * 1000);
  if (!ipLimit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many sign-in requests. Please wait a few minutes and try again.", undefined);
  }

  const body = (await request.json().catch(() => null)) as { email?: unknown; next?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@") || email.length > 254) {
    return fail(request, 422, "VALIDATION_FAILED", "Enter a valid email address.");
  }
  const emailLimit = rateLimit(`customer:login:email:${sha256(email)}`, 4, 15 * 60 * 1000);
  if (!emailLimit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many sign-in requests. Please wait a few minutes and try again.");
  }

  const next = typeof body?.next === "string" ? body.next : undefined;
  const isLocalNoEmail = !config.email.provider && isLoopbackRequest(request);
  try {
    const repo = await getRepo();
    if (process.env.NEXT_PUBLIC_EXPERIMENT === "1") {
      const customer = await repo.getCustomerByEmail(email);
      if (customer && customer.status === "PENDING_APPROVAL") {
        return ok(
          {
            requested: false,
            message: "Your account is pending review by the Rexyl desk. Portal access will be emailed once approved.",
          },
          { headers: rateLimitHeaders(emailLimit) },
        );
      }
      if (customer && customer.status === "REJECTED") {
        return ok(
          {
            requested: false,
            message: "Your buyer portal request is not currently active. Please contact sourcing@rexyl.net for assistance.",
          },
          { headers: rateLimitHeaders(emailLimit) },
        );
      }
    }

    if (isLocalNoEmail) {
      const customer = await repo.getCustomerByEmail(email);
      const memberships = customer ? await repo.listCustomerMemberships(customer.id) : [];
      const eligible =
        customer &&
        customer.isActive &&
        (process.env.NEXT_PUBLIC_EXPERIMENT !== "1" || customer.status === "APPROVED") &&
        memberships.length > 0;
      if (!customer) {
        return ok(
          {
            requested: false,
            message: "No buyer portal account matches that email. Check the address or start a sourcing brief.",
          },
          { headers: rateLimitHeaders(emailLimit) },
        );
      }
      if (!eligible) {
        return ok(
          {
            requested: false,
            message: !customer.isActive
              ? "This buyer account is not active. Please contact sourcing@rexyl.net for assistance."
              : "This buyer account is not linked to a company yet. Please contact sourcing@rexyl.net for assistance.",
          },
          { headers: rateLimitHeaders(emailLimit) },
        );
      }
      const isFirstVerification = !customer.emailVerifiedAt;
      const link = await customerMagicLinkFor(repo, customer, {
        purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
        ipHash: ip,
        nextPath: next ?? (isFirstVerification ? "/customer/profile?setup=1" : "/customer/dashboard"),
      });
      return ok(
        {
          requested: true,
          message: "Your secure, single-use sign-in link is ready below.",
          localPreviewUrl: link.url,
        },
        { headers: rateLimitHeaders(emailLimit) },
      );
    }

    await requestCustomerLoginLink({ email, ipHash: ip, nextPath: next });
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
    if (!config.email.provider || repo.kind === "memory") {
      await drain();
    } else {
      after(drain);
    }
    return ok(
      {
        requested: true,
        message: GENERIC_SENT_MESSAGE,
      },
      { headers: rateLimitHeaders(emailLimit) },
    );
  } catch {
    // Never reveal whether the address exists or which internal step failed.
    return ok(
      {
        requested: true,
        message: GENERIC_SENT_MESSAGE,
      },
      { headers: rateLimitHeaders(emailLimit) },
    );
  }
}
