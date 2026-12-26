import { customerApiContext, companyIds } from "@/lib/customer-api";
import { customerMessageDtos } from "@/lib/customer-data";
import { fail, ok, readJson, sameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

type Body = { briefId?: unknown; subject?: unknown; body?: unknown };

export async function GET(request: Request): Promise<Response> {
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  return ok({ messages: await customerMessageDtos(context.repo, context.auth) });
}

export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return fail(request, 403, "ORIGIN_MISMATCH", "Cross-origin writes are not allowed.");
  const context = await customerApiContext();
  if (!context) return fail(request, 401, "UNAUTHENTICATED", "Sign in to the customer portal to continue.");
  const limit = rateLimit(`customer:message:${context.auth.customer.id}`, 30, 60 * 60 * 1000);
  if (!limit.allowed) {
    return fail(request, 429, "RATE_LIMITED", "Too many messages. Please wait a little and try again.");
  }
  const parsed = await readJson<Body>(request);
  if (!parsed.ok) return parsed.response;
  const briefId = typeof parsed.value.briefId === "string" ? parsed.value.briefId : "";
  const body = typeof parsed.value.body === "string" ? parsed.value.body.trim() : "";
  const subject = typeof parsed.value.subject === "string" ? parsed.value.subject.trim().slice(0, 200) : "";
  if (body.length < 10) return fail(request, 422, "VALIDATION_FAILED", "Write a message of at least ten characters.");
  if (body.length > 8000) return fail(request, 422, "VALIDATION_FAILED", "Keep the message under 8,000 characters.");

  const brief = await context.repo.getBrief(briefId);
  if (!brief || !brief.companyId || !companyIds(context.auth).includes(brief.companyId)) {
    return fail(request, 404, "NOT_FOUND", "Brief not found.");
  }
  const message = await context.repo.addMessage({
    briefId: brief.id,
    direction: "INBOUND",
    channel: "PORTAL",
    authorType: "BUYER",
    authorId: context.auth.customer.id,
    subject: subject || `Portal message — ${brief.reference}`,
    bodyText: body,
    deliveryStatus: "DELIVERED",
  });
  await context.repo.audit({
    actorType: "buyer",
    actorId: context.auth.customer.id,
    action: "customer.message_sent",
    entityType: "BRIEF",
    entityId: brief.id,
    after: { messageId: message.id, channel: "PORTAL" },
  });
  if (brief.ownerId) {
    await context.repo.createNotification({
      staffUserId: brief.ownerId,
      type: "MENTION",
      title: `New portal message on ${brief.reference}`,
      body: body.slice(0, 240),
      entityType: "BRIEF",
      entityId: brief.id,
      actionUrl: `/admin/briefs/${brief.id}`,
      dedupeKey: `portal-message:${message.id}`,
    });
  }
  return ok(
    {
      message: {
        id: message.id,
        briefId: brief.id,
        direction: message.direction,
        channel: message.channel,
        subject: message.subject,
        bodyText: message.bodyText,
        createdAt: message.createdAt,
      },
    },
    { status: 201 },
  );
}
