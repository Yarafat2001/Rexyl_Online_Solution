import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { fail, ok } from "@/lib/http";
import { z } from "zod";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.publish", true);
  if (!isDppStaffContext(context)) return context;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return fail(request, 400, "INVALID_ID", "The passport ID is invalid.");
  try {
    const before = await context.repo.getDppPassport(id);
    if (!before) return fail(request, 404, "NOT_FOUND", "DPP passport not found.");
    const passport = await context.repo.publishDppPassport({ id, actorId: context.staff.id });
    await auditDppChange(context, request, {
      action: "dpp.passport.published",
      entityType: "DPP_PASSPORT",
      entityId: id,
      before: { publicationStatus: before.publicationStatus },
      after: { publicationStatus: passport.publicationStatus, publishedAt: passport.publishedAt },
    });
    return ok({ passport });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
