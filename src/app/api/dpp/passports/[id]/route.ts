import { publicDppProjection, updateDppPassportSchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { fail, fieldErrors, ok, readJson } from "@/lib/http";
import { z } from "zod";

const idSchema = z.uuid();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.read");
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const passport = await context.repo.getDppPassport(id);
  if (!passport) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
  return ok({
    passportId: passport.id,
    publicationStatus: passport.publicationStatus,
    publishedAt: passport.publishedAt,
    schema_version: passport.schemaVersion,
    data: publicDppProjection(passport),
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = updateDppPassportSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some passport fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const before = await context.repo.getDppPassport(id);
    if (!before) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
    const passport = await context.repo.updateDppPassportDraft({
      id,
      actorId: context.staff.id,
      ...parsed.data,
    });
    await auditDppChange(context, request, {
      action: "dpp.passport.updated",
      entityType: "DPP_PASSPORT",
      entityId: id,
      before: { productionDate: before.productionDate, fabricWeightGsm: before.fabricWeightGsm },
      after: { productionDate: passport.productionDate, fabricWeightGsm: passport.fabricWeightGsm },
    });
    return ok({ passport });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
