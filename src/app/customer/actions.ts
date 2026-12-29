"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { clearCustomerSessionCookie, requireCustomer } from "@/lib/customer-auth";
import { getRepo } from "@/lib/repo-index";
import type { CustomerSessionAuth } from "@/lib/repo";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function flash(path: string, message: string, tone: "ok" | "error" = "ok"): never {
  const separator = path.includes("?") ? "&" : "?";
  redirect(`${path}${separator}notice=${encodeURIComponent(message)}&tone=${tone}`);
}

function ownsCompany(auth: CustomerSessionAuth, companyId: string | null | undefined): boolean {
  if (!companyId) return false;
  return auth.memberships.some((membership) => membership.isActive && membership.companyId === companyId);
}

export async function customerSignOutAction(): Promise<void> {
  await clearCustomerSessionCookie();
  redirect("/customer/login");
}

export async function approveQuotationAction(form: FormData): Promise<void> {
  const auth = await requireCustomer("/customer/quotations");
  const quotationId = text(form, "quotationId");
  const revision = Number(text(form, "revision"));
  const back = "/customer/quotations";
  try {
    const repo = await getRepo();
    const quotation = await repo.getQuotation(quotationId);
    if (!quotation || !ownsCompany(auth, quotation.companyId)) {
      flash(back, "Quotation not found.", "error");
    }
    if (!Number.isInteger(revision) || revision < 1) flash(back, "Choose a quotation revision.", "error");
    const updated = await repo.approveQuotation({
      quotationId: quotation.id,
      revision,
      customerUserId: auth.customer.id,
      termsRef: `customer-portal:${quotation.quotationNumber}:r${revision}`,
    });

    // Order confirmation follows a customer approval. Create it once per
    // quotation; staff can then track production, inspection and shipment.
    const existing = (await repo.listOrders({ companyId: quotation.companyId })).find(
      (order) => order.quotationId === quotation.id,
    );
    if (!existing) {
      const orderNumber = `ORD-${quotation.quotationNumber}`;
      const order = await repo.createOrder({
        orderNumber,
        companyId: quotation.companyId,
        briefId: quotation.briefId,
        quotationId: quotation.id,
        quotationRevisionId: updated.id,
        status: "CONFIRMED",
      });
      await repo.audit({
        actorType: "buyer",
        actorId: auth.customer.id,
        action: "order.created_from_quotation",
        entityType: "ORDER",
        entityId: order.id,
        after: { orderNumber: order.orderNumber, quotationId: quotation.id, revision },
      });
    }
    revalidatePath("/customer/dashboard");
    revalidatePath("/customer/quotations");
    revalidatePath("/customer/orders");
    flash(back, `Quotation ${quotation.quotationNumber} revision ${revision} approved. An order confirmation has been created.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "The quotation could not be approved.", "error");
  }
}

export async function rejectQuotationAction(form: FormData): Promise<void> {
  const auth = await requireCustomer("/customer/quotations");
  const quotationId = text(form, "quotationId");
  const revision = Number(text(form, "revision"));
  const reason = text(form, "reason");
  const back = "/customer/quotations";
  if (reason.length < 3) flash(back, "Add a short reason so the desk can respond.", "error");
  try {
    const repo = await getRepo();
    const quotation = await repo.getQuotation(quotationId);
    if (!quotation || !ownsCompany(auth, quotation.companyId)) {
      flash(back, "Quotation not found.", "error");
    }
    if (!Number.isInteger(revision) || revision < 1) flash(back, "Choose a quotation revision.", "error");
    await repo.rejectQuotation({
      quotationId: quotation.id,
      revision,
      customerUserId: auth.customer.id,
      reason: reason.slice(0, 1000),
    });
    revalidatePath("/customer/quotations");
    revalidatePath("/customer/dashboard");
    flash(back, `Quotation ${quotation.quotationNumber} revision ${revision} rejected. The desk has been notified in the audit trail.`);
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "The quotation could not be rejected.", "error");
  }
}

export async function sendCustomerMessageAction(form: FormData): Promise<void> {
  const auth = await requireCustomer("/customer/messages");
  const briefId = text(form, "briefId");
  const returnTo = text(form, "returnTo");
  const subject = text(form, "subject");
  const body = text(form, "body");
  const explicitBriefId = briefId && briefId !== "new" ? briefId : "";
  const isNewBriefMessage = !explicitBriefId;
  const errorBack = returnTo === "messages" && explicitBriefId
    ? `/customer/messages?briefId=${encodeURIComponent(explicitBriefId)}`
    : explicitBriefId
      ? `/customer/briefs/${explicitBriefId}`
      : "/customer/messages";
  if (subject.length > 200) flash(errorBack, "Keep the subject under 200 characters.", "error");
  if (body.length < 10) flash(errorBack, "Write a message of at least ten characters.", "error");
  if (isNewBriefMessage && body.length < 20) {
    flash(
      errorBack,
      "Describe your requirement in at least 20 characters so we can create a draft brief for your message.",
      "error",
    );
  }
  if (body.length > 8000) flash(errorBack, "Keep the message under 8,000 characters.", "error");
  try {
    const repo = await getRepo();
    let brief = explicitBriefId ? await repo.getBrief(explicitBriefId) : null;
    if (explicitBriefId && (!brief || !ownsCompany(auth, brief.companyId))) {
      flash("/customer/messages", "Brief not found.", "error");
    }
    let createdDraft = false;
    if (!brief) {
      // A buyer can start a conversation before creating a brief. Create a
      // draft brief inside their own company so the message has a valid record
      // and every reply stays in one thread. They can complete it in the wizard.
      const membership = auth.memberships.find((item) => item.isActive);
      if (!membership) {
        flash("/customer/messages", "Your account is not linked to an active company. Contact the Rexyl desk.", "error");
      }
      const company = await repo.getCompany(membership.companyId);
      if (!company) {
        flash("/customer/messages", "Your company record could not be found. Contact the Rexyl desk.", "error");
      }
      brief = await repo.createDraft({
        companyId: company.id,
        contact: {
          fullName: auth.customer.fullName,
          email: auth.customer.email,
          phone: auth.customer.phone ?? undefined,
        },
        company: {
          name: company.name,
          website: company.website ?? (company.domain ? `https://${company.domain}` : undefined),
          countryCode: company.countryCode,
        },
        requirements: { notes: body.slice(0, 4000) },
        source: "Buyer portal message",
      });
      createdDraft = true;
      await repo.audit({
        actorType: "buyer",
        actorId: auth.customer.id,
        action: "brief.created",
        entityType: "BRIEF",
        entityId: brief.id,
        after: { reference: brief.reference, stage: brief.stage, source: "customer-portal-message" },
      });
    }
    const targetBrief = brief;
    const message = await repo.addMessage({
      briefId: targetBrief.id,
      direction: "INBOUND",
      channel: "PORTAL",
      authorType: "BUYER",
      authorId: auth.customer.id,
      subject: subject || `Portal message - ${targetBrief.reference}`,
      bodyText: body,
      deliveryStatus: "DELIVERED",
    });
    await repo.audit({
      actorType: "buyer",
      actorId: auth.customer.id,
      action: "customer.message_sent",
      entityType: "BRIEF",
      entityId: targetBrief.id,
      after: { messageId: message.id, channel: "PORTAL", createdDraftBrief: createdDraft },
    });
    let notifyStaffId = targetBrief.ownerId;
    if (!notifyStaffId) {
      const membership =
        auth.memberships.find((item) => item.isActive && item.companyId === targetBrief.companyId) ??
        auth.memberships.find((item) => item.isActive);
      const company = membership ? await repo.getCompany(membership.companyId) : null;
      notifyStaffId =
        company?.ownerId ??
        (await repo.listStaff()).find((staff) => staff.role === "ADMIN")?.id ??
        null;
    }
    if (notifyStaffId) {
      await repo.createNotification({
        staffUserId: notifyStaffId,
        type: "MENTION",
        title: createdDraft
          ? `Buyer message from ${auth.customer.fullName} - draft brief ${targetBrief.reference}`
          : `New portal message on ${targetBrief.reference}`,
        body: body.slice(0, 240),
        entityType: "BRIEF",
        entityId: targetBrief.id,
        actionUrl: `/admin/briefs/${targetBrief.id}`,
        dedupeKey: `portal-message:${message.id}`,
      });
    }
    const successPath =
      createdDraft || returnTo === "messages"
        ? `/customer/messages?briefId=${encodeURIComponent(targetBrief.id)}`
        : `/customer/briefs/${targetBrief.id}`;
    revalidatePath(`/customer/briefs/${targetBrief.id}`);
    revalidatePath("/customer/briefs");
    revalidatePath("/customer/messages");
    revalidatePath("/customer/dashboard");
    flash(
      successPath,
      createdDraft
        ? `Message sent. Draft brief ${targetBrief.reference} was created - complete its requirement details whenever you are ready.`
        : "Message sent to the Rexyl desk.",
    );
  } catch (error) {
    unstable_rethrow(error);
    flash(errorBack, error instanceof Error ? error.message : "The message could not be sent.", "error");
  }
}
