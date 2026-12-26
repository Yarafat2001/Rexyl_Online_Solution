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
  const subject = text(form, "subject");
  const body = text(form, "body");
  const back = briefId ? `/customer/briefs/${briefId}` : "/customer/messages";
  if (body.length < 10) flash(back, "Write a message of at least ten characters.", "error");
  if (body.length > 8000) flash(back, "Keep the message under 8,000 characters.", "error");
  try {
    const repo = await getRepo();
    const brief = await repo.getBrief(briefId);
    if (!brief || !ownsCompany(auth, brief.companyId)) flash("/customer/messages", "Brief not found.", "error");
    const message = await repo.addMessage({
      briefId: brief.id,
      direction: "INBOUND",
      channel: "PORTAL",
      authorType: "BUYER",
      authorId: auth.customer.id,
      subject: subject || `Portal message — ${brief.reference}`,
      bodyText: body,
      deliveryStatus: "DELIVERED",
    });
    await repo.audit({
      actorType: "buyer",
      actorId: auth.customer.id,
      action: "customer.message_sent",
      entityType: "BRIEF",
      entityId: brief.id,
      after: { messageId: message.id, channel: "PORTAL" },
    });
    if (brief.ownerId) {
      await repo.createNotification({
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
    revalidatePath(back);
    revalidatePath("/customer/messages");
    revalidatePath("/customer/dashboard");
    flash(back, "Message sent to the Rexyl desk.");
  } catch (error) {
    unstable_rethrow(error);
    flash(back, error instanceof Error ? error.message : "The message could not be sent.", "error");
  }
}
