"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import {
  activitySchema,
  assignSchema,
  briefEditSchema,
  companyCreateSchema,
  companyUpdateSchema,
  contactCreateSchema,
  contactUpdateSchema,
  kbSourceSchema,
  staffCreateSchema,
  staffInviteSchema,
  staffUpdateSchema,
  taskCreateSchema,
  taskUpdateSchema,
  transitionSchema,
} from "@/domain/brief";
import { can, canAccessFinance, canApproveBuyerAccess, canAssignRole, canInviteStaff, canMarkInvoicePaid, recordDenial } from "@/domain/permissions";
import { STAGE_LABELS, type Stage } from "@/domain/stages";
import { clearSessionCookie, invalidateStaffSessionCache, requireStaff } from "@/lib/auth";
import { invalidateOverdueCache } from "@/lib/admin-cache";
import { config } from "@/lib/config";
import { hashPassword, randomToken, sha256 } from "@/lib/crypto";
import { customerMagicLinkFor, invalidateCustomerSessionCache, localPreviewUrlForCurrentRequest } from "@/lib/customer-auth";
import { enrollCustomerForBrief } from "@/lib/customer-enrollment";
import { processOutbox } from "@/lib/outbox";
import { getRepo } from "@/lib/repo-index";
import type { Repository } from "@/lib/repo";
import type { OrderStatus, QuotationContent, QuotationLineItem } from "@/lib/types";

/* ------------------------------------------------------------------ helpers */

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optional(form: FormData, key: string): string | undefined {
  const value = text(form, key);
  return value.length > 0 ? value : undefined;
}

function checkbox(form: FormData, key: string): boolean {
  return form.get(key) === "on" || form.get(key) === "true";
}

function isoDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function flash(path: string, message: string, tone: "ok" | "error" = "ok"): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}notice=${encodeURIComponent(message)}&tone=${tone}`);
}

function safePath(value: string, fallback: string): string {
  if (value.startsWith("/admin")) return value;
  if (value.startsWith("/desk")) return value.replace(/^\/desk/, "/admin");
  return fallback;
}

async function drainOutboxSafely(repo: Repository, workerId: string): Promise<void> {
  const run = async () => {
    try {
      await processOutbox(repo, { limit: 5, workerId });
    } catch (error) {
      console.error(JSON.stringify({
        level: "error",
        msg: "outbox.inline_drain_failed",
        workerId,
        error: error instanceof Error ? error.message : String(error),
      }));
    }
  };
  if (!config.email.provider || repo.kind === "memory") {
    await run();
  } else {
    after(run);
  }
}

/* ------------------------------------------------------------------- auth */

export async function signOutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/admin/login");
}

export async function approveBuyerAccessAction(form: FormData): Promise<void> {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") {
    redirect("/admin");
  }
  const staff = await requireStaff();
  if (!canApproveBuyerAccess(staff.role)) {
    flash("/admin", "Only Super Admin or Admin staff can approve buyer portal access.", "error");
  }

  const briefId = text(form, "briefId");
  const back = briefId ? `/admin/briefs/${briefId}` : "/admin/briefs";
  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief || !brief.contactEmail) flash(back, "The buyer identity for this brief could not be found.", "error");
    let customer = await repo.getCustomerByEmail(brief.contactEmail!);
    if (!customer && brief.companyId) {
      const enrolled = await enrollCustomerForBrief(repo, brief, { source: "admin_approval" });
      customer = enrolled?.customer ?? null;
    }
    if (!customer) flash(back, "No customer profile is linked to this brief.", "error");
    if (customer.status === "APPROVED") flash(back, "Buyer portal access is already approved.", "ok");
    if (customer.status !== "PENDING_APPROVAL") flash(back, "Only buyers pending review can be approved.", "error");

    const approved = await repo.setCustomerStatus({
      customerUserId: customer.id,
      status: "APPROVED",
      approvedByStaffId: staff.id,
    });
    invalidateCustomerSessionCache({ customerUserId: customer.id });
    const isFirstVerification = !approved.emailVerifiedAt;
    const link = await customerMagicLinkFor(repo, approved, {
      purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
      nextPath: isFirstVerification ? "/customer/profile?setup=1" : "/customer/dashboard",
    });
    await Promise.all([
      repo.audit({
        actorType: "staff",
        actorId: staff.id,
        action: "customer.approved",
        entityType: "CUSTOMER",
        entityId: customer.id,
        before: { status: customer.status },
        after: { status: approved.status, approvedByStaffId: staff.id },
      }),
      repo.enqueue({
        eventType: "email.customer_magic_link",
        aggregateType: "CUSTOMER",
        aggregateId: approved.id,
        payload: {
          customerUserId: approved.id,
          to: approved.email,
          name: approved.fullName,
          url: link.url,
          purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
          expiresAt: link.expiresAt,
        },
        dedupeKey: `customer-approval:${approved.id}:${randomToken(8)}`,
      }),
    ]);
    await drainOutboxSafely(repo, `approve-buyer:${staff.id}`);
    const localPreview = await localPreviewUrlForCurrentRequest(link.url);
    revalidatePath(back);
    revalidatePath("/admin/companies");
    if (localPreview) {
      const target = `${back}${back.includes("?") ? "&" : "?"}localPreview=${encodeURIComponent(localPreview)}`;
      flash(target, `Buyer access approved for ${approved.email}. Local test mode: use the single-use sign-in link shown on this page.`);
    }
    flash(back, `Buyer access approved. Profile setup & sign-in link sent to ${approved.email}.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Buyer access could not be approved.", "error");
  }
}

