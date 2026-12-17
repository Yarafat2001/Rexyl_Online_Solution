import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { MemoryRepository } from "@/lib/repo-memory";
import type { CustomerSessionAuth, NewBriefInput, Repository } from "@/lib/repo";
import type { Brief, QuotationContent } from "@/lib/types";
import { randomToken, sha256 } from "@/lib/crypto";
import {
  canApproveBuyerAccess,
  canAssignRole,
  canInviteStaff,
  canMarkInvoicePaid,
  can,
  STAFF_ROLES,
} from "@/domain/permissions";
import {
  customerBriefView,
  customerDocumentView,
  customerInvoiceView,
  customerMessageView,
  customerOrderView,
  customerQuotationView,
  type CustomerBriefDto,
} from "@/domain/customer";
import {
  getCustomerBrief,
  getCustomerDocument,
  getCustomerInvoice,
  getCustomerOrder,
  getCustomerQuotation,
  listCustomerBriefs,
} from "@/lib/customer-data";
import { enrollCustomerForBrief } from "@/lib/customer-enrollment";
import { requestCustomerLoginLink, verifyCustomerMagicLink } from "@/lib/customer-auth";
import { getRepo, resetRepo } from "@/lib/repo-index";

function buyerPayload(suffix: string): NewBriefInput {
  return {
    company: { name: `Acceptance Buyer ${suffix} AB`, website: `acceptance-${suffix}.example`, countryCode: "SE" },
    contact: { fullName: `Acceptance Buyer ${suffix}`, email: `buyer-${suffix}@acceptance.example`, phone: "+46701234567", roleTitle: "Sourcing Manager" },
    requirements: {
      category: "KNITS",
      quantityBand: "1000_5000",
      destinationCountry: "SE",
      timeline: "STANDARD",
      fabricSourcing: "REXYL",
      techPackReady: true,
      sampleRequired: true,
      notes: "Acceptance requirement for the customer portal and governance suite.",
    },
    source: "Acceptance",
  };
}

async function createSubmittedBrief(repo: Repository, suffix: string, ctx: { token?: string; portalUrl?: string } = {}): Promise<Brief> {
  const draft = await repo.createDraft(buyerPayload(suffix));
  await repo.recordConsent({ briefId: draft.id, type: "PRIVACY", textVersion: "2026-01", granted: true });
  return repo.submitBrief(draft.id, ctx);
}

