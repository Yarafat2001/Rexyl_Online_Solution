import { analyticsEventSchema } from "@/domain/brief";
import { getRepo } from "@/lib/repo-index";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) {
    return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin requests are not allowed.");
  }

  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`events:${ip}`, 180, 60 * 60 * 1000);
  if (!limit.allowed) {
    return ok({ recorded: false });
  }

  const parsed = analyticsEventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Invalid analytics event.");
  }

  try {
    const repo = await getRepo();
    await repo.audit({
      actorType: "buyer",
      action: `analytics.${parsed.data.event}`,
      entityType: "ANALYTICS",
      after: {
        path: parsed.data.path ?? null,
        category: parsed.data.category ?? null,
        source: parsed.data.source ?? null,
      },
      ipHash: ip,
    });
    return ok({ recorded: true });
  } catch {
    return ok({ recorded: false });
  }
}