export async function resendBuyerPortalLinkAction(form: FormData): Promise<void> {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") {
    redirect("/admin");
  }
  const staff = await requireStaff();
  if (!canApproveBuyerAccess(staff.role)) {
    flash("/admin", "Only Super Admin or Admin staff can send buyer portal links.", "error");
  }

  const briefId = text(form, "briefId");
  const back = briefId ? `/admin/briefs/${briefId}` : "/admin/briefs";
  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief || !brief.contactEmail) flash(back, "The buyer identity for this brief could not be found.", "error");
    const customer = await repo.getCustomerByEmail(brief.contactEmail!);
    if (!customer || customer.status !== "APPROVED") {
      flash(back, "Approve buyer access before sending a portal sign-in link.", "error");
    }

    const isFirstVerification = !customer.emailVerifiedAt;
    const link = await customerMagicLinkFor(repo, customer, {
      purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
      nextPath: isFirstVerification ? "/customer/profile?setup=1" : "/customer/dashboard",
    });
    await Promise.all([
      repo.audit({
        actorType: "staff",
        actorId: staff.id,
        action: "customer.portal_link_resent",
        entityType: "CUSTOMER",
        entityId: customer.id,
        after: { purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN", expiresAt: link.expiresAt },
      }),
      repo.enqueue({
        eventType: "email.customer_magic_link",
        aggregateType: "CUSTOMER",
        aggregateId: customer.id,
        payload: {
          customerUserId: customer.id,
          to: customer.email,
          name: customer.fullName,
          url: link.url,
          purpose: isFirstVerification ? "VERIFY_EMAIL" : "LOGIN",
          expiresAt: link.expiresAt,
        },
        dedupeKey: `customer-resend:${customer.id}:${randomToken(8)}`,
      }),
    ]);
    await drainOutboxSafely(repo, `resend-buyer:${staff.id}`);
    const localPreview = await localPreviewUrlForCurrentRequest(link.url);
    revalidatePath(back);
    if (localPreview) {
      const target = `${back}${back.includes("?") ? "&" : "?"}localPreview=${encodeURIComponent(localPreview)}`;
      flash(target, `Fresh portal link generated for ${customer.email}. Local test mode: use the single-use sign-in link shown on this page.`);
    }
    flash(back, `Fresh portal link sent to ${customer.email}.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not resend the buyer portal link.", "error");
  }
}

export async function rejectBuyerAccessAction(form: FormData): Promise<void> {
  if (process.env.NEXT_PUBLIC_EXPERIMENT !== "1") {
    redirect("/admin");
  }
  const staff = await requireStaff();
  if (!canApproveBuyerAccess(staff.role)) {
    flash("/admin", "Only Super Admin or Admin staff can reject buyer portal access.", "error");
  }

  const briefId = text(form, "briefId");
  const back = briefId ? `/admin/briefs/${briefId}` : "/admin/briefs";
  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief || !brief.contactEmail) flash(back, "The buyer identity for this brief could not be found.", "error");
    const customer = await repo.getCustomerByEmail(brief.contactEmail!);
    if (!customer) flash(back, "No customer profile is linked to this brief.", "error");
    if (customer.status === "APPROVED") flash(back, "Approved buyer access cannot be rejected here.", "error");
    if (customer.status !== "PENDING_APPROVAL") flash(back, "Only buyers pending review can be rejected.", "error");

    const rejected = await repo.setCustomerStatus({
      customerUserId: customer.id,
      status: "REJECTED",
    });
    invalidateCustomerSessionCache({ customerUserId: customer.id });
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "customer.rejected",
      entityType: "CUSTOMER",
      entityId: customer.id,
      before: { status: customer.status },
      after: { status: rejected.status },
    });
    revalidatePath(back);
    revalidatePath("/admin/companies");
    flash(back, "Buyer portal access was rejected. No portal link was sent.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Buyer access could not be rejected.", "error");
  }
}

/* ------------------------------------------------------------------ inbox */

export async function markNotificationReadAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "notificationId");
  if (id) {
    const repo = await getRepo();
    await repo.markNotificationRead(id, staff.id);
  }
  revalidatePath("/admin");
}

/* ---------------------------------------------------------------- assignment */

export async function assignBriefAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/admin/briefs/${briefId}`);
  if (!can(staff.role, "brief.assign")) flash(back, "Your role cannot assign briefs.", "error");

  const parsed = assignSchema.safeParse({ ownerId: text(form, "ownerId"), reason: text(form, "reason") });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Choose an owner and a reason.", "error");

  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief) flash(back, "Brief not found.", "error");
    const denial = recordDenial(staff.role, "assign", {
      isOwner: brief.ownerId === staff.id,
      assignedTo: parsed.data.ownerId,
      selfId: staff.id,
    });
    if (denial) flash(back, denial, "error");

    await repo.assignBrief({ id: brief.id, ownerId: parsed.data.ownerId, actorId: staff.id, reason: parsed.data.reason });
    revalidatePath("/admin");
    revalidatePath("/admin/queue");
    revalidatePath(back);
    flash(back, "Brief assigned. The new owner has been notified.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The brief could not be assigned. Please try again.", "error");
  }
}

/* ---------------------------------------------------------------- transition */

