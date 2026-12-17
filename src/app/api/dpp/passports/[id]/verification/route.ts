import { dppSectionStatus, dppVerificationSchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { fail, fieldErrors, ok, readJson } from "@/lib/http";
import { z } from "zod";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.verify", true);
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = dppVerificationSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some verification fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const before = await context.repo.getDppPassport(id);
    if (!before) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
    const passport = await context.repo.setDppPassportSectionStatus({
      id,
      actorId: context.staff.id,
      section: parsed.data.section,
      status: parsed.data.status,
    });
    await auditDppChange(context, request, {
      action: "dpp.section.verified",
      entityType: "DPP_PASSPORT",
      entityId: id,
      before: { section: parsed.data.section, status: dppSectionStatus(before, parsed.data.section) },
      after: { section: parsed.data.section, status: parsed.data.status, reason: parsed.data.reason },
    });
    return ok({ passport });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
