import { auditDppChange, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { fail, ok } from "@/lib/http";
import { z } from "zod";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.restricted.read");
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const passport = await context.repo.getDppPassport(id);
  if (!passport) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
  await auditDppChange(context, request, {
    action: "dpp.passport.restricted_read",
    entityType: "DPP_PASSPORT",
    entityId: id,
    after: { recordCount: passport.traceability.length + passport.certificates.length },
  });
  return ok({ passport });
}