export async function transitionBriefAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/admin/briefs/${briefId}`);
  if (!can(staff.role, "brief.transition")) flash(back, "Your role cannot move briefs.", "error");

  const to = text(form, "to") as Stage;
  const declineReason = optional(form, "declineReason");
  const maySetValue = can(staff.role, "value.read") && config.flags.finance;
  const estimatedRaw = maySetValue ? optional(form, "estimatedValue") : undefined;
  const estimatedValue = estimatedRaw ? Number(estimatedRaw.replace(/[^0-9.]/g, "")) : undefined;

  const parsed = transitionSchema.safeParse({
    to,
    reason: text(form, "reason"),
    decision: to === "QUALIFIED" ? "PROCEED" : to === "DECLINED" ? "DECLINE" : undefined,
    declineReason: declineReason && declineReason !== "" ? declineReason : undefined,
    sampleApproved: checkbox(form, "sampleApproved"),
    termsAccepted: checkbox(form, "termsAccepted"),
    productionStarted: checkbox(form, "productionStarted"),
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the transition details.", "error");

  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief) flash(back, "Brief not found.", "error");
    const denial = recordDenial(staff.role, "transition", {
      isOwner: brief.ownerId === staff.id,
      assignedTo: brief.ownerId,
      selfId: staff.id,
    });
    if (denial) flash(back, denial, "error");

    const updated = await repo.transitionBrief({
      id: brief.id,
      to: parsed.data.to,
      actorType: "staff",
      actorId: staff.id,
      reason: parsed.data.reason,
      extras: {
        decision: parsed.data.decision,
        declineReason: parsed.data.declineReason,
        sampleApproved: parsed.data.sampleApproved,
        termsAccepted: parsed.data.termsAccepted,
        productionStarted: parsed.data.productionStarted,
        estimatedValue:
          estimatedValue === undefined || Number.isNaN(estimatedValue) ? undefined : estimatedValue,
      },
    });
    revalidatePath("/admin");
    revalidatePath("/admin/queue");
    revalidatePath("/admin/pipeline");
    revalidatePath(back);
    flash(back, `Moved ${updated.reference} to ${STAGE_LABELS[updated.stage]}.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "The brief could not be moved.", "error");
  }
}

/* --------------------------------------------------------------------- notes */

export async function logActivityAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = optional(form, "briefId");
  const back = safePath(text(form, "returnTo"), briefId ? `/admin/briefs/${briefId}` : "/admin");
  if (!can(staff.role, "activity.write")) flash(back, "Your role cannot log activity.", "error");

  const parsed = activitySchema.safeParse({
    briefId: briefId,
    companyId: optional(form, "companyId"),
    contactId: optional(form, "contactId"),
    type: text(form, "type") || "NOTE",
    direction: text(form, "direction") || "INTERNAL",
    visibility: text(form, "visibility") || "TEAM",
    subject: optional(form, "subject"),
    body: optional(form, "body"),
    durationMinutes: optional(form, "durationMinutes") ? Number(text(form, "durationMinutes")) : undefined,
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Add a note before saving.", "error");

  try {
    const repo = await getRepo();
    const nextAction = isoDate(optional(form, "nextActionAt"));
    await Promise.all([
      repo.createActivity({ ...parsed.data, ownerId: staff.id }),
      briefId && nextAction ? repo.setNextAction(briefId, nextAction) : Promise.resolve(),
    ]);
    revalidatePath("/admin");
    revalidatePath(back);
    flash(back, "Note added to the record.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The note could not be saved.", "error");
  }
}

export async function setNextActionAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/admin/briefs/${briefId}`);
  if (!can(staff.role, "brief.write")) flash(back, "Your role cannot change the next action.", "error");
  try {
    const repo = await getRepo();
    await repo.setNextAction(briefId, isoDate(optional(form, "nextActionAt")) ?? null);
    revalidatePath(back);
    flash(back, "Next action updated.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The next action could not be updated.", "error");
  }
}

/* ------------------------------------------------------------------- replies */

export async function sendReplyAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/admin/briefs/${briefId}`);
  if (!can(staff.role, "brief.write")) flash(back, "Your role cannot send replies.", "error");

  const subject = text(form, "subject") || "Your Rexyl sourcing brief";
  const body = text(form, "body");
  if (body.length < 10) flash(back, "Write a reply of at least ten characters.", "error");
  if (body.length > 8000) flash(back, "Keep the reply under 8,000 characters.", "error");

  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief) flash(back, "Brief not found.", "error");
    const denial = recordDenial(staff.role, "approve_reply", {
      isOwner: brief.ownerId === staff.id,
      assignedTo: brief.ownerId,
      selfId: staff.id,
    });
    if (denial) flash(back, denial, "error");

    const message = await repo.addMessage({
      briefId,
      direction: "OUTBOUND",
      channel: "EMAIL",
      authorType: "STAFF",
      authorId: staff.id,
      subject,
      bodyText: body,
      deliveryStatus: "QUEUED",
    });
    await Promise.all([
      repo.enqueue({
        eventType: "email.brief_reply",
        aggregateType: "BRIEF",
        aggregateId: briefId,
        payload: {
          briefId,
          messageId: message.id,
          to: brief.contactEmail,
          subject,
          body,
          reference: brief.reference,
          from: staff.fullName,
        },
        dedupeKey: `reply:${briefId}:${message.id}`,
      }),
      repo.audit({
        actorType: "staff",
        actorId: staff.id,
        action: "brief.reply_queued",
        entityType: "BRIEF",
        entityId: briefId,
        after: { subject },
      }),
    ]);
    await drainOutboxSafely(repo, "request-inline");
    revalidatePath(back);
    flash(back, "Reply queued. The buyer will receive it by email.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The reply could not be queued.", "error");
  }
}

/* --------------------------------------------------------------------- tasks */

