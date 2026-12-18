import { assistantQuerySchema } from "@/domain/brief";
import { config } from "@/lib/config";
import { answerQuestion } from "@/lib/assistant";
import { getRepo } from "@/lib/repo-index";
import { fail, ipHash, ok, sameOrigin } from "@/lib/http";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";

export async function POST(request: Request): Promise<Response> {
  if (!config.flags.assistant) {
    return fail(request, 503, "ASSISTANT_DISABLED", "The assistant is not available. Please start a sourcing brief.");
  }
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin requests are not allowed.");

  const ip = ipHash(request) ?? "unknown";
  const limit = rateLimit(`assistant:${ip}`, 30, 60 * 60 * 1000);
  if (!limit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many questions from this connection. Please try again later.");
  }

  const parsed = assistantQuerySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Ask a question of at least three characters.", {
      fields: Object.fromEntries(parsed.error.issues.map((i) => [i.path.join(".") || "_", i.message])),
    });
  }

  try {
    const repo = await getRepo();
    const reply = await answerQuestion({
      repo,
      question: parsed.data.question,
      sessionId: parsed.data.sessionId,
      source: parsed.data.source,
      category: parsed.data.category,
      categorySlug: parsed.data.categorySlug,
      ipHash: ip,
    });
    return ok(reply, { headers: rateLimitHeaders(limit) });
  } catch (error) {
    console.error("assistant.failed", error instanceof Error ? error.message : error);
    return fail(request, 503, "ASSISTANT_UNAVAILABLE", "The assistant is unavailable right now. You can still start a sourcing brief.");
  }
}
