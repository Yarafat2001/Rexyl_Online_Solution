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
  staffUpdateSchema,
  taskCreateSchema,
  taskUpdateSchema,
  transitionSchema,
} from "@/domain/brief";
import { can, recordDenial } from "@/domain/permissions";
import { STAGE_LABELS, type Stage } from "@/domain/stages";
import { clearSessionCookie, requireStaff } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { processOutbox } from "@/lib/outbox";
import { getRepo } from "@/lib/repo-index";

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
  return value.startsWith("/desk") ? value : fallback;
}

/* ------------------------------------------------------------------- auth */

export async function signOutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/login");
}

/* ------------------------------------------------------------------ inbox */

export async function markNotificationReadAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "notificationId");
  if (id) {
    const repo = await getRepo();
    await repo.markNotificationRead(id, staff.id);
  }
  revalidatePath("/desk");
}

/* ---------------------------------------------------------------- assignment */

export async function assignBriefAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/desk/briefs/${briefId}`);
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
    revalidatePath("/desk");
    revalidatePath("/desk/queue");
    revalidatePath(back);
    flash(back, `Brief assigned. The new owner has been notified.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The brief could not be assigned. Please try again.", "error");
  }
}

/* ---------------------------------------------------------------- transition */

export async function transitionBriefAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const briefId = text(form, "briefId");
  const back = safePath(text(form, "returnTo"), `/desk/briefs/${briefId}`);
  if (!can(staff.role, "brief.transition")) flash(back, "Your role cannot move briefs.", "error");

  const to = text(form, "to") as Stage;
  const declineReason = optional(form, "declineReason");
  const estimatedRaw = optional(form, "estimatedValue");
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
    revalidatePath("/desk");
    revalidatePath("/desk/queue");
    revalidatePath("/desk/pipeline");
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
  const back = safePath(text(form, "returnTo"), briefId ? `/desk/briefs/${briefId}` : "/desk");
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
    await repo.createActivity({ ...parsed.data, ownerId: staff.id });
    const nextAction = isoDate(optional(form, "nextActionAt"));
    if (briefId && nextAction) await repo.setNextAction(briefId, nextAction);
    revalidatePath("/desk");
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
  const back = safePath(text(form, "returnTo"), `/desk/briefs/${briefId}`);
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
  const back = safePath(text(form, "returnTo"), `/desk/briefs/${briefId}`);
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
    await repo.enqueue({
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
    });
    after(async () => {
      try {
        await processOutbox(repo, { limit: 5, workerId: "request-inline" });
      } catch (error) {
        console.error(JSON.stringify({
          level: "error",
          msg: "outbox.inline_drain_failed",
          error: error instanceof Error ? error.message : String(error),
        }));
      }
    });
    await repo.audit({
      actorType: "staff",
      actorId: staff.id,
      action: "brief.reply_queued",
      entityType: "BRIEF",
      entityId: briefId,
      after: { subject },
    });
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
  const back = safePath(text(form, "returnTo"), briefId ? `/desk/briefs/${briefId}` : "/desk/tasks");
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
    revalidatePath("/desk");
    revalidatePath("/desk/tasks");
    if (briefId) revalidatePath(`/desk/briefs/${briefId}`);
    flash(back, "Task created.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The task could not be created.", "error");
  }
}

export async function updateTaskAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "taskId");
  const back = safePath(text(form, "returnTo"), "/desk/tasks");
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
    revalidatePath("/desk");
    revalidatePath("/desk/tasks");
    flash(back, "Task updated.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The task could not be updated.", "error");
  }
}

/* --------------------------------------------------------------- companies */

export async function createCompanyAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/desk/companies");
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
    revalidatePath("/desk/companies");
    flash(`/desk/companies/${company.id}`, "Company created.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, "The company could not be created.", "error");
  }
}

export async function createContactAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const back = safePath(text(form, "returnTo"), "/desk/contacts");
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
    revalidatePath("/desk/contacts");
    if (parsed.data.companyId) revalidatePath(`/desk/companies/${parsed.data.companyId}`);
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
  const back = safePath(text(form, "returnTo"), `/desk/companies/${id}`);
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
  const back = safePath(text(form, "returnTo"), `/desk/companies/${id}`);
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
    revalidatePath("/desk/companies");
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
  const back = safePath(text(form, "returnTo"), "/desk/contacts");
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
    revalidatePath("/desk/contacts");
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
  const back = safePath(text(form, "returnTo"), `/desk/briefs/${briefId}`);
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
    revalidatePath("/desk");
    revalidatePath("/desk/briefs");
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
  const back = safePath(text(form, "returnTo"), "/desk/settings");
  if (!can(staff.role, "user.manage")) flash(back, "Only the Managing Director can create staff accounts.", "error");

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
    revalidatePath("/desk/settings");
    flash(back, `Created desk account for ${created.fullName} (${created.role}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not create staff user.", "error");
  }
}

export async function updateStaffAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = text(form, "staffId");
  const back = safePath(text(form, "returnTo"), "/desk/settings");
  if (!can(staff.role, "user.manage")) flash(back, "Only the Managing Director can modify staff roles or status.", "error");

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
    revalidatePath("/desk/settings");
    flash(back, `Updated account for ${updated.fullName} (Status: ${updated.isActive ? "Active" : "Deactivated"}, Role: ${updated.role}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not update staff user.", "error");
  }
}

export async function saveKbSourceAction(form: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = optional(form, "sourceId");
  const back = safePath(text(form, "returnTo"), "/desk/settings");
  if (!can(staff.role, "knowledge.write")) flash(back, "Your role cannot author or approve knowledge sources.", "error");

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
    revalidatePath("/desk/settings");
    revalidatePath("/");
    flash(back, `Saved knowledge source "${saved.title}" (v${saved.version}, status: ${saved.status}).`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "Could not save knowledge source.", "error");
  }
}