export async function createTaskAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = optional(form, "briefId");
  const companyId = optional(form, "companyId");
  const back = safePath(text(form, "returnTo"), briefId ? `/admin/briefs/${briefId}` : "/admin/tasks");
  if (!can(staff.role, "task.write")) flash(back, "Your role cannot create tasks.", "error");

  const parsed = taskCreateSchema.safeParse({
    title: text(form, "title"),
    description: optional(form, "description"),
    priority: text(form, "priority") || "NORMAL",
    briefId,
    companyId,
    contactId: optional(form, "contactId"),
    assigneeId: optional(form, "assigneeId"),
    dueAt: isoDate(optional(form, "dueAt")),
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the task details.", "error");

  try {
    const repo = await getRepo();
    await repo.createTask({ ...parsed.data, createdBy: staff.id });
    invalidateOverdueCache();
    revalidatePath("/admin");
    revalidatePath("/admin/tasks");
    if (briefId) revalidatePath(`/admin/briefs/${briefId}`);
    flash(back, "Task created.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The task could not be created.", "error");
  }
}

export async function updateTaskAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "taskId");
  const back = safePath(text(form, "returnTo"), "/admin/tasks");
  if (!can(staff.role, "task.write")) flash(back, "Your role cannot update tasks.", "error");

  const parsed = taskUpdateSchema.safeParse({
    status: optional(form, "status"),
    assigneeId: form.has("assigneeId") ? (text(form, "assigneeId") || null) : undefined,
    dueAt: form.has("dueAt") ? (isoDate(optional(form, "dueAt")) ?? null) : undefined,
    priority: optional(form, "priority"),
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the task update.", "error");

  try {
    const repo = await getRepo();
    await repo.updateTask(id, parsed.data);
    invalidateOverdueCache();
    revalidatePath("/admin");
    revalidatePath("/admin/tasks");
    flash(back, "Task updated.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The task could not be updated.", "error");
  }
}

/* --------------------------------------------------------------- companies */

export async function createCompanyAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/companies");
  if (!can(staff.role, "company.write")) flash(back, "Your role cannot create companies.", "error");

  const parsed = companyCreateSchema.safeParse({
    name: text(form, "name"),
    countryCode: text(form, "countryCode"),
    website: optional(form, "website"),
    industry: optional(form, "industry"),
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the company details.", "error");

  try {
    const repo = await getRepo();
    const company = await repo.createCompany({ ...parsed.data, ownerId: staff.id });
    revalidatePath("/admin/companies");
    flash(`/admin/companies/${company.id}`, "Company created.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The company could not be created.", "error");
  }
}

export async function createContactAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/contacts");
  if (!can(staff.role, "contact.write")) flash(back, "Your role cannot create contacts.", "error");

  const parsed = contactCreateSchema.safeParse({
    companyId: optional(form, "companyId"),
    fullName: text(form, "fullName"),
    email: text(form, "email"),
    phone: optional(form, "phone"),
    roleTitle: optional(form, "roleTitle"),
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the contact details.", "error");

  try {
    const repo = await getRepo();
    await repo.createContact(parsed.data);
    revalidatePath("/admin/contacts");
    if (parsed.data.companyId) revalidatePath(`/admin/companies/${parsed.data.companyId}`);
    flash(back, "Contact added.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The contact could not be added.", "error");
  }
}

/* ----------------------------------------------------------------- settings */

export async function updateCompanyOwnerAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "companyId");
  const back = safePath(text(form, "returnTo"), `/admin/companies/${id}`);
  if (!can(staff.role, "company.write")) flash(back, "Your role cannot change company ownership.", "error");
  try {
    const repo = await getRepo();
    await repo.updateCompany(id, { ownerId: text(form, "ownerId") || null });
    revalidatePath(back);
    flash(back, "Company owner updated.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The company could not be updated.", "error");
  }
}

export async function updateCompanyAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "companyId");
  const back = safePath(text(form, "returnTo"), `/admin/companies/${id}`);
  if (!can(staff.role, "company.write")) flash(back, "Your role cannot edit companies.", "error");

  const parsed = companyUpdateSchema.safeParse({
    name: optional(form, "name"),
    countryCode: optional(form, "countryCode"),
    website: form.has("website") ? text(form, "website") : undefined,
    industry: form.has("industry") ? text(form, "industry") : undefined,
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the company details.", "error");

  try {
    const repo = await getRepo();
    await repo.updateCompany(id, parsed.data);
    revalidatePath("/admin/companies");
    revalidatePath(back);
    flash(back, "Company details updated.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The company could not be updated.", "error");
  }
}

export async function updateContactAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "contactId");
  const back = safePath(text(form, "returnTo"), "/admin/contacts");
  if (!can(staff.role, "contact.write")) flash(back, "Your role cannot edit contacts.", "error");

  const parsed = contactUpdateSchema.safeParse({
    fullName: optional(form, "fullName"),
    email: optional(form, "email"),
    phone: form.has("phone") ? (optional(form, "phone") ?? null) : undefined,
    roleTitle: form.has("roleTitle") ? (optional(form, "roleTitle") ?? null) : undefined,
    isPrimary: form.has("isPrimary") ? checkbox(form, "isPrimary") : undefined,
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the contact details.", "error");

  try {
    const repo = await getRepo();
    await repo.updateContact(id, parsed.data);
    revalidatePath("/admin/contacts");
    revalidatePath(back);
    flash(back, "Contact updated.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The contact could not be updated.", "error");
  }
}

export async function updateBriefRequirementsAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/admin/briefs/${briefId}`);
  if (!can(staff.role, "brief.write")) flash(back, "Your role cannot revise brief requirements.", "error");

  const techRaw = text(form, "techPackReady");
  const sampleRaw = text(form, "sampleRequired");
  const parsed = briefEditSchema.safeParse({
    changeReason: text(form, "changeReason"),
    requirements: {
      category: optional(form, "category"),
      buyerType: optional(form, "buyerType"),
      quantityBand: optional(form, "quantityBand"),
      destinationCountry: optional(form, "destinationCountry"),
      timeline: optional(form, "timeline"),
      fabricSourcing: optional(form, "fabricSourcing"),
      techPackReady: techRaw === "yes" ? true : techRaw === "no" ? false : undefined,
      sampleRequired: sampleRaw === "yes" ? true : sampleRaw === "no" ? false : undefined,
      targetPrice: optional(form, "targetPrice"),
      notes: optional(form, "notes"),
    },
  });
  if (!parsed.success) flash(back, parsed.error.issues[0]?.message ?? "Check the updated brief fields.", "error");

  try {
    const repo = await getRepo();
    const updated = await repo.updateBriefRequirements({
      id: briefId,
      actorId: staff.id,
      requirements: parsed.data.requirements,
      changeReason: parsed.data.changeReason,
    });
    revalidatePath("/admin");
    revalidatePath("/admin/briefs");
    revalidatePath(back);
    flash(back, `Saved requirement revision v${updated.version} (${updated.completenessScore}% complete).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not save revision.", "error");
  }
}

