import { categoryDeleteSchema, categoryUpdateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const category = auth.store.getCategory(id);
  if (!category || (auth.staff.role !== "MD" && !category.isVisible)) {
    return fail(request, 404, "CATEGORY_NOT_FOUND", "Category not found.");
  }
  return ok({ category });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.category.write", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = categoryUpdateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid category update.");
  }
  try {
    const category = await auth.store.updateCategory(auth.staff, id, parsed.data);
    return ok({ category });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.category.delete", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = categoryDeleteSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "CONFIRMATION_REQUIRED", parsed.error.issues[0]?.message ?? "Super Admin confirmation is required.");
  }
  try {
    const result = await auth.store.deleteCategory(auth.staff, id, parsed.data);
    return ok(result);
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
