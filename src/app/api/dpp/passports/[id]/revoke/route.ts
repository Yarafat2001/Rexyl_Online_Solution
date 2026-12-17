import { z } from "zod";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { fail, fieldErrors, ok, readJson } from "@/lib/http";

const revokeSchema = z.object({ reason: z.string().trim().min(5).max(1000) });

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.publish", true);
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = revokeSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "A revocation reason is required.", fieldErrors(parsed.error.issues));
  }
  try {
    const before = await context.repo.getDppPassport(id);
    if (!before) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
    const passport = await context.repo.revokeDppPassport({ id, actorId: context.staff.id });
    await auditDppChange(context, request, {
      action: "dpp.passport.revoked",
      entityType: "DPP_PASSPORT",
      entityId: id,
      before: { publicationStatus: before.publicationStatus, verificationStatus: before.verificationStatus },
      after: { publicationStatus: passport.publicationStatus, verificationStatus: passport.verificationStatus, reason: parsed.data.reason },
    });
    return ok({ passport });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
