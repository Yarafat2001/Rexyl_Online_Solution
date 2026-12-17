import { newDppMaterialSchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { created, fail, fieldErrors, readJson } from "@/lib/http";
import { z } from "zod";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = newDppMaterialSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some material fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const material = await context.repo.addDppMaterial({
      ...parsed.data,
      passportId: id,
      createdBy: context.staff.id,
    });
    await auditDppChange(context, request, {
      action: "dpp.material.added",
      entityType: "DPP_MATERIAL",
      entityId: material.id,
      after: { passportId: id, materialName: material.materialName, fibreName: material.fibreName, percentage: material.percentage },
    });
    return created({ material });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
