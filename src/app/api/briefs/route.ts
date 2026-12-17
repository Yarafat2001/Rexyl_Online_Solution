import { draftCreateSchema } from "@/domain/brief";
import { getRepo } from "@/lib/repo-index";
import { signBriefToken } from "@/lib/auth";
import { buyerBriefPayload } from "@/lib/brief-access";
import { enrollCustomerForBrief } from "@/lib/customer-enrollment";
import { created, fail, fieldErrors, ipHash, ok, requestId } from "@/lib/http";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { sha256 } from "@/lib/crypto";

export async function POST(request: Request): Promise<Response> {
  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`brief:create:${ip}`, 12, 60 * 60 * 1000);
  if (!limit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many briefs from this connection. Please try again later.", undefined);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return fail(request, 400, "INVALID_BODY", "The request body could not be read.");
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(request, 400, "INVALID_JSON", "The request body must be valid JSON.");
  }

  const parsed = draftCreateSchema.safeParse(json);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some fields need attention.", fieldErrors(parsed.error.issues));
  }

  const repo = await getRepo();
  const idempotencyKey = request.headers.get("idempotency-key");
  if (idempotencyKey) {
    const existing = await repo.getIdempotency("brief.create", idempotencyKey);
    const hash = sha256(raw);
    if (existing) {
      if (existing.requestHash !== hash) {
        return fail(request, 422, "IDEMPOTENCY_MISMATCH", "This idempotency key was used with a different request body.");
      }
      const stored = existing.responseBody as { token?: string; briefId?: string } | null;
      if (stored?.token && stored.briefId) {
        const brief = await repo.getBrief(stored.briefId);
        if (brief) {
          return ok({ token: stored.token, brief: buyerBriefPayload(brief) }, { status: existing.responseStatus ?? 201, headers: rateLimitHeaders(limit) });
        }
      }
    }
  }

  try {
    const brief = await repo.createDraft({
      contact: parsed.data.contact,
      company: parsed.data.company,
      requirements: parsed.data.requirements,
      marketingConsent: parsed.data.marketingConsent,
      source: parsed.data.source,
      ipHash: ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    const token = await signBriefToken(brief.id);
    await enrollCustomerForBrief(repo, brief, { ipHash: ip, source: parsed.data.source ?? "website" });
    await repo.audit({
      actorType: "buyer",
      action: "brief.created",
      entityType: "BRIEF",
      entityId: brief.id,
      after: { reference: brief.reference, stage: brief.stage },
      requestId: requestId(request),
      ipHash: ip,
    });
    if (idempotencyKey) {
      await repo.putIdempotency({
        scope: "brief.create",
        key: idempotencyKey,
        requestHash: sha256(raw),
        responseStatus: 201,
        responseBody: { token, briefId: brief.id },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
    }
    return created({ token, brief: buyerBriefPayload(brief) }, `/status/${token}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The brief could not be created.";
    return fail(request, 500, "BRIEF_CREATE_FAILED", message);
  }
}
