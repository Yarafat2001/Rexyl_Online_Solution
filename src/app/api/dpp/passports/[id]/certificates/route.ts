import { newDppCertificateSchema } from "@/domain/dpp";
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
  const parsed = newDppCertificateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some certificate fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const certificate = await context.repo.addDppCertificate({
      ...parsed.data,
      passportId: id,
      createdBy: context.staff.id,
    });
    await auditDppChange(context, request, {
      action: "dpp.certificate.added",
      entityType: "DPP_CERTIFICATE",
      entityId: certificate.id,
      after: {
        passportId: id,
        certificateType: certificate.certificateType,
        verificationStatus: certificate.verificationStatus,
        hasEvidence: Boolean(certificate.evidenceUrl || certificate.documentId || certificate.sha256Hash),
      },
    });
    return created({ certificate });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
