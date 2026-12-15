import { buyerView, resolveBriefToken } from "@/lib/brief-access";
import { fail, ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  const resolved = await resolveBriefToken(token);
  if (!resolved) return fail(request, 404, "BRIEF_NOT_FOUND", "This brief link is invalid or has expired.");

  const [events, messages] = await Promise.all([
    resolved.repo.listStageEvents(resolved.brief.id),
    resolved.repo.listMessages(resolved.brief.id),
  ]);

  // Buyers see stage changes and their own correspondence. Internal notes live in
  // `activities` and are never returned here.
  return ok({
    buyer: buyerView(resolved.brief),
    timeline: events
      .map((event) => ({
        toStage: event.toStage,
        actorType: event.actorType,
        reason: event.actorType === "BUYER" ? event.reason : null,
        at: event.createdAt,
      }))
      .reverse(),
    messages: messages
      .filter((message) => message.direction !== "INTERNAL")
      .map((message) => ({
        direction: message.direction,
        subject: message.subject,
        bodyText: message.bodyText,
        sentAt: message.sentAt,
        createdAt: message.createdAt,
      })),
  });
}
