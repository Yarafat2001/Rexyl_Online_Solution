import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRepository } from "@/lib/repo-memory";
import { processOutbox } from "@/lib/outbox";
import type { NewBriefInput } from "@/lib/repo";

const payload: NewBriefInput = {
  company: { name: "Outbox Buyer", website: "outbox-buyer.example", countryCode: "GB" },
  contact: { fullName: "Outbox Buyer", email: "buyer@outbox-buyer.example" },
  requirements: {
    category: "WOVEN",
    quantityBand: "5000_10000",
    destinationCountry: "GB",
    timeline: "STANDARD",
    fabricSourcing: "BUYER",
    techPackReady: true,
    sampleRequired: true,
    notes: "An outbox fixture requirement with all core fields present.",
  },
};

async function submitted(repo: MemoryRepository) {
  const draft = await repo.createDraft(payload);
  await repo.recordConsent({ briefId: draft.id, type: "PRIVACY", textVersion: "2026-01", granted: true });
  return repo.submitBrief(draft.id, {});
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("outbox dispatcher", () => {
  it("delivers the acknowledgment and records it as a sent message", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const repo = new MemoryRepository();
    const brief = await submitted(repo);

    const result = await processOutbox(repo, { workerId: "test-worker" });
    expect(result.claimed).toBe(2);
    expect(result.completed).toBe(2);
    expect(result.failed).toBe(0);

    const messages = await repo.listMessages(brief.id);
    const acknowledgment = messages.find(
      (message) => message.direction === "OUTBOUND" && message.subject?.startsWith("Brief received"),
    );
    expect(acknowledgment).toMatchObject({ deliveryStatus: "SENT", authorType: "SYSTEM" });
    expect(acknowledgment?.bodyText).toContain(brief.reference);

    const again = await processOutbox(repo, { workerId: "test-worker" });
    expect(again.claimed).toBe(0);
  });

  it("marks a queued desk reply sent after delivery", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    const message = await repo.addMessage({
      briefId: brief.id,
      direction: "OUTBOUND",
      authorType: "STAFF",
      subject: "Re: your brief",
      bodyText: "Here is the written answer you asked for.",
      deliveryStatus: "QUEUED",
    });
    await repo.enqueue({
      eventType: "email.brief_reply",
      aggregateType: "BRIEF",
      aggregateId: brief.id,
      payload: {
        briefId: brief.id,
        messageId: message.id,
        to: brief.contactEmail,
        subject: message.subject,
        body: message.bodyText,
      },
      dedupeKey: `reply:${message.id}`,
    });

    const result = await processOutbox(repo, { workerId: "test-worker", limit: 10 });
    expect(result.completed).toBeGreaterThanOrEqual(1);
    const messages = await repo.listMessages(brief.id);
    expect(messages.find((entry) => entry.id === message.id)).toMatchObject({ deliveryStatus: "SENT" });
  });

  it("marks a queued reply failed when the recipient is invalid", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    const message = await repo.addMessage({
      briefId: brief.id,
      direction: "OUTBOUND",
      authorType: "STAFF",
      subject: "Re: broken",
      bodyText: "This reply has no usable recipient.",
      deliveryStatus: "QUEUED",
    });
    await repo.enqueue({
      eventType: "email.brief_reply",
      aggregateType: "BRIEF",
      aggregateId: brief.id,
      payload: { briefId: brief.id, messageId: message.id, to: "not-an-email", subject: "Re: broken", body: "Body" },
      dedupeKey: `reply-broken:${message.id}`,
    });

    const result = await processOutbox(repo, { workerId: "test-worker", limit: 10 });
    expect(result.failed).toBeGreaterThanOrEqual(1);
    const messages = await repo.listMessages(brief.id);
    expect(messages.find((entry) => entry.id === message.id)).toMatchObject({ deliveryStatus: "FAILED" });
  });
});