async function customerSession(repo: Repository, input: { email: string; fullName: string; companyId: string }): Promise<{ auth: CustomerSessionAuth; token: string; customerId: string; membershipRole: string }> {
  const enrolled = await repo.ensureCustomerForInquiry(input);
  const token = randomToken(32);
  await repo.createCustomerSession({
    tokenHash: sha256(token),
    customerUserId: enrolled.customer.id,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
  const auth = await repo.getCustomerSession(sha256(token));
  if (!auth) throw new Error("Failed to create customer session for acceptance test.");
  return { auth, token, customerId: enrolled.customer.id, membershipRole: enrolled.membership.role };
}

function quotationContent(total = 1200): QuotationContent {
  return {
    lineItems: [{ description: "Knit polo shirt", quantity: 100, unit: "pcs", unitPrice: total / 100, total }],
    subtotal: total,
    total,
    leadTime: "45 days after sample approval",
    paymentTerms: "30% advance, 70% against BL copy",
    validityDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    incoterms: "FOB Chattogram",
    notes: "Buyer-facing commercial terms",
  };
}

beforeEach(() => {
  resetRepo();
});

describe("Experiment-gated buyer approval workflow", () => {
  const previousFlag = process.env.NEXT_PUBLIC_EXPERIMENT;

  afterEach(() => {
    if (previousFlag === undefined) delete process.env.NEXT_PUBLIC_EXPERIMENT;
    else process.env.NEXT_PUBLIC_EXPERIMENT = previousFlag;
  });

  it("enrolls inquiry buyers as pending approval with their phone and blocks magic links until approved", async () => {
    process.env.NEXT_PUBLIC_EXPERIMENT = "1";
    const repo = await getRepo();
    const submitted = await createSubmittedBrief(repo, "approval");
    const enrolled = await enrollCustomerForBrief(repo, submitted, { source: "acceptance" });
    expect(enrolled?.customer.status).toBe("PENDING_APPROVAL");
    expect(enrolled?.customer.phone).toBe("+46701234567");

    await requestCustomerLoginLink({ email: "buyer-approval@acceptance.example" });
    const blocked = await repo.claimOutbox(50, "pending");
    expect(blocked.some((event) => event.eventType === "email.customer_magic_link")).toBe(false);

    const approved = await repo.setCustomerStatus({ customerUserId: enrolled!.customer.id, status: "APPROVED" });
    expect(approved.status).toBe("APPROVED");
    await requestCustomerLoginLink({ email: "buyer-approval@acceptance.example" });
    const sent = await repo.claimOutbox(50, "approved");
    expect(sent.some((event) => event.eventType === "email.customer_magic_link")).toBe(true);
  });

  it("restricts buyer approval to MD and LEAD staff", () => {
    expect(canApproveBuyerAccess("MD")).toBe(true);
    expect(canApproveBuyerAccess("LEAD")).toBe(true);
    for (const role of ["COORDINATOR", "FINANCE", "VIEWER"] as const) {
      expect(canApproveBuyerAccess(role)).toBe(false);
    }
  });
});

/* ------------------------------------------------------------------ AC-01 */
describe("AC-01 Guest inquiry", () => {
  it("creates customer, company and brief without registration and enqueues a secure confirmation with a portal link", async () => {
    const repo = new MemoryRepository();
    const submitted = await createSubmittedBrief(repo, "ac01", {
      token: "signed-brief-token",
      portalUrl: "https://desk.rexyl.test/customer/auth/verify?token=secure",
    });
    expect(submitted.companyId).toBeTruthy();
    expect(submitted.contactEmail).toBe("buyer-ac01@acceptance.example");

    const enrolled = await enrollCustomerForBrief(repo, submitted, { source: "acceptance" });
    expect(enrolled).not.toBeNull();
    expect(enrolled!.created).toBe(true);
    expect(enrolled!.customer.email).toBe("buyer-ac01@acceptance.example");
    expect(enrolled!.membership).toMatchObject({ companyId: submitted.companyId, role: "COMPANY_ADMIN" });

    const events = await repo.claimOutbox(50, "acceptance");
    const ack = events.find((event) => event.eventType === "email.brief_acknowledgment");
    expect(ack).toBeTruthy();
    expect(ack!.payload).toMatchObject({
      briefId: submitted.id,
      token: "signed-brief-token",
      portalUrl: "https://desk.rexyl.test/customer/auth/verify?token=secure",
    });

    const audits = await repo.listAuditLogs();
    expect(audits.some((entry) => entry.action === "customer.enrolled" && entry.actorId === enrolled!.customer.id)).toBe(true);
  });

  it("sends a short-lived single-use magic link with identical responses for known and unknown emails", async () => {
    const repo = await getRepo();
    const brief = await createSubmittedBrief(repo, "ac01login");
    await repo.ensureCustomerForInquiry({
      email: "buyer-ac01login@acceptance.example",
      fullName: "Acceptance Buyer ac01login",
      companyId: brief.companyId!,
    });

    const known = await requestCustomerLoginLink({ email: "buyer-ac01login@acceptance.example" });
    expect(known).toEqual({ requested: true });
    const events = await repo.claimOutbox(50, "acceptance");
    const magic = events.find((event) => event.eventType === "email.customer_magic_link");
    expect(magic).toBeTruthy();
    const url = new URL(String((magic!.payload as { url: string }).url));
    const token = url.searchParams.get("token");
    expect(token).toBeTruthy();

    // Verification consumes the token once and issues a customer session.
    const verified = await verifyCustomerMagicLink({ token: token! });
    expect(verified).not.toBeNull();
    expect(verified!.customer.email).toBe("buyer-ac01login@acceptance.example");
    expect(await repo.getCustomerSession(sha256(verified!.sessionToken))).not.toBeNull();
    expect(await verifyCustomerMagicLink({ token: token! })).toBeNull();

    // Unknown emails get the same neutral response and no email is queued.
    const before = await repo.claimOutbox(50, "acceptance2");
    const unknown = await requestCustomerLoginLink({ email: "does-not-exist@acceptance.example" });
    expect(unknown).toEqual({ requested: true });
    const after = await repo.claimOutbox(50, "acceptance3");
    expect(after.length).toBe(before.length);
    expect(after.some((event) => event.eventType === "email.customer_magic_link" && event.id !== magic!.id)).toBe(false);
  });
});

/* ------------------------------------------------------------------ AC-02 */
describe("AC-02 No public staff registration", () => {
  it("has no public API route that creates or promotes staff identities", () => {
    const apiRoot = path.resolve(process.cwd(), "src/app/api");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry === "route.ts") files.push(full);
      }
    };
    walk(apiRoot);
    const offenders = files.filter((file) => /(^|\/)(staff|register|invitation|bootstrap)(\/|$)/.test(file.replaceAll("\\", "/")));
    expect(offenders).toEqual([]);
  });

  it("enforces invitation policy and leaves staff creation to MD-only administration", () => {
    expect(canInviteStaff("MD")).toBe(true);
    expect(canInviteStaff("LEAD")).toBe(true);
    for (const role of ["COORDINATOR", "FINANCE", "VIEWER"] as const) {
      expect(canInviteStaff(role)).toBe(false);
      for (const target of STAFF_ROLES) expect(canAssignRole(role, target)).toBe(false);
    }
    for (const role of STAFF_ROLES) {
      expect(can(role, "user.manage")).toBe(role === "MD");
    }
  });

  it("rejects accepting an invitation twice and rejects expired invitations", async () => {
    const repo = new MemoryRepository();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    expect(md).toBeTruthy();

    const token = randomToken(24);
    const invitation = await repo.createStaffInvitation({
      email: "new.coordinator@acceptance.example",
      fullName: "New Coordinator",
      role: "COORDINATOR",
      invitedBy: md!.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    const accepted = await repo.acceptStaffInvitation({ tokenHash: sha256(token), passwordHash: "hash-1" });
    expect(accepted.staff).toMatchObject({ email: "new.coordinator@acceptance.example", role: "COORDINATOR", isActive: true });
    await expect(repo.acceptStaffInvitation({ tokenHash: sha256(token), passwordHash: "hash-1" })).rejects.toThrow(/already been accepted/i);

    const expiredToken = randomToken(24);
    await repo.createStaffInvitation({
      email: "expired@acceptance.example",
      fullName: "Expired Invite",
      role: "VIEWER",
      invitedBy: md!.id,
      tokenHash: sha256(expiredToken),
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    await expect(repo.acceptStaffInvitation({ tokenHash: sha256(expiredToken), passwordHash: "hash-2" })).rejects.toThrow(/expired/i);
    expect(invitation.id).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ AC-03 */
describe("AC-03 First Super Admin bootstrap", () => {
  it("allows a one-time controlled bootstrap only when no active Super Admin exists and disables itself afterwards", async () => {
    const empty = new MemoryRepository({ seed: false });
    const initial = await empty.getBootstrapState();
    expect(initial.enabled).toBe(true);
    expect(initial.hasActiveSuperAdmin).toBe(false);

    const result = await empty.completeBootstrap({
      email: "owner@rexyl.test",
      fullName: "Platform Owner",
      passwordHash: "scrypt-hash",
      actorLabel: "bootstrap-cli",
    });
    expect(result.staff).toMatchObject({ email: "owner@rexyl.test", role: "MD", isActive: true });
    expect(result.state.enabled).toBe(false);
    expect(result.state.hasActiveSuperAdmin).toBe(true);

    await expect(
      empty.completeBootstrap({ email: "second@rexyl.test", fullName: "Second Owner", passwordHash: "hash" }),
    ).rejects.toThrow(/already been completed/i);

    const audits = await empty.listAuditLogs();
    expect(audits.some((entry) => entry.action === "super_admin.bootstrapped" && entry.entityType === "BOOTSTRAP")).toBe(true);
  });

  it("disables bootstrap when a seeded deployment already has an active MD", async () => {
    const repo = new MemoryRepository();
    const state = await repo.getBootstrapState();
    expect(state.enabled).toBe(false);
    expect(state.hasActiveSuperAdmin).toBe(true);
    await expect(
      repo.completeBootstrap({ email: "other-owner@rexyl.test", fullName: "Other Owner", passwordHash: "hash" }),
    ).rejects.toThrow(/active Super Admin already exists/i);
  });
});

/* ------------------------------------------------------------------ AC-04 */
describe("AC-04 Role assignment", () => {
  it("lets Super Admin invite any role and delegated Admin invite only operational roles", () => {
    for (const role of STAFF_ROLES) expect(canAssignRole("MD", role)).toBe(true);
    expect(canAssignRole("LEAD", "MD")).toBe(false);
    for (const role of ["LEAD", "COORDINATOR", "FINANCE", "VIEWER"] as const) {
      expect(canAssignRole("LEAD", role)).toBe(true);
    }
    expect(canAssignRole("COORDINATOR", "COORDINATOR")).toBe(false);
  });

  it("records invitations and creates the account with the invited role on acceptance", async () => {
    const repo = new MemoryRepository();
    const lead = await repo.findStaffByEmail("lead@rexyl.net");
    expect(lead).toBeTruthy();
    const token = randomToken(24);
    const invitation = await repo.createStaffInvitation({
      email: "finance2@acceptance.example",
      fullName: "Second Finance",
      role: "FINANCE",
      invitedBy: lead!.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    expect(invitation.role).toBe("FINANCE");
    await repo.acceptStaffInvitation({ tokenHash: sha256(token), passwordHash: "hash" });
    expect(await repo.findStaffByEmail("finance2@acceptance.example")).toMatchObject({ role: "FINANCE" });
    const audits = await repo.listAuditLogs();
    expect(audits.some((entry) => entry.action === "staff.invited" && entry.entityId === invitation.id)).toBe(true);
    expect(audits.some((entry) => entry.action === "staff.invitation_accepted")).toBe(true);
  });

  it("blocks self-role changes and self-deactivation", async () => {
    const repo = new MemoryRepository();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    const lead = await repo.findStaffByEmail("lead@rexyl.net");
    expect(md && lead).toBeTruthy();
    await expect(repo.updateStaffUser({ id: md!.id, actorId: md!.id, role: "LEAD" })).rejects.toThrow(/own role/i);
    await expect(repo.updateStaffUser({ id: md!.id, actorId: md!.id, isActive: false })).rejects.toThrow(/own active session/i);
    await expect(repo.updateStaffUser({ id: lead!.id, actorId: lead!.id, role: "MD" })).rejects.toThrow(/own role/i);
  });

  it("returns safe invitation DTOs without token hashes", async () => {
    const repo = new MemoryRepository();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    const token = randomToken(24);
    const invitation = await repo.createStaffInvitation({
      email: "safe@acceptance.example",
      fullName: "Safe Invite",
      role: "VIEWER",
      invitedBy: md!.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    expect(JSON.stringify(invitation)).not.toContain(sha256(token));
  });
});

/* ------------------------------------------------------------------ AC-05 */
describe("AC-05 Last Super Admin protection", () => {
  it("blocks disabling or demoting the last active MD", async () => {
    const repo = new MemoryRepository();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    const lead = await repo.findStaffByEmail("lead@rexyl.net");
    expect(md && lead).toBeTruthy();

    await expect(repo.updateStaffUser({ id: md!.id, actorId: lead!.id, isActive: false })).rejects.toThrow(/last active Super Admin/i);
    await expect(repo.updateStaffUser({ id: md!.id, actorId: lead!.id, role: "LEAD" })).rejects.toThrow(/last active Super Admin/i);
    expect(await repo.findStaffByEmail("md@rexyl.net")).toMatchObject({ role: "MD", isActive: true });
  });

  it("allows demoting an MD when another active MD remains", async () => {
    const repo = new MemoryRepository();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    const second = await repo.createStaff({
      email: "second.md@acceptance.example",
      fullName: "Second Owner",
      role: "MD",
      passwordHash: "hash",
    });
    const demoted = await repo.updateStaffUser({ id: md!.id, actorId: second.id, role: "LEAD" });
    expect(demoted.role).toBe("LEAD");
    // Now the second MD is the last active super admin and is protected.
    await expect(repo.updateStaffUser({ id: second.id, actorId: second.id, role: "VIEWER" })).rejects.toThrow();
    const other = await repo.findStaffByEmail("lead@rexyl.net");
    await expect(repo.updateStaffUser({ id: second.id, actorId: other!.id, isActive: false })).rejects.toThrow(/last active Super Admin/i);
  });
});

/* ------------------------------------------------------------------ AC-06 */
describe("AC-06 Session isolation", () => {
  it("keeps staff sessions and customer sessions in separate tables and cookie scopes", async () => {
    const repo = new MemoryRepository();
    const staff = await repo.findStaffByEmail("coordinator@rexyl.net");
    const brief = await createSubmittedBrief(repo, "ac06");
    const { auth } = await customerSession(repo, {
      email: "buyer-ac06@acceptance.example",
      fullName: "Buyer AC06",
      companyId: brief.companyId!,
    });

    const staffToken = randomToken(32);
    await repo.recordStaffLogin({
      tokenHash: sha256(staffToken),
      staffUserId: staff!.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    // A staff token is not a customer session, even though auth.customer exists.
    expect(await repo.getCustomerSession(sha256(staffToken))).toBeNull();

    const customerToken = auth.customer.id; // only to derive a fresh opaque token below
    expect(customerToken).toBeTruthy();
    const freshCustomerToken = randomToken(32);
    await repo.createCustomerSession({
      tokenHash: sha256(freshCustomerToken),
      customerUserId: auth.customer.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    // A customer token never resolves as a staff session.
    expect(await repo.getSession(sha256(freshCustomerToken))).toBeNull();
    expect(await repo.getCustomerSession(sha256(freshCustomerToken))).not.toBeNull();
  });

  it("does not let a staff session confer customer company access", async () => {
    const repo = new MemoryRepository();
    const brief = await createSubmittedBrief(repo, "ac06staff");
    const staff = await repo.findStaffByEmail("coordinator@rexyl.net");
    const auth = await repo.getCustomerSession(sha256(randomToken(32)));
    expect(auth).toBeNull();
    // Staff identity is not a customer membership; customer-data helpers require a customer session.
    const fake = {
      customer: { id: staff!.id, email: staff!.email, fullName: staff!.fullName, phone: null, status: "APPROVED", isActive: true, emailVerifiedAt: null, createdAt: new Date().toISOString() },
      memberships: [],
    } satisfies CustomerSessionAuth;
    expect(await getCustomerBrief(repo, fake, brief.id)).toBeNull();
    expect(await listCustomerBriefs(repo, fake)).toEqual([]);
  });

  it("uses a distinct customer cookie name from the staff session cookie", async () => {
    const customerAuth = await import("@/lib/customer-auth");
    const staffAuth = await import("@/lib/auth");
    expect(customerAuth.CUSTOMER_SESSION_COOKIE).toBe("rexyl_customer_session");
    expect(staffAuth.SESSION_COOKIE).toBe("rexyl_session");
    expect(customerAuth.CUSTOMER_SESSION_COOKIE).not.toBe(staffAuth.SESSION_COOKIE);
  });
});

/* ------------------------------------------------------------------ AC-07 */
describe("AC-07 Customer isolation", () => {
  it("blocks access to another company's brief, quotation, order, invoice and document", async () => {
    const repo = new MemoryRepository();
    const briefA = await createSubmittedBrief(repo, "ac07a");
    const briefB = await createSubmittedBrief(repo, "ac07b");
    const companyA = briefA.companyId!;
    const companyB = briefB.companyId!;
    expect(companyA).not.toBe(companyB);

    const sessionA = await customerSession(repo, {
      email: "buyer-ac07a@acceptance.example",
      fullName: "Buyer A",
      companyId: companyA,
    });
    const sessionB = await customerSession(repo, {
      email: "buyer-ac07b@acceptance.example",
      fullName: "Buyer B",
      companyId: companyB,
    });

    const quoteB = await repo.createQuotation({
      briefId: briefB.id,
      companyId: companyB,
      quotationNumber: "Q-AC07-B",
      currency: "USD",
      createdBy: (await repo.findStaffByEmail("coordinator@rexyl.net"))!.id,
      content: quotationContent(2400),
      status: "ISSUED",
    });
    const orderB = await repo.createOrder({
      orderNumber: "ORD-AC07-B",
      companyId: companyB,
      briefId: briefB.id,
      quotationId: quoteB.quotation.id,
      quotationRevisionId: quoteB.revision.id,
      status: "CONFIRMED",
    });
    const invoiceB = await repo.createInvoice({
      invoiceNumber: "INV-AC07-B",
      companyId: companyB,
      orderId: orderB.id,
      briefId: briefB.id,
      currency: "USD",
      amount: 2400,
    });
    const documentB = await repo.createDocument({
      companyId: companyB,
      briefId: briefB.id,
      orderId: orderB.id,
      invoiceId: invoiceB.id,
      title: "B buyer document",
      filename: "b.txt",
      mime: "text/plain",
      sizeBytes: 12,
      contentText: "company B content",
      customerVisible: true,
      uploadedByType: "STAFF",
    });

    // Customer A owns A and is isolated from every B record.
    expect(await getCustomerBrief(repo, sessionA.auth, briefB.id)).toBeNull();
    expect(await getCustomerQuotation(repo, sessionA.auth, quoteB.quotation.id)).toBeNull();
    expect(await getCustomerOrder(repo, sessionA.auth, orderB.id)).toBeNull();
    expect(await getCustomerInvoice(repo, sessionA.auth, invoiceB.id)).toBeNull();
    expect(await getCustomerDocument(repo, sessionA.auth, documentB.id)).toBeNull();
    expect(await getCustomerBrief(repo, sessionA.auth, briefA.id)).not.toBeNull();
    expect(await listCustomerBriefs(repo, sessionA.auth)).toHaveLength(1);

    // Customer B can see its own records.
    expect(await getCustomerBrief(repo, sessionB.auth, briefB.id)).not.toBeNull();
    expect(await getCustomerQuotation(repo, sessionB.auth, quoteB.quotation.id)).not.toBeNull();
    expect(await getCustomerOrder(repo, sessionB.auth, orderB.id)).not.toBeNull();
    expect(await getCustomerInvoice(repo, sessionB.auth, invoiceB.id)).not.toBeNull();
    expect(await getCustomerDocument(repo, sessionB.auth, documentB.id)).not.toBeNull();
  });
});

/* ------------------------------------------------------------------ AC-08 */
describe("AC-08 Internal data protection", () => {
  it("projects explicit allow-listed DTOs and never leaks internal fields", async () => {
    const repo = new MemoryRepository();
    const brief = await createSubmittedBrief(repo, "ac08");
    const staff = await repo.findStaffByEmail("coordinator@rexyl.net");
    const quote = await repo.createQuotation({
      briefId: brief.id,
      companyId: brief.companyId!,
      quotationNumber: "Q-AC08",
      currency: "USD",
      createdBy: staff!.id,
      content: { ...quotationContent(1500), internalCost: 800, margin: 0.46 } as QuotationContent,
      status: "ISSUED",
    });
    const order = await repo.createOrder({
      orderNumber: "ORD-AC08",
      companyId: brief.companyId!,
      briefId: brief.id,
      status: "CONFIRMED",
    });
    const invoice = await repo.createInvoice({
      invoiceNumber: "INV-AC08",
      companyId: brief.companyId!,
      orderId: order.id,
      briefId: brief.id,
      currency: "USD",
      amount: 1500,
    });
    const document = await repo.createDocument({
      companyId: brief.companyId!,
      briefId: brief.id,
      title: "Customer spec sheet",
      filename: "spec.txt",
      mime: "text/plain",
      sizeBytes: 10,
      storageKey: "private/super-secret-storage-key",
      contentText: "visible text",
      customerVisible: true,
    });

    const poison = {
      ...brief,
      ownerId: "internal-staff-id-secret",
      priority: "HIGH",
      declineReason: "INTERNAL_DECLINE_NOTE",
      estimatedValue: 987654,
      requirements: { ...brief.requirements, notes: "buyer notes", internalMargin: 0.42 },
    } as unknown as Brief;

    const briefDto: CustomerBriefDto = customerBriefView(poison);
    const briefJson = JSON.stringify(briefDto);
    expect(briefJson).not.toContain("internal-staff-id-secret");
    expect(briefJson).not.toContain("INTERNAL_DECLINE_NOTE");
    expect(briefJson).not.toContain("987654");
    expect(briefJson).not.toContain("internalMargin");
    expect(Object.keys(briefDto).sort()).toEqual([
      "buyerTypeLabel", "category", "categoryLabel", "coordinatorName", "createdAt", "destinationCountry",
      "fabricLabel", "fabricSourcing", "id", "notes", "quantityBand", "quantityLabel", "reference",
      "sampleRequired", "status", "statusLabel", "submittedAt", "targetPrice", "techPackReady",
      "timeline", "timelineLabel", "updatedAt",
    ]);

    const revisions = await repo.listQuotationRevisions(quote.quotation.id);
    const quoteDto = customerQuotationView(quote.quotation, revisions, brief.reference);
    const quoteJson = JSON.stringify(quoteDto);
    expect(quoteJson).not.toContain("internalCost");
    expect(quoteJson).not.toContain("margin");
    expect(Object.keys(quoteDto.revisions[0]!.content).sort()).toEqual([
      "incoterms", "leadTime", "lineItems", "notes", "paymentTerms", "subtotal", "total", "validityDate",
    ]);

    const orderDto = customerOrderView(order, brief.reference);
    expect(Object.keys(orderDto)).not.toEqual(expect.arrayContaining(["companyId", "quotationId"]));

    const invoiceDto = customerInvoiceView(invoice, []);
    expect(JSON.stringify(invoiceDto)).not.toContain("orderId");
    expect(JSON.stringify(invoiceDto)).not.toContain("companyId");

    const documentDto = customerDocumentView(document);
    expect(JSON.stringify(documentDto)).not.toContain("private/super-secret-storage-key");
    expect(Object.keys(documentDto)).not.toContain("storageKey");

    // Internal messages and phone-channel notes are filtered from customer DTOs.
    const internalMessage = {
      id: "m-1", briefId: brief.id, direction: "INTERNAL", channel: "EMAIL", authorType: "STAFF",
      bodyText: "Internal supplier margin discussion", createdAt: new Date().toISOString(), sentAt: null,
    } as Parameters<typeof customerMessageView>[0];
    expect(customerMessageView(internalMessage, brief.reference, brief.id)).toBeNull();
    const phoneMessage = { ...internalMessage, direction: "INBOUND", channel: "PHONE" } as Parameters<typeof customerMessageView>[0];
    expect(customerMessageView(phoneMessage, brief.reference, brief.id)).toBeNull();
    const customerMessage = { ...internalMessage, direction: "OUTBOUND", channel: "EMAIL", authorType: "STAFF" } as Parameters<typeof customerMessageView>[0];
    expect(customerMessageView(customerMessage, brief.reference, brief.id)).toMatchObject({ author: "Rexyl team" });
  });
});

/* ------------------------------------------------------------------ AC-09 */
describe("AC-09 Quotation versioning", () => {
  it("keeps approved revisions immutable and preserves approval metadata when a new revision is issued", async () => {
    const repo = new MemoryRepository();
    const brief = await createSubmittedBrief(repo, "ac09");
    const coordinator = await repo.findStaffByEmail("coordinator@rexyl.net");
    const buyer = await customerSession(repo, {
      email: "buyer-ac09@acceptance.example",
      fullName: "Buyer AC09",
      companyId: brief.companyId!,
    });

    const created = await repo.createQuotation({
      briefId: brief.id,
      companyId: brief.companyId!,
      quotationNumber: "Q-AC09",
      currency: "USD",
      createdBy: coordinator!.id,
      content: quotationContent(1100),
      status: "ISSUED",
    });

    const approved = await repo.approveQuotation({
      quotationId: created.quotation.id,
      revision: 1,
      customerUserId: buyer.customerId,
      termsRef: "portal:Q-AC09:r1",
    });
    expect(approved.status).toBe("APPROVED");
    expect(approved.approvedAt).toBeTruthy();
    expect(approved.approvalTermsRef).toBe("portal:Q-AC09:r1");

    // Re-approval and rejection of the approved revision are refused.
    await expect(repo.approveQuotation({
      quotationId: created.quotation.id,
      revision: 1,
      customerUserId: buyer.customerId,
      termsRef: "repeat",
    })).rejects.toThrow(/already approved/i);
    await expect(repo.rejectQuotation({
      quotationId: created.quotation.id,
      revision: 1,
      customerUserId: buyer.customerId,
      reason: "late rejection",
    })).rejects.toThrow(/immutable/i);

    const revised = await repo.reviseQuotation({
      quotationId: created.quotation.id,
      actorId: coordinator!.id,
      content: quotationContent(1250),
    });
    expect(revised.quotation.currentRevision).toBe(2);
    expect(revised.quotation.status).toBe("ISSUED");
    expect(revised.revision.revision).toBe(2);

    const revisions = await repo.listQuotationRevisions(created.quotation.id);
    const r1 = revisions.find((revision) => revision.revision === 1)!;
    const r2 = revisions.find((revision) => revision.revision === 2)!;
    expect(r1.status).toBe("APPROVED");
    expect(r1.approvedAt).toBe(approved.approvedAt);
    expect(r1.approvalTermsRef).toBe("portal:Q-AC09:r1");
    expect(r1.content.total).toBe(1100);
    expect(r2.status).toBe("ISSUED");
    expect(r2.content.total).toBe(1250);

    const logs = await repo.listAuditLogs();
    expect(logs.some((entry) => entry.action === "quotation.approved" && entry.entityId === created.quotation.id)).toBe(true);
    expect(logs.some((entry) => entry.action === "quotation.revised" && entry.entityId === created.quotation.id)).toBe(true);
  });
});

/* ------------------------------------------------------------------ AC-10 */
describe("AC-10 Finance authorization", () => {
  it("allows only Finance and MD to mark invoices paid and audits unauthorized attempts", async () => {
    const repo = new MemoryRepository();
    const brief = await createSubmittedBrief(repo, "ac10");
    const coordinator = await repo.findStaffByEmail("coordinator@rexyl.net");
    const lead = await repo.findStaffByEmail("lead@rexyl.net");
    const finance = await repo.findStaffByEmail("finance@rexyl.net");
    const md = await repo.findStaffByEmail("md@rexyl.net");
    expect(coordinator && lead && finance && md).toBeTruthy();

    expect(canMarkInvoicePaid("FINANCE")).toBe(true);
    expect(canMarkInvoicePaid("MD")).toBe(true);
    expect(canMarkInvoicePaid("LEAD")).toBe(false);
    expect(canMarkInvoicePaid("COORDINATOR")).toBe(false);
    expect(canMarkInvoicePaid("VIEWER")).toBe(false);

    const invoice = await repo.createInvoice({
      invoiceNumber: "INV-AC10",
      companyId: brief.companyId!,
      briefId: brief.id,
      currency: "USD",
      amount: 1000,
      dueDate: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    });

    // Unauthorized role attempts are denied and audited.
    await expect(repo.markInvoicePaid({
      invoiceId: invoice.id,
      actorId: coordinator!.id,
      amount: 1000,
      method: "BANK_TRANSFER",
      reference: "TX-DENIED-COORD",
    })).rejects.toThrow(/Only Finance or the Super Admin/i);
    await expect(repo.markInvoicePaid({
      invoiceId: invoice.id,
      actorId: lead!.id,
      amount: 1000,
      method: "BANK_TRANSFER",
      reference: "TX-DENIED-LEAD",
    })).rejects.toThrow(/Only Finance or the Super Admin/i);

    let logs = await repo.listAuditLogs();
    const denials = logs.filter((entry) => entry.action === "invoice.mark_paid_denied" && entry.entityId === invoice.id);
    expect(denials.length).toBe(2);
    expect(denials.map((entry) => entry.actorId)).toEqual(expect.arrayContaining([coordinator!.id, lead!.id]));
    expect((await repo.getInvoice(invoice.id))?.status).toBe("ISSUED");

    // Finance succeeds and records an append-only payment event.
    const paid = await repo.markInvoicePaid({
      invoiceId: invoice.id,
      actorId: finance!.id,
      amount: 1000,
      method: "BANK_TRANSFER",
      reference: "TX-FINANCE-001",
    });
    expect(paid.invoice.status).toBe("PAID");
    expect(paid.payment.recordedByStaffId).toBe(finance!.id);
    expect(await repo.listPayments(invoice.id)).toHaveLength(1);
    logs = await repo.listAuditLogs();
    expect(logs.some((entry) => entry.action === "invoice.payment_recorded" && entry.actorId === finance!.id && entry.entityId === invoice.id)).toBe(true);

    // MD oversight can also confirm payment on a second invoice.
    const invoice2 = await repo.createInvoice({
      invoiceNumber: "INV-AC10-2",
      companyId: brief.companyId!,
      briefId: brief.id,
      currency: "USD",
      amount: 500,
    });
    const paid2 = await repo.markInvoicePaid({
      invoiceId: invoice2.id,
      actorId: md!.id,
      amount: 500,
      method: "CARD",
      reference: "TX-MD-001",
    });
    expect(paid2.invoice.status).toBe("PAID");
  });
});

/* ------------------------------------------------------------------ AC-11 */
describe("AC-11 Auditability", () => {
  it("records role changes, quotation approvals, payment changes and sensitive administrative actions", async () => {
    const repo = new MemoryRepository();
    const md = await repo.findStaffByEmail("md@rexyl.net");
    const lead = await repo.findStaffByEmail("lead@rexyl.net");
    const finance = await repo.findStaffByEmail("finance@rexyl.net");
    expect(md && lead && finance).toBeTruthy();

    // Role change: actorId is the MD.
    await repo.updateStaffUser({ id: lead!.id, actorId: md!.id, role: "COORDINATOR" });

    const brief = await createSubmittedBrief(repo, "ac11");
    const buyer = await customerSession(repo, {
      email: "buyer-ac11@acceptance.example",
      fullName: "Buyer AC11",
      companyId: brief.companyId!,
    });
    const quote = await repo.createQuotation({
      briefId: brief.id,
      companyId: brief.companyId!,
      quotationNumber: "Q-AC11",
      currency: "USD",
      createdBy: md!.id,
      content: quotationContent(900),
      status: "ISSUED",
    });
    await repo.approveQuotation({
      quotationId: quote.quotation.id,
      revision: 1,
      customerUserId: buyer.customerId,
      termsRef: "portal:Q-AC11:r1",
    });
    const invoice = await repo.createInvoice({
      invoiceNumber: "INV-AC11",
      companyId: brief.companyId!,
      briefId: brief.id,
      currency: "USD",
      amount: 900,
    });
    await repo.markInvoicePaid({
      invoiceId: invoice.id,
      actorId: finance!.id,
      amount: 900,
      method: "BANK_TRANSFER",
      reference: "TX-AC11",
    });
    const invitation = await repo.createStaffInvitation({
      email: "audit-invite@acceptance.example",
      fullName: "Audit Invite",
      role: "VIEWER",
      invitedBy: md!.id,
      tokenHash: sha256(randomToken(16)),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    await repo.audit({
      actorType: "staff",
      actorId: md!.id,
      action: "staff.role_change_requested",
      entityType: "STAFF",
      entityId: lead!.id,
      after: { role: "COORDINATOR" },
    });

    const logs = await repo.listAuditLogs(100);
    const actions = logs.map((entry) => entry.action);
    expect(actions).toEqual(expect.arrayContaining([
      "staff.role_changed",
      "quotation.approved",
      "invoice.payment_recorded",
      "staff.invited",
    ]));
    expect(logs.some((entry) => entry.action === "staff.invited" && entry.entityId === invitation.id)).toBe(true);

    const empty = new MemoryRepository({ seed: false });
    await empty.completeBootstrap({ email: "owner-audit@rexyl.test", fullName: "Audit Owner", passwordHash: "hash" });
    const bootstrapLogs = await empty.listAuditLogs();
    expect(bootstrapLogs.some((entry) => entry.action === "super_admin.bootstrapped")).toBe(true);
  });
});

/* ------------------------------------------------------------------ AC-12 */
describe("AC-12 Document authorization", () => {
  it("requires authorization through the related business record and customer visibility", async () => {
    const repo = new MemoryRepository();
    const briefA = await createSubmittedBrief(repo, "ac12a");
    const briefB = await createSubmittedBrief(repo, "ac12b");
    const sessionA = await customerSession(repo, {
      email: "buyer-ac12a@acceptance.example",
      fullName: "Buyer Doc A",
      companyId: briefA.companyId!,
    });
    const sessionB = await customerSession(repo, {
      email: "buyer-ac12b@acceptance.example",
      fullName: "Buyer Doc B",
      companyId: briefB.companyId!,
    });
    const staff = await repo.findStaffByEmail("coordinator@rexyl.net");

    const visibleForA = await repo.createDocument({
      companyId: briefA.companyId!,
      briefId: briefA.id,
      title: "Shared approval sheet",
      filename: "approval.txt",
      mime: "text/plain",
      sizeBytes: 18,
      contentText: "approved sample",
      customerVisible: true,
      uploadedByType: "STAFF",
      uploadedById: staff!.id,
    });
    const internalForA = await repo.createDocument({
      companyId: briefA.companyId!,
      briefId: briefA.id,
      title: "Internal margin worksheet",
      filename: "internal.txt",
      mime: "text/plain",
      sizeBytes: 18,
      contentText: "secret margin",
      customerVisible: false,
      uploadedByType: "STAFF",
      uploadedById: staff!.id,
    });
    const visibleForB = await repo.createDocument({
      companyId: briefB.companyId!,
      briefId: briefB.id,
      title: "Company B approval",
      filename: "b-approval.txt",
      mime: "text/plain",
      sizeBytes: 14,
      contentText: "b approval",
      customerVisible: true,
      uploadedByType: "STAFF",
    });

    expect(await getCustomerDocument(repo, sessionA.auth, visibleForA.id)).not.toBeNull();
    expect(await getCustomerDocument(repo, sessionA.auth, internalForA.id)).toBeNull();
    expect(await getCustomerDocument(repo, sessionA.auth, visibleForB.id)).toBeNull();
    expect(await getCustomerDocument(repo, sessionB.auth, visibleForA.id)).toBeNull();
    expect(await getCustomerDocument(repo, sessionB.auth, visibleForB.id)).not.toBeNull();

    // Staff document access is permission-gated by role.
    expect(can("VIEWER", "document.read")).toBe(true);
    expect(can("FINANCE", "document.read")).toBe(true);
    expect(can("COORDINATOR", "document.read")).toBe(true);
    expect(can("VIEWER", "document.write")).toBe(false);
    expect(can("FINANCE", "document.write")).toBe(false);

    // Document DTO never exposes the private storage key.
    expect(JSON.stringify(customerDocumentView(visibleForA))).not.toContain(visibleForA.storageKey);
  });

  it("requires at least one linked business record when creating documents", async () => {
    const repo = new MemoryRepository();
    const brief = await createSubmittedBrief(repo, "ac12link");
    await expect(repo.createDocument({
      companyId: brief.companyId!,
      title: "Orphan document",
      filename: "orphan.txt",
      mime: "text/plain",
      sizeBytes: 10,
    })).rejects.toThrow(/business record/i);
  });
});