/* ---------------------------------------------------------------- RBAC & KB */

export async function createStaffAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/settings");
  if (!can(staff.role, "user.manage")) flash(back, "Only the Super Admin (MD/CEO) can create staff accounts.", "error");

  const parsed = staffCreateSchema.safeParse({
    fullName: text(form, "fullName"),
    email: text(form, "email"),
    role: text(form, "role"),
    password: text(form, "password"),
  });
  if (!parsed.success) {
    flash(back, parsed.error.issues[0]?.message ?? "Check staff details.", "error");
  }

  try {
    const repo = await getRepo();
    const passwordHash = await hashPassword(parsed.data.password);
    const created = await repo.createStaff({
      email: parsed.data.email,
      fullName: parsed.data.fullName,
      role: parsed.data.role,
      passwordHash,
    });
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "staff.created",
      entityType: "STAFF",
      entityId: created.id,
      after: { email: created.email, role: created.role },
    });
    revalidatePath("/admin/settings");
    flash(back, `Created admin account for ${created.fullName} (${created.role}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not create staff user.", "error");
  }
}

export async function updateStaffAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "staffId");
  const back = safePath(text(form, "returnTo"), "/admin/settings");
  if (!can(staff.role, "user.manage")) flash(back, "Only the Super Admin (MD/CEO) can modify staff roles or status.", "error");

  const roleRaw = optional(form, "role");
  const hasActive = form.has("isActive");
  const parsed = staffUpdateSchema.safeParse({
    role: roleRaw,
    isActive: hasActive ? checkbox(form, "isActive") : undefined,
  });
  if (!parsed.success) {
    flash(back, parsed.error.issues[0]?.message ?? "Check updated staff values.", "error");
  }

  try {
    const repo = await getRepo();
    const updated = await repo.updateStaffUser({
      id,
      actorId: staff.id,
      role: parsed.data.role,
      isActive: parsed.data.isActive,
    });
    invalidateStaffSessionCache({ staffUserId: id });
    revalidatePath("/admin/settings");
    flash(back, `Updated account for ${updated.fullName} (Status: ${updated.isActive ? "Active" : "Deactivated"}, Role: ${updated.role}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not update staff user.", "error");
  }
}

export async function inviteStaffAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/settings");
  if (!canInviteStaff(staff.role)) {
    flash(back, "Only the Super Admin (MD/CEO) can invite staff accounts.", "error");
  }

  const parsed = staffInviteSchema.safeParse({
    fullName: text(form, "fullName"),
    email: text(form, "email"),
    role: text(form, "role"),
  });
  if (!parsed.success) {
    flash(back, parsed.error.issues[0]?.message ?? "Check invitation details.", "error");
  }
  if (!canAssignRole(staff.role, parsed.data.role)) {
    await (await getRepo()).audit({
      actorType: "staff",
      actorId: staff.id,
      action: "staff.invite_denied",
      entityType: "INVITATION",
      after: { email: parsed.data.email.toLowerCase(), requestedRole: parsed.data.role, reason: "role_policy" },
    });
    flash(back, `Your role cannot assign the ${parsed.data.role} role.`, "error");
  }

  const email = parsed.data.email.trim().toLowerCase();
  try {
    const repo = await getRepo();
    const [existingStaff, invitations] = await Promise.all([
      repo.findStaffByEmail(email),
      repo.listStaffInvitations(),
    ]);
    if (existingStaff) flash(back, "A staff account with that email already exists.", "error");
    const pending = invitations.find(
      (invitation) => invitation.email.toLowerCase() === email && !invitation.acceptedAt && !invitation.revokedAt && new Date(invitation.expiresAt).getTime() > Date.now(),
    );
    if (pending) flash(back, "An active invitation already exists for that email. Revoke it before sending a new one.", "error");

    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const invitation = await repo.createStaffInvitation({
      email,
      fullName: parsed.data.fullName,
      role: parsed.data.role,
      invitedBy: staff.id,
      tokenHash: sha256(token),
      expiresAt,
    });
    const url = `${config.appUrl}/accept-invitation?token=${encodeURIComponent(token)}`;
    await repo.enqueue({
      eventType: "email.staff_invitation",
      aggregateType: "INVITATION",
      aggregateId: invitation.id,
      payload: {
        invitationId: invitation.id,
        to: invitation.email,
        name: invitation.fullName,
        role: invitation.role,
        inviterName: staff.fullName,
        url,
        expiresAt: invitation.expiresAt,
      },
      dedupeKey: `staff-invite:${invitation.id}`,
    });
    await drainOutboxSafely(repo, "request-inline");
    revalidatePath("/admin/settings");
    flash(back, `Invitation sent to ${invitation.email} for the ${invitation.role} role.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not send the staff invitation.", "error");
  }
}

export async function revokeInvitationAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/settings");
  if (!canInviteStaff(staff.role)) flash(back, "Only the Super Admin (MD/CEO) can revoke invitations.", "error");
  const id = text(form, "invitationId");
  try {
    const repo = await getRepo();
    const invitations = await repo.listStaffInvitations();
    const target = invitations.find((invitation) => invitation.id === id);
    if (!target) flash(back, "Invitation not found.", "error");
    if (staff.role !== "MD" && target.invitedBy !== staff.id) {
      flash(back, "You can only revoke invitations you sent.", "error");
    }
    await repo.revokeStaffInvitation({ id, actorId: staff.id });
    revalidatePath("/admin/settings");
    flash(back, `Invitation for ${target.email} revoked.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not revoke the invitation.", "error");
  }
}

