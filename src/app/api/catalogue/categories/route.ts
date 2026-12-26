import { categoryCreateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  const includeHidden = auth.staff.role === "MD";
  return ok({ categories: auth.store.listCategories({ includeHidden }) });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.category.write", { write: true });
  if (!auth.ok) return auth.response;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = categoryCreateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid category data.");
  }
  try {
    const category = await auth.store.createCategory(auth.staff, parsed.data);
    return ok({ category }, { status: 201 });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
