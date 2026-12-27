import { config } from "@/lib/config";
import { acknowledgmentEmail, customerMagicLinkEmail, needsInfoEmail, sendEmail, staffInvitationEmail } from "@/lib/email";
import type { OutboxEvent, Repository } from "@/lib/repo";

/**
 * Outbox dispatcher.
 *
 * Everything user-visible that must survive a failed provider call — an
 * acknowledgment, a needs-information note, a desk reply — is written to the
 * outbox in the same transaction as the business change. This module is the
 * only consumer. It is used by the standalone worker in production and by the
 * request path (`after()`) for the in-memory demo, where a second process
 * cannot see the web process's outbox.
 *
 * Delivery is at-least-once. Handlers are written to be safe on retry:
 *   • the message row is created before the email is sent and reused by a
 *     subject match on retry, so the desk does not accumulate duplicates;
 *   • notification inserts are deduplicated by the repository.
 */

export type OutboxProcessResult = {
  claimed: number;
  completed: number;
  failed: number;
  ignored: number;
};

function payloadString(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key];
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function log(level: "info" | "warn" | "error", message: string, extra: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, msg: message, at: new Date().toISOString(), ...extra });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** Deliver one event. Returns false when the event type is intentionally ignored. */
async function handleEvent(repo: Repository, event: OutboxEvent): Promise<boolean> {
  const payload = event.payload ?? {};

  switch (event.eventType) {
    case "email.brief_acknowledgment": {
      const briefId = payloadString(payload, "briefId") ?? event.aggregateId ?? undefined;
      if (!briefId) throw new Error("Acknowledgment event has no brief id.");
      const brief = await repo.getBrief(briefId);
      if (!brief) {
        log("warn", "outbox.brief_missing", { eventId: event.id, briefId });
        return false;
      }
      const to = payloadString(payload, "to") ?? brief.contactEmail ?? undefined;
      if (!to) throw new Error(`Brief ${brief.reference} has no buyer email address.`);

      const template = acknowledgmentEmail({
        reference: brief.reference,
        buyerName: brief.contactName?.split(" ")[0] ?? "there",
        appUrl: payloadString(payload, "appUrl") ?? config.appUrl,
        token: payloadString(payload, "token"),
        portalUrl: payloadString(payload, "portalUrl"),
        portalPending: payload.portalPending === true,
      });
      const existing = (await repo.listMessages(briefId)).find(
        (message) => message.direction === "OUTBOUND" && message.subject === template.subject,
      );
      const messageId =
        existing?.id ??
        (
          await repo.addMessage({
            briefId,
            direction: "OUTBOUND",
            channel: "EMAIL",
            authorType: "SYSTEM",
            subject: template.subject,
            bodyText: template.text,
            deliveryStatus: "QUEUED",
          })
        ).id;

      await sendEmail({ ...template, to });
      await repo.markMessageStatus(messageId, "SENT");
      return true;
    }

    case "email.brief_needs_info": {
      const briefId = payloadString(payload, "briefId") ?? event.aggregateId ?? undefined;
      if (!briefId) throw new Error("Needs-information event has no brief id.");
      const brief = await repo.getBrief(briefId);
      if (!brief) {
        log("warn", "outbox.brief_missing", { eventId: event.id, briefId });
        return false;
      }
      const to = payloadString(payload, "to") ?? brief.contactEmail ?? undefined;
      if (!to) throw new Error(`Brief ${brief.reference} has no buyer email address.`);

      const template = needsInfoEmail({
        reference: brief.reference,
        buyerName: brief.contactName?.split(" ")[0] ?? "there",
        reason: payloadString(payload, "reason") ?? "We need a little more information before we can continue.",
        appUrl: config.appUrl,
      });
      const existing = (await repo.listMessages(briefId)).find(
        (message) => message.direction === "OUTBOUND" && message.subject === template.subject,
      );
      const messageId =
        existing?.id ??
        (
          await repo.addMessage({
            briefId,
            direction: "OUTBOUND",
            channel: "EMAIL",
            authorType: "SYSTEM",
            subject: template.subject,
            bodyText: template.text,
            deliveryStatus: "QUEUED",
          })
        ).id;

      await sendEmail({ ...template, to });
      await repo.markMessageStatus(messageId, "SENT");
      return true;
    }

    case "email.brief_reply": {
      const briefId = payloadString(payload, "briefId") ?? event.aggregateId ?? undefined;
      const to = payloadString(payload, "to");
      const subject = payloadString(payload, "subject");
      const body = payloadString(payload, "body");
      if (!briefId || !to || !subject || !body) {
        throw new Error("Reply event is missing the recipient, subject or body.");
      }
      const messageId = payloadString(payload, "messageId");
      try {
        await sendEmail({ to, subject, text: body, replyTo: config.email.from });
      } catch (error) {
        if (messageId) await repo.markMessageStatus(messageId, "FAILED");
        throw error;
      }
      if (messageId) await repo.markMessageStatus(messageId, "SENT");
      return true;
    }

    case "email.customer_magic_link": {
      const to = payloadString(payload, "to");
      const url = payloadString(payload, "url");
      const name = payloadString(payload, "name") ?? "there";
      const purpose = payloadString(payload, "purpose") ?? "LOGIN";
      if (!to || !url) throw new Error("Customer magic-link event is missing the recipient or URL.");
      const template = customerMagicLinkEmail({
        name,
        url,
        expiresAt: payloadString(payload, "expiresAt"),
        isVerification: purpose === "VERIFY_EMAIL",
      });
      await sendEmail({ ...template, to });
      const customerId = payloadString(payload, "customerUserId");
      if (customerId) {
        await repo.audit({
          actorType: "system",
          action: "customer.magic_link_sent",
          entityType: "CUSTOMER",
          entityId: customerId,
          after: { purpose, expiresAt: payloadString(payload, "expiresAt") ?? null },
        });
      }
      return true;
    }

    case "email.staff_invitation": {
      const to = payloadString(payload, "to");
      const url = payloadString(payload, "url");
      const expiresAt = payloadString(payload, "expiresAt");
      if (!to || !url || !expiresAt) throw new Error("Staff invitation event is missing recipient, URL or expiry.");
      const template = staffInvitationEmail({
        name: payloadString(payload, "name") ?? "there",
        role: payloadString(payload, "role") ?? "staff",
        inviterName: payloadString(payload, "inviterName"),
        url,
        expiresAt,
      });
      await sendEmail({ ...template, to });
      const invitationId = payloadString(payload, "invitationId");
      if (invitationId) {
        await repo.audit({
          actorType: "system",
          action: "staff.invitation_sent",
          entityType: "INVITATION",
          entityId: invitationId,
          after: { to, role: payloadString(payload, "role") ?? null },
        });
      }
      return true;
    }

    case "notification.staff_new_brief": {
      const briefId = payloadString(payload, "briefId") ?? event.aggregateId ?? undefined;
      const staffUserId = payloadString(payload, "staffUserId");
      if (!briefId || !staffUserId) return false;
      const brief = await repo.getBrief(briefId);
      if (!brief) return false;
      await repo.createNotification({
        staffUserId,
        type: "BRIEF_NEW",
        title: `New brief ${brief.reference}`,
        body: `${brief.contactName ?? "A buyer"} at ${brief.companyName ?? "a company"} submitted a requirement.`,
        entityType: "BRIEF",
        entityId: briefId,
        actionUrl: `/admin/briefs/${briefId}`,
        dedupeKey: `brief-new:${briefId}`,
      });
      return true;
    }

    default:
      log("warn", "outbox.unknown_event", { eventId: event.id, eventType: event.eventType });
      return false;
  }
}

/**
 * Claim and process a batch. Safe to call concurrently: the adapters claim
 * atomically, so two workers never handle the same event.
 */
export async function processOutbox(
  repo: Repository,
  options: { limit?: number; workerId?: string } = {},
): Promise<OutboxProcessResult> {
  const limit = Math.max(1, Math.min(100, options.limit ?? 20));
  const workerId = options.workerId ?? `worker-${process.pid}`;
  const events = await repo.claimOutbox(limit, workerId);
  const result: OutboxProcessResult = { claimed: events.length, completed: 0, failed: 0, ignored: 0 };

  for (const event of events) {
    try {
      const handled = await handleEvent(repo, event);
      await repo.completeOutbox(event.id);
      result.completed += 1;
      if (!handled) result.ignored += 1;
    } catch (error) {
      result.failed += 1;
      const message = error instanceof Error ? error.message : String(error);
      await repo.failOutbox(event.id, message);
      log("error", "outbox.event_failed", {
        eventId: event.id,
        eventType: event.eventType,
        attempt: event.attempts,
        maxAttempts: event.maxAttempts,
        error: message,
      });
    }
  }

  return result;
}