export async function saveKbSourceAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = optional(form, "sourceId");
  const back = safePath(text(form, "returnTo"), "/admin/settings");
  if (!can(staff.role, "knowledge.write")) flash(back, "Only the Super Admin (MD/CEO) can author or approve knowledge sources.", "error");

  const parsed = kbSourceSchema.safeParse({
    slug: text(form, "slug"),
    title: text(form, "title"),
    category: text(form, "category"),
    body: text(form, "body"),
    status: text(form, "status") || "APPROVED",
  });
  if (!parsed.success) {
    flash(back, parsed.error.issues[0]?.message ?? "Check knowledge source content.", "error");
  }

  try {
    const repo = await getRepo();
    const saved = await repo.saveKbSource({
      id,
      slug: parsed.data.slug,
      title: parsed.data.title,
      category: parsed.data.category,
      body: parsed.data.body,
      status: parsed.data.status,
      actorId: staff.id,
    });
    revalidatePath("/admin/settings");
    revalidatePath("/");
    flash(back, `Saved knowledge source "${saved.title}" (v${saved.version}, status: ${saved.status}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not save knowledge source.", "error");
  }
}

/* ------------------------------------------------------- commercial records */

const FINANCE_INACTIVE_MESSAGE = "Finance and commercial billing modules are currently inactive and reserved for future activation.";

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseQuotationContent(form: FormData): QuotationContent {
  const rawItems = text(form, "items");
  const lineItems: QuotationLineItem[] = [];
  for (const raw of rawItems.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split("|").map((part) => part.trim());
    if (parts.length < 4) {
      throw new Error("Each line item must be written as: description | quantity | unit | unit price");
    }
    const description = parts[0] ?? "";
    const quantity = Number(parts[1]);
    const unit = parts[2] || "pcs";
    const unitPrice = Number(parts[3]);
    if (!description) throw new Error("Every line item needs a description.");
    if (!Number.isFinite(quantity) || quantity <= 0) throw new Error(`Invalid quantity for "${description}".`);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) throw new Error(`Invalid unit price for "${description}".`);
    lineItems.push({ description, quantity, unit, unitPrice, total: round2(quantity * unitPrice) });
  }
  if (lineItems.length === 0) {
    throw new Error("Add at least one line item (description | quantity | unit | unit price).");
  }
  const subtotal = round2(lineItems.reduce((sum, item) => sum + item.total, 0));
  const leadTime = text(form, "leadTime");
  const paymentTerms = text(form, "paymentTerms");
  const validityRaw = text(form, "validityDate");
  if (!leadTime) throw new Error("Lead time is required.");
  if (!paymentTerms) throw new Error("Payment terms are required.");
  if (!validityRaw) throw new Error("Quotation validity date is required.");
  const validity = new Date(validityRaw);
  if (Number.isNaN(validity.getTime())) throw new Error("Enter a valid validity date.");
  return {
    lineItems,
    subtotal,
    total: subtotal,
    leadTime: leadTime.slice(0, 160),
    paymentTerms: paymentTerms.slice(0, 240),
    validityDate: validity.toISOString(),
    incoterms: optional(form, "incoterms")?.slice(0, 60),
    notes: optional(form, "notes")?.slice(0, 2000),
  };
}

export async function createQuotationAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), briefId ? `/admin/briefs/${briefId}` : "/admin/queue");
  const repo = await getRepo();
  if (!config.flags.finance) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "quotation.create_blocked_inactive",
      entityType: "QUOTATION",
      entityId: briefId || undefined,
      after: { reason: "finance_module_inactive", role: staff.role },
    });
    flash(back, FINANCE_INACTIVE_MESSAGE, "error");
  }
  if (!canAccessFinance(staff.role) || !can(staff.role, "quotation.write")) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "quotation.create_denied",
      entityType: "QUOTATION",
      entityId: briefId || undefined,
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Finance is restricted to Super Admin (MD/CEO).", "error");
  }
  try {
    const brief = await repo.getBrief(briefId);
    if (!brief || !brief.companyId) flash(back, "Brief not found or has no company record.", "error");
    const quotationNumber = (text(form, "quotationNumber") || `Q-${brief.reference}`).slice(0, 80);
    const currency = (text(form, "currency") || "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) flash(back, "Enter a 3-letter currency code such as USD.", "error");
    const content = parseQuotationContent(form);
    const status = text(form, "status") === "DRAFT" ? "DRAFT" : "ISSUED";
    const result = await repo.createQuotation({
      briefId: brief.id,
      companyId: brief.companyId,
      quotationNumber,
      currency,
      createdBy: staff.id,
      content,
      status,
    });
    revalidatePath(`/admin/briefs/${brief.id}`);
    revalidatePath("/admin/finance");
    flash(back, `Quotation ${result.quotation.quotationNumber} revision 1 saved (${status}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not create the quotation.", "error");
  }
}

export async function reviseQuotationAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const quotationId = text(form, "quotationId");
  const back = safePath(text(form, "returnTo"), "/admin/finance");
  const repo = await getRepo();
  if (!config.flags.finance) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "quotation.revise_blocked_inactive",
      entityType: "QUOTATION",
      entityId: quotationId || undefined,
      after: { reason: "finance_module_inactive", role: staff.role },
    });
    flash(back, FINANCE_INACTIVE_MESSAGE, "error");
  }
  if (!canAccessFinance(staff.role) || !can(staff.role, "quotation.write")) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "quotation.revise_denied",
      entityType: "QUOTATION",
      entityId: quotationId || undefined,
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Finance is restricted to Super Admin (MD/CEO).", "error");
  }
  try {
    const quotation = await repo.getQuotation(quotationId);
    if (!quotation) flash(back, "Quotation not found.", "error");
    const content = parseQuotationContent(form);
    const result = await repo.reviseQuotation({ quotationId: quotation.id, actorId: staff.id, content });
    revalidatePath(`/admin/briefs/${quotation.briefId}`);
    revalidatePath("/admin/finance");
    flash(back, `Quotation ${quotation.quotationNumber} revised to revision ${result.revision.revision}.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not revise the quotation.", "error");
  }
}

export async function createOrderAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), briefId ? `/admin/briefs/${briefId}` : "/admin/finance");
  const repo = await getRepo();
  if (!config.flags.finance) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "order.create_blocked_inactive",
      entityType: "ORDER",
      entityId: briefId || undefined,
      after: { reason: "finance_module_inactive", role: staff.role },
    });
    flash(back, FINANCE_INACTIVE_MESSAGE, "error");
  }
  if (!canAccessFinance(staff.role) || !can(staff.role, "quotation.write")) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "order.create_denied",
      entityType: "ORDER",
      entityId: briefId || undefined,
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Finance is restricted to Super Admin (MD/CEO).", "error");
  }
  try {
    const brief = await repo.getBrief(briefId);
    if (!brief || !brief.companyId) flash(back, "Brief not found or has no company record.", "error");
    const quotationId = optional(form, "quotationId");
    let quotationRevisionId: string | undefined;
    if (quotationId) {
      const quotation = await repo.getQuotation(quotationId);
      if (!quotation) flash(back, "Quotation not found.", "error");
      if (quotation.briefId !== brief.id || quotation.companyId !== brief.companyId) {
        flash(back, "That quotation belongs to a different brief or company.", "error");
      }
      const revisions = await repo.listQuotationRevisions(quotation.id);
      quotationRevisionId = revisions.find((revision) => revision.status === "APPROVED")?.id
        ?? revisions.find((revision) => revision.revision === quotation.currentRevision)?.id;
    }
    const orderNumber = (text(form, "orderNumber") || `ORD-${brief.reference}`).slice(0, 80);
    const order = await repo.createOrder({
      orderNumber,
      companyId: brief.companyId,
      briefId: brief.id,
      quotationId,
      quotationRevisionId,
      status: "CONFIRMED",
    });
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "order.created",
      entityType: "ORDER",
      entityId: order.id,
      after: { orderNumber: order.orderNumber, briefId: brief.id, quotationId: quotationId ?? null },
    });
    revalidatePath(`/admin/briefs/${brief.id}`);
    revalidatePath("/admin/finance");
    flash(back, `Order ${order.orderNumber} created.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not create the order.", "error");
  }
}

