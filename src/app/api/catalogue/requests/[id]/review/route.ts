import { categoryRequestReviewSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.request.review", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = categoryRequestReviewSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Provide a decision and review comment.");
  }
  try {
    const result = await auth.store.reviewCategoryRequest(auth.staff, id, parsed.data);
    return ok(result);
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
