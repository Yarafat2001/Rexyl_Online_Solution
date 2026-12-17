import { draftPatchSchema } from "@/domain/brief";
import { resolveBriefToken, buyerView, buyerBriefPayload } from "@/lib/brief-access";
import { fail, ok, readJson, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  const resolved = await resolveBriefToken(token);
  if (!resolved) return fail(_request, 404, "BRIEF_NOT_FOUND", "This brief link is invalid or has expired.");
  return ok({ brief: buyerBriefPayload(resolved.brief), buyer: buyerView(resolved.brief) });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  const limit = rateLimit(`brief:patch:${tokenKey(request)}`, 120, 60 * 60 * 1000);
  if (!limit.allowed) return fail(request, 429, "RATE_LIMITED", "Too many saves. Please wait a moment and retry.");

  const { token } = await params;
  const resolved = await resolveBriefToken(token);
  if (!resolved) return fail(request, 404, "BRIEF_NOT_FOUND", "This brief link is invalid or has expired.");
  const { brief, repo } = resolved;
  if (brief.stage !== "DRAFT") {
    return fail(request, 409, "NOT_A_DRAFT", "This brief has been submitted and can no longer be edited.");
  }

  const parsed = draftPatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some fields need attention.", {
      fields: Object.fromEntries(
        parsed.error.issues.map((issue) => [issue.path.join(".") || "_", issue.message]),
      ),
    });
  }

  const ifMatch = request.headers.get("if-match");
  if (ifMatch && ifMatch.replace(/"/g, "") !== String(brief.version)) {
    return fail(request, 409, "VERSION_CONFLICT", "This draft was changed in another tab. Reload before saving.");
  }

  try {
    const updated = await repo.updateDraft(brief.id, {
      requirements: parsed.data.requirements,
      company: parsed.data.company,
      contact: parsed.data.contact,
    });
    await repo.audit({
      actorType: "buyer",
      action: "brief.draft_saved",
      entityType: "BRIEF",
      entityId: brief.id,
      after: { version: updated.version, completeness: updated.completenessScore },
    });
    return ok({ brief: buyerBriefPayload(updated), buyer: buyerView(updated) }, { headers: { etag: `"${updated.version}"` } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The draft could not be saved.";
    return fail(request, 422, "DRAFT_SAVE_FAILED", message);
  }
}

function tokenKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