export async function updateOrderMilestonesAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const orderId = text(form, "orderId");
  const back = safePath(text(form, "returnTo"), "/admin/finance");
  const repo = await getRepo();
  if (!config.flags.finance) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "order.update_blocked_inactive",
      entityType: "ORDER",
      entityId: orderId || undefined,
      after: { reason: "finance_module_inactive", role: staff.role },
    });
    flash(back, FINANCE_INACTIVE_MESSAGE, "error");
  }
  if (!canAccessFinance(staff.role) || !can(staff.role, "quotation.write")) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "order.update_denied",
      entityType: "ORDER",
      entityId: orderId || undefined,
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Finance is restricted to Super Admin (MD/CEO).", "error");
  }
  try {
    const order = await repo.getOrder(orderId);
    if (!order) flash(back, "Order not found.", "error");
    const statusRaw = text(form, "status");
    const allowedOrderStatuses: OrderStatus[] = ["CONFIRMED", "IN_PRODUCTION", "INSPECTION", "SHIPPED", "DELIVERED", "CANCELLED"];
    if (statusRaw && !allowedOrderStatuses.includes(statusRaw as OrderStatus)) {
      flash(back, "Choose a valid order status.", "error");
    }
    const status = statusRaw ? (statusRaw as OrderStatus) : undefined;
    const updated = await repo.updateOrderMilestones({
      id: order.id,
      actorId: staff.id,
      status: status || undefined,
      productionStage: optional(form, "productionStage"),
      sampleStatus: optional(form, "sampleStatus"),
      inspectionStatus: optional(form, "inspectionStatus"),
      shipmentStatus: optional(form, "shipmentStatus"),
      carrier: optional(form, "carrier"),
      trackingNumber: optional(form, "trackingNumber"),
      estimatedDelivery: isoDate(optional(form, "estimatedDelivery")),
    });
    if (order.briefId) revalidatePath(`/admin/briefs/${order.briefId}`);
    revalidatePath("/admin/finance");
    flash(back, `Order ${updated.orderNumber} updated.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not update the order.", "error");
  }
}

export async function createInvoiceAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/finance");
  const repo = await getRepo();
  if (!config.flags.finance) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "invoice.create_blocked_inactive",
      entityType: "INVOICE",
      after: { reason: "finance_module_inactive", role: staff.role },
    });
    flash(back, FINANCE_INACTIVE_MESSAGE, "error");
  }
  if (!canAccessFinance(staff.role) || !can(staff.role, "invoice.manage")) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "invoice.create_denied",
      entityType: "INVOICE",
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Finance is restricted to Super Admin (MD/CEO).", "error");
  }
  try {
    const orderId = optional(form, "orderId");
    const briefId = optional(form, "briefId");
    let companyId = optional(form, "companyId");
    if (orderId) {
      const order = await repo.getOrder(orderId);
      if (!order) flash(back, "Order not found.", "error");
      if (companyId && companyId !== order.companyId) {
        flash(back, "The order and company do not match.", "error");
      }
      companyId = order.companyId;
      if (briefId && order.briefId && order.briefId !== briefId) {
        flash(back, "The order belongs to a different brief.", "error");
      }
    }
    if (briefId) {
      const brief = await repo.getBrief(briefId);
      if (!brief || !brief.companyId) flash(back, "Brief not found.", "error");
      if (companyId && companyId !== brief.companyId) {
        flash(back, "The brief and company do not match.", "error");
      }
      companyId = brief.companyId;
    }
    if (!companyId) flash(back, "Choose an order, brief or company to invoice.", "error");
    const company = await repo.getCompany(companyId);
    if (!company) flash(back, "Company not found.", "error");
    const invoiceNumber = text(form, "invoiceNumber").slice(0, 80);
    if (!invoiceNumber) flash(back, "Enter an invoice number.", "error");
    const currency = (text(form, "currency") || "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) flash(back, "Enter a 3-letter currency code such as USD.", "error");
    const amount = Number(text(form, "amount"));
    if (!Number.isFinite(amount) || amount <= 0) flash(back, "Enter an invoice amount greater than zero.", "error");
    const invoice = await repo.createInvoice({
      invoiceNumber,
      companyId,
      orderId,
      briefId,
      currency,
      amount: round2(amount),
      dueDate: isoDate(optional(form, "dueDate")),
    });
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "invoice.created",
      entityType: "INVOICE",
      entityId: invoice.id,
      after: { invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, currency: invoice.currency, orderId: orderId ?? null },
    });
    if (briefId) revalidatePath(`/admin/briefs/${briefId}`);
    revalidatePath("/admin/finance");
    flash(back, `Invoice ${invoice.invoiceNumber} issued.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not issue the invoice.", "error");
  }
}

