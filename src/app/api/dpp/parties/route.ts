import { newDppPartySchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { created, fail, fieldErrors, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.restricted.read");
  if (!isDppStaffContext(context)) return context;
  const parties = await context.repo.listDppParties();
  await auditDppChange(context, request, {
    action: "dpp.parties.restricted_read",
    entityType: "DPP_PARTY",
    after: { recordCount: parties.length },
  });
  return ok({ parties });
}

export async function POST(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = newDppPartySchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some party fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const party = await context.repo.createDppParty({ ...parsed.data, createdBy: context.staff.id });
    await auditDppChange(context, request, {
      action: "dpp.party.created",
      entityType: "DPP_PARTY",
      entityId: party.id,
      after: { partyKind: party.partyKind, name: party.name, countryCode: party.countryCode },
    });
    return created({ party });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
