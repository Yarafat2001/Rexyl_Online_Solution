import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRepository } from "@/lib/repo-memory";
import { ensureSeedStaffAccount } from "@/lib/seed-staff";
import type { NewBriefInput } from "@/lib/repo";

const payload: NewBriefInput = {
  company: { name: "Test Buyer AB", website: "test-buyer.example", countryCode: "SE" },
  contact: { fullName: "Test Buyer", email: "buyer@test-buyer.example", roleTitle: "Sourcing Manager" },
  requirements: {
    category: "KNITS",
    quantityBand: "1000_5000",
    destinationCountry: "SE",
    timeline: "STANDARD",
    fabricSourcing: "REXYL",
    techPackReady: true,
    sampleRequired: true,
    notes: "A complete test requirement used to exercise the repository contract.",
  },
  source: "Test",
};

async function submitted(repo: MemoryRepository) {
  const draft = await repo.createDraft(payload);
  await repo.recordConsent({ briefId: draft.id, type: "PRIVACY", textVersion: "2026-01", granted: true });
  return repo.submitBrief(draft.id, {});
}

afterEach(() => {
  vi.useRealTimers();
});

describe("memory repository", () => {
  it("seeds a working desk", async () => {
    const repo = new MemoryRepository();
    await repo.init();
    const staff = await repo.listStaff();
    expect(staff.length).toBeGreaterThanOrEqual(2);
    expect(await repo.findStaffByEmail("admin@rexyl.net")).toMatchObject({ role: "ADMIN" });
    expect((await repo.listBriefs({ limit: 100 })).total).toBeGreaterThan(0);
    expect((await repo.listApprovedSources()).length).toBeGreaterThan(0);
  });

  it("reuses existing staff during seeding without replacing credentials", async () => {
    const repo = new MemoryRepository();
    const original = await repo.findStaffByEmail("md@rexyl.net");
    const originalHash = await repo.getStaffPasswordHash("md@rexyl.net");

    const ensured = await ensureSeedStaffAccount(repo, {
      email: "MD@rexyl.net",
      fullName: "Replacement name",
      role: "ADMIN",
      passwordHash: "replacement-hash",
    });

    expect(ensured).toMatchObject({ id: original?.id, role: "MD" });
    expect(await repo.getStaffPasswordHash("md@rexyl.net")).toBe(originalHash);
  });

  it("resets existing seeded staff credentials only when explicitly requested", async () => {
    const repo = new MemoryRepository();
    const staff = await repo.findStaffByEmail("admin@rexyl.net");
    const originalHash = await repo.getStaffPasswordHash("admin@rexyl.net");
    await repo.createSession({
      tokenHash: "old-session",
      staffUserId: staff!.id,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    await ensureSeedStaffAccount(
      repo,
      { email: staff!.email, fullName: staff!.fullName, role: staff!.role, passwordHash: "replacement-hash" },
      { resetExistingPassword: true },
    );

    expect(await repo.getStaffPasswordHash(staff!.email)).not.toBe(originalHash);
    expect(await repo.getStaffPasswordHash(staff!.email)).toBe("replacement-hash");
    expect(await repo.getSession("old-session")).toBeNull();
  });

  it("counts only overdue open tasks assigned to the requested staff member", async () => {
    const repo = new MemoryRepository();
    const coordinator = await repo.findStaffByEmail("admin@rexyl.net");
    const lead = await repo.findStaffByEmail("md@rexyl.net");
    const dueAt = new Date(Date.now() - 60_000).toISOString();
    const before = await repo.countOverdueTasks(coordinator!.id);

    await repo.createTask({
      title: "Overdue coordinator task",
      createdBy: coordinator!.id,
      assigneeId: coordinator!.id,
      dueAt,
    });
    const completed = await repo.createTask({
      title: "Completed coordinator task",
      createdBy: coordinator!.id,
      assigneeId: coordinator!.id,
      dueAt,
    });
    await repo.updateTask(completed.id, { status: "DONE" });
    await repo.createTask({
      title: "Overdue lead task",
      createdBy: lead!.id,
      assigneeId: lead!.id,
      dueAt,
    });

    expect(await repo.countOverdueTasks(coordinator!.id)).toBe(before + 1);
  });

  it("refuses submission without privacy consent", async () => {
    const repo = new MemoryRepository();
    const draft = await repo.createDraft(payload);
    await expect(repo.submitBrief(draft.id, {})).rejects.toThrow(/consent/i);
  });

  it("submits a complete draft and records the event, notification and outbox", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);

    expect(brief.stage).toBe("SUBMITTED");
    expect(brief.commercialStage).toBe("NEW");
    expect(brief.submittedAt).toBeTruthy();
    expect(brief.slaDueAt).toBeTruthy();
    expect(brief.completenessScore).toBe(100);

    const events = await repo.listStageEvents(brief.id);
    expect(events[0]).toMatchObject({ fromStage: "DRAFT", toStage: "SUBMITTED", actorType: "BUYER" });

    const coordinator = await repo.findStaffByEmail("admin@rexyl.net");
    const notifications = await repo.listNotifications(coordinator!.id);
    expect(notifications.some((n) => n.type === "BRIEF_NEW")).toBe(true);

    const claimed = await repo.claimOutbox(10, "test");
    expect(claimed.map((event) => event.eventType)).toContain("email.brief_acknowledgment");
  });

  it("rejects a second submission", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    await expect(repo.submitBrief(brief.id, {})).rejects.toThrow(/already been submitted/i);
  });

  it("moves a brief through review with a named owner and survives guards", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    const lead = await repo.findStaffByEmail("md@rexyl.net");

    await repo.assignBrief({ id: brief.id, ownerId: lead!.id, actorId: lead!.id, reason: "Test assignment." });
    await repo.transitionBrief({ id: brief.id, to: "TRIAGE", actorType: "staff", actorId: lead!.id, reason: "Completeness checked." });

    await expect(
      repo.transitionBrief({
        id: brief.id,
        to: "QUALIFIED",
        actorType: "staff",
        actorId: lead!.id,
        reason: "Skipping review.",
      }),
    ).rejects.toThrow(/Cannot move/);

    const reviewed = await repo.transitionBrief({
      id: brief.id,
      to: "UNDER_REVIEW",
      actorType: "staff",
      actorId: lead!.id,
      reason: "Queued for qualification.",
    });
    expect(reviewed.slaDueAt).toBeTruthy();

    const qualified = await repo.transitionBrief({
      id: brief.id,
      to: "QUALIFIED",
      actorType: "staff",
      actorId: lead!.id,
      reason: "Capability confirmed.",
      extras: { decision: "PROCEED", estimatedValue: 44_000 },
    });
    expect(qualified.stage).toBe("QUALIFIED");
    expect(qualified.commercialStage).toBe("QUALIFIED");
    expect(qualified.estimatedValue).toBe(44_000);

    const pipeline = await repo.pipeline();
    const row = pipeline.find((entry) => entry.code === "QUALIFIED");
    expect(row?.briefCount).toBeGreaterThanOrEqual(1);
    expect(row?.weightedValue).toBeGreaterThan(0);
  });

  it("requires a decline reason category", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    const lead = await repo.findStaffByEmail("md@rexyl.net");
    await repo.assignBrief({ id: brief.id, ownerId: lead!.id, actorId: lead!.id, reason: "Test assignment." });
    await repo.transitionBrief({ id: brief.id, to: "TRIAGE", actorType: "staff", actorId: lead!.id, reason: "Completeness checked." });
    await repo.transitionBrief({ id: brief.id, to: "UNDER_REVIEW", actorType: "staff", actorId: lead!.id, reason: "Queued for review." });

    await expect(
      repo.transitionBrief({
        id: brief.id,
        to: "DECLINED",
        actorType: "staff",
        actorId: lead!.id,
        reason: "Not a fit.",
        extras: { decision: "DECLINE" },
      }),
    ).rejects.toThrow(/decline reason/i);

    const declined = await repo.transitionBrief({
      id: brief.id,
      to: "DECLINED",
      actorType: "staff",
      actorId: lead!.id,
      reason: "Outside our capability.",
      extras: { decision: "DECLINE", declineReason: "CAPABILITY_MISMATCH" },
    });
    expect(declined.stage).toBe("DECLINED");
    expect(declined.declineReason).toBe("CAPABILITY_MISMATCH");
    expect(declined.closedAt).toBeTruthy();
    expect(declined.slaDueAt).toBeNull();
  });

  it("lets a buyer withdraw and refuses a second withdrawal", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    const withdrawn = await repo.transitionBrief({
      id: brief.id,
      to: "WITHDRAWN",
      actorType: "buyer",
      reason: "Buyer withdrew.",
    });
    expect(withdrawn.stage).toBe("WITHDRAWN");
    await expect(
      repo.transitionBrief({ id: brief.id, to: "WITHDRAWN", actorType: "buyer", reason: "Again." }),
    ).rejects.toThrow(/Cannot move/);
  });

  it("stores messages and updates their delivery status", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    const message = await repo.addMessage({
      briefId: brief.id,
      direction: "OUTBOUND",
      authorType: "STAFF",
      subject: "A reply",
      bodyText: "A written reply to the buyer.",
    });
    expect(message.deliveryStatus).toBe("QUEUED");
    await repo.markMessageStatus(message.id, "SENT");
    const messages = await repo.listMessages(brief.id);
    expect(messages.find((m) => m.id === message.id)).toMatchObject({ deliveryStatus: "SENT" });
    expect(messages.find((m) => m.id === message.id)?.sentAt).toBeTruthy();
  });

  it("deduplicates consent and notifications", async () => {
    const repo = new MemoryRepository();
    const brief = await submitted(repo);
    await repo.recordConsent({ briefId: brief.id, type: "PRIVACY", textVersion: "2026-01", granted: true });
    const staff = await repo.findStaffByEmail("admin@rexyl.net");
    await repo.createNotification({
      staffUserId: staff!.id,
      type: "BRIEF_NEW",
      title: "Duplicate",
      dedupeKey: `brief-new:${brief.id}`,
    });
    const notifications = await repo.listNotifications(staff!.id);
    expect(notifications.filter((n) => n.title === "Duplicate")).toHaveLength(0);
  });

  it("idempotency records expire", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T06:00:00.000Z"));
    const repo = new MemoryRepository();
    await repo.putIdempotency({
      scope: "briefs.create",
      key: "abc",
      requestHash: "hash",
      responseStatus: 201,
      responseBody: { ok: true },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(await repo.getIdempotency("briefs.create", "abc")).toMatchObject({ responseStatus: 201 });
    vi.advanceTimersByTime(61_000);
    expect(await repo.getIdempotency("briefs.create", "abc")).toBeNull();
  });

  it("dead-letters an event after the fifth failed attempt", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T06:00:00.000Z"));
    const repo = new MemoryRepository();
    await repo.enqueue({
      eventType: "test.failure",
      payload: { n: 1 },
      dedupeKey: "failure-1",
      aggregateType: "TEST",
    });

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const claimed = await repo.claimOutbox(1, "test");
      expect(claimed, `attempt ${attempt}`).toHaveLength(1);
      await repo.failOutbox(claimed[0]!.id, "Provider unavailable");
      vi.advanceTimersByTime(400_000);
    }

    const after = await repo.claimOutbox(10, "test");
    expect(after).toHaveLength(0);
  });

  it("revises brief requirements with version history, updates contacts, and aggregates analytics", async () => {
    const repo = new MemoryRepository();
    await repo.init();
    const brief = await submitted(repo);
    const coordinator = await repo.findStaffByEmail("admin@rexyl.net");

    const revised = await repo.updateBriefRequirements({
      id: brief.id,
      actorId: coordinator!.id,
      requirements: {
        ...brief.requirements,
        quantityBand: "5000_10000",
        buyerType: "APPAREL_BRAND",
      },
      changeReason: "Buyer confirmed higher volume on call.",
    });
    expect(revised.version).toBeGreaterThan(brief.version);
    expect(revised.requirements.quantityBand).toBe("5000_10000");
    expect(revised.requirements.buyerType).toBe("APPAREL_BRAND");

    const versions = await repo.listBriefVersions(brief.id);
    expect(versions.length).toBeGreaterThanOrEqual(2);

    const contacts = await repo.listContacts();
    const firstContact = contacts[0]!;
    const updatedContact = await repo.updateContact(firstContact.id, {
      roleTitle: "Head of Sourcing",
      isPrimary: true,
    });
    expect(updatedContact.roleTitle).toBe("Head of Sourcing");

    await repo.audit({
      actorType: "buyer",
      action: "analytics.page_view",
      entityType: "SITE",
      after: { path: "/" },
    });
    const summary = await repo.getAnalyticsSummary();
    expect(summary.pageViews).toBeGreaterThanOrEqual(1);
  });

  it("manages staff users with role updates and self-deactivation protection", async () => {
    const repo = new MemoryRepository();
    await repo.init();
    const allStaff = await repo.listAllStaff();
    expect(allStaff.length).toBeGreaterThanOrEqual(2);

    const coordinator = allStaff.find((s) => s.email === "admin@rexyl.net")!;
    const updated = await repo.updateStaffUser({
      id: coordinator.id,
      actorId: "staff-md-1",
      role: "MD",
      isActive: true,
    });
    expect(updated.role).toBe("MD");
    expect(updated.isActive).toBe(true);

    // Self-deactivation protection
    await expect(
      repo.updateStaffUser({
        id: coordinator.id,
        actorId: coordinator.id,
        isActive: false,
      }),
    ).rejects.toThrow(/cannot deactivate your own/i);
  });

  it("creates and approves KB sources with version auto-increment and retirement", async () => {
    const repo = new MemoryRepository();
    await repo.init();

    const created = await repo.saveKbSource({
      actorId: "staff-md-1",
      slug: "kb-packaging-fsc",
      title: "Sustainable Packaging Protocols",
      category: "PROCESS",
      body: "All export garments must be packed in FSC-certified kraft paper cartons.",
      status: "APPROVED",
    });
    expect(created.status).toBe("APPROVED");
    expect(created.version).toBe(1);

    // Creating an updated version with the same slug should retire prior versions
    const revised = await repo.saveKbSource({
      actorId: "staff-md-1",
      slug: "kb-packaging-fsc",
      title: "Sustainable Packaging Protocols v2",
      category: "PROCESS",
      body: "Updated: 100% biodegradable polybags are accepted.",
      status: "APPROVED",
    });
    expect(revised.version).toBe(2);

    const allSources = await repo.listAllKbSources();
    const retired = allSources.find((s) => s.id === created.id);
    expect(retired?.status).toBe("RETIRED");
  });

  it("attaches a buyer-message draft to the buyer's existing company without duplicating it", async () => {
    const repo = new MemoryRepository();
    await repo.init();
    const companiesBefore = await repo.listCompanies();
    const existing = companiesBefore[0];
    if (!existing) throw new Error("Expected a seeded company.");

    const draft = await repo.createDraft({
      companyId: existing.id,
      company: { name: "Name that must not replace the company", countryCode: existing.countryCode },
      contact: { fullName: "Portal Buyer", email: "portal-buyer@example.com" },
      requirements: { notes: "We need a first knit programme quote for the spring drop." },
      source: "Buyer portal message",
    });

    expect(draft.companyId).toBe(existing.id);
    expect(draft.companyName).toBe(existing.name);
    expect(draft.stage).toBe("DRAFT");
    expect((await repo.listCompanies()).length).toBe(companiesBefore.length);
  });

  it("records and filters audit logs", async () => {
    const repo = new MemoryRepository();
    await repo.init();

    await repo.audit({
      actorType: "staff",
      actorId: "staff-md-1",
      action: "security.audit_reviewed",
      entityType: "SYSTEM",
      after: { reviewedAt: new Date().toISOString() },
    });

    const logs = await repo.listAuditLogs(10);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.some((log) => log.action === "security.audit_reviewed")).toBe(true);
  });
});