export async function markInvoicePaidAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const invoiceId = text(form, "invoiceId");
  const back = safePath(text(form, "returnTo"), "/admin/finance");
  const repo = await getRepo();
  if (!config.flags.finance) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "invoice.mark_paid_blocked_inactive",
      entityType: "INVOICE",
      entityId: invoiceId || undefined,
      after: { reason: "finance_module_inactive", role: staff.role },
    });
    flash(back, FINANCE_INACTIVE_MESSAGE, "error");
  }
  if (!canAccessFinance(staff.role) || !canMarkInvoicePaid(staff.role)) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "invoice.mark_paid_denied",
      entityType: "INVOICE",
      entityId: invoiceId || undefined,
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Finance is restricted to Super Admin (MD/CEO).", "error");
  }
  try {
    const invoice = await repo.getInvoice(invoiceId);
    if (!invoice) flash(back, "Invoice not found.", "error");
    const amountRaw = text(form, "amount");
    const amount = amountRaw ? Number(amountRaw) : invoice.amount;
    const method = text(form, "method") || "BANK_TRANSFER";
    const reference = text(form, "reference");
    if (!Number.isFinite(amount) || amount <= 0) flash(back, "Enter a payment amount greater than zero.", "error");
    if (reference.length < 2) flash(back, "Enter the payment reference or transaction ID.", "error");
    const result = await repo.markInvoicePaid({
      invoiceId: invoice.id,
      actorId: staff.id,
      amount: round2(amount),
      method: method.slice(0, 60),
      reference: reference.slice(0, 160),
      note: optional(form, "note")?.slice(0, 500),
    });
    if (invoice.briefId) revalidatePath(`/admin/briefs/${invoice.briefId}`);
    revalidatePath("/admin/finance");
    flash(back, `Payment recorded for ${invoice.invoiceNumber}. Invoice status: ${result.invoice.status}.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not record the payment.", "error");
  }
}

export async function createDocumentAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/admin/briefs");
  const repo = await getRepo();
  if (!can(staff.role, "document.write")) {
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "document.upload_denied",
      entityType: "DOCUMENT",
      after: { reason: "role_not_authorized", role: staff.role },
    });
    flash(back, "Your role cannot attach documents.", "error");
  }
  try {
    const briefId = optional(form, "briefId");
    const orderId = optional(form, "orderId");
    const invoiceId = optional(form, "invoiceId");
    if (!briefId && !orderId && !invoiceId) {
      flash(back, "A document must be linked to a brief, order or invoice.", "error");
    }
    let companyId: string | undefined;
    if (briefId) {
      const brief = await repo.getBrief(briefId);
      if (!brief?.companyId) flash(back, "Brief not found.", "error");
      companyId = brief.companyId;
    }
    if (orderId) {
      const order = await repo.getOrder(orderId);
      if (!order) flash(back, "Order not found.", "error");
      if (companyId && companyId !== order.companyId) {
        flash(back, "All linked records for a document must belong to the same company.", "error");
      }
      companyId = companyId ?? order.companyId;
    }
    if (invoiceId) {
      const invoice = await repo.getInvoice(invoiceId);
      if (!invoice) flash(back, "Invoice not found.", "error");
      if (companyId && companyId !== invoice.companyId) {
        flash(back, "All linked records for a document must belong to the same company.", "error");
      }
      companyId = companyId ?? invoice.companyId;
    }
    if (!companyId) flash(back, "Could not resolve the owning company for this document.", "error");
    const title = text(form, "title");
    const filename = text(form, "filename");
    if (!title || !filename) flash(back, "Enter a document title and filename.", "error");
    const contentText = optional(form, "contentText") ?? "";
    const mime = text(form, "mime") || "text/plain";
    const sizeBytes = Math.max(1, new TextEncoder().encode(contentText).length);
    const document = await repo.createDocument({
      companyId,
      briefId,
      orderId,
      invoiceId,
      title: title.slice(0, 200),
      filename: filename.slice(0, 255),
      mime: mime.slice(0, 120),
      sizeBytes,
      contentText: contentText || undefined,
      customerVisible: checkbox(form, "customerVisible"),
      uploadedByType: "STAFF",
      uploadedById: staff.id,
    });
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "document.uploaded",
      entityType: "DOCUMENT",
      entityId: document.id,
      after: {
        title: document.title,
        filename: document.filename,
        customerVisible: document.customerVisible,
        briefId: document.briefId,
        orderId: document.orderId,
        invoiceId: document.invoiceId,
      },
    });
    if (briefId) revalidatePath(`/admin/briefs/${briefId}`);
    revalidatePath("/admin/finance");
    flash(back, `Document "${document.title}" attached.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not attach the document.", "error");
  }
}
