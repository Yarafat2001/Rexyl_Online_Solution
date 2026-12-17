import { buyerBriefPayload, resolveBriefToken } from "@/lib/brief-access";
import { fail, ok, sameOrigin } from "@/lib/http";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { site } from "@/content/site";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  const { token } = await params;
  const resolved = await resolveBriefToken(token);
  if (!resolved) return fail(request, 404, "BRIEF_NOT_FOUND", "This brief link is invalid or has expired.");

  const limit = rateLimit(`brief:withdraw:${resolved.brief.id}`, 4, 60 * 60 * 1000);
  if (!limit.allowed) {
    return fail(request, 429, "RATE_LIMITED", `This request was already received. Please email ${site.email} or ${site.infoEmail}.`, undefined);
  }

  try {
    const brief = await resolved.repo.transitionBrief({
      id: resolved.brief.id,
      to: "WITHDRAWN",
      actorType: "buyer",
      reason: "Buyer withdrew from the status page.",
    });
    return ok({ brief: buyerBriefPayload(brief) }, { headers: rateLimitHeaders(limit) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The brief could not be withdrawn.";
    return fail(request, 409, "WITHDRAW_FAILED", message);
  }
}
