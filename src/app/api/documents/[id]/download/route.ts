import { currentStaff } from "@/lib/auth";
import { can } from "@/domain/permissions";
import { currentCustomer } from "@/lib/customer-auth";
import { getCustomerDocument } from "@/lib/customer-data";
import { ipHash } from "@/lib/http";
import { getRepo } from "@/lib/repo-index";

function safeFilename(value: string): string {
  return value.replace(/[^\w.\- ()]/g, "_").slice(0, 200) || "document.txt";
}

function notFoundResponse(): Response {
  return new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "Document not found." } }), {
    status: 404,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/**
 * Document download authorization.
 *
 * A document is never public and its private `storage_key` is never exposed.
 * Staff must hold `document.read`; customers must be active members of the
 * owning company AND be able to reach the linked business record. Every
 * authorized download writes a `document.accessed` audit event.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const repo = await getRepo();
  const document = await repo.getDocument(id);
  if (!document) return notFoundResponse();

  const staff = await currentStaff();
  let actor: { type: "staff" | "buyer"; id: string } | null = null;
  if (staff) {
    if (!can(staff.role, "document.read")) return new Response(null, { status: 403 });
    actor = { type: "staff", id: staff.id };
  } else {
    const customer = await currentCustomer();
    if (!customer) {
      return new Response(JSON.stringify({ error: { code: "UNAUTHENTICATED", message: "Sign in to download documents." } }), {
        status: 401,
        headers: { "content-type": "application/json", "cache-control": "no-store" },
      });
    }
    const allowed = await getCustomerDocument(repo, customer, id);
    if (!allowed) return notFoundResponse();
    actor = { type: "buyer", id: customer.customer.id };
  }

  await repo.audit({
    actorType: actor.type,
    actorId: actor.id,
    action: "document.accessed",
    entityType: "DOCUMENT",
    entityId: document.id,
    after: { companyId: document.companyId, linkedRecord: Boolean(document.briefId || document.orderId || document.invoiceId || document.quotationRevisionId) },
    ipHash: ipHash(request),
  });

  const body =
    document.contentText ??
    [
      document.title,
      "",
      `File: ${document.filename}`,
      `Type: ${document.mime}`,
      `Size: ${document.sizeBytes} bytes`,
      `Created: ${document.createdAt}`,
      "",
      "This deployment stores document metadata in the database. Binary file storage is not configured, so the document body is not available for download.",
    ].join("\n");

  const filename = safeFilename(document.filename);
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": document.contentText ? `${document.mime.split(";")[0]}; charset=utf-8` : "text/plain; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
