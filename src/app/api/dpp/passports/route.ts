import { newDppPassportSchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { created, fail, fieldErrors, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.read");
  if (!isDppStaffContext(context)) return context;
  const rawLimit = new URL(request.url).searchParams.get("limit");
  const requestedLimit = rawLimit ? Number(rawLimit) : 100;
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 200) {
    return fail(request, 400, "INVALID_LIMIT", "Limit must be an integer between 1 and 200.");
  }
  const passports = await context.repo.listDppPassports(requestedLimit);
  return ok({
    passports: passports.map((passport) => ({
      id: passport.id,
      gtin: passport.product.gtin,
      sku: passport.product.sku,
      styleCode: passport.product.styleCode,
      productName: passport.product.productName,
      batchLot: passport.batchLot,
      publicationStatus: passport.publicationStatus,
      verificationStatus: passport.verificationStatus,
      createdAt: passport.createdAt,
      updatedAt: passport.updatedAt,
    })),
  });
}

export async function POST(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = newDppPassportSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some passport fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const passport = await context.repo.createDppPassport({ ...parsed.data, createdBy: context.staff.id });
    await auditDppChange(context, request, {
      action: "dpp.passport.created",
      entityType: "DPP_PASSPORT",
      entityId: passport.id,
      after: {
        productId: passport.productId,
        batchLot: passport.batchLot,
        orderId: passport.orderId,
        briefId: passport.briefId,
        schemaVersion: passport.schemaVersion,
      },
    });
    return created({ passport }, `/api/dpp/passports/${passport.id}`);
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
