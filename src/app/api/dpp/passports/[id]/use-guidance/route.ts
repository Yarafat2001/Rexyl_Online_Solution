import { dppUseGuidanceSchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { fail, fieldErrors, ok, readJson } from "@/lib/http";
import { z } from "zod";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = dppUseGuidanceSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some use or circularity fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const before = await context.repo.getDppPassport(id);
    if (!before) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
    const guidance = await context.repo.upsertDppUseGuidance({
      ...parsed.data,
      passportId: id,
      actorId: context.staff.id,
    });
    await auditDppChange(context, request, {
      action: "dpp.use_guidance.updated",
      entityType: "DPP_PASSPORT",
      entityId: id,
      before: { useCircularityStatus: before.useCircularityStatus },
      after: { useCircularityStatus: "pending_verification", guidanceId: guidance.id },
    });
    return ok({ guidance });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
