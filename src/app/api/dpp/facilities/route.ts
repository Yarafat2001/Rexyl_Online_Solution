import { newDppFacilitySchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { created, fail, fieldErrors, ok, readJson } from "@/lib/http";
import { z } from "zod";

export async function GET(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.restricted.read");
  if (!isDppStaffContext(context)) return context;
  const partyId = new URL(request.url).searchParams.get("partyId") ?? undefined;
  if (partyId && !z.uuid().safeParse(partyId).success) {
    return fail(request, 400, "INVALID_ID", "The party ID is invalid.");
  }
  const facilities = await context.repo.listDppFacilities(partyId);
  await auditDppChange(context, request, {
    action: "dpp.facilities.restricted_read",
    entityType: "DPP_FACILITY",
    after: { recordCount: facilities.length },
  });
  return ok({ facilities });
}

export async function POST(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = newDppFacilitySchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some facility fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const facility = await context.repo.createDppFacility({ ...parsed.data, createdBy: context.staff.id });
    await auditDppChange(context, request, {
      action: "dpp.facility.created",
      entityType: "DPP_FACILITY",
      entityId: facility.id,
      after: { partyId: facility.partyId, name: facility.name, countryCode: facility.countryCode },
    });
    return created({ facility });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
