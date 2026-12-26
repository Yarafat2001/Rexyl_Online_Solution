import { filterCreateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const categoryId = url.searchParams.has("categoryId")
    ? (url.searchParams.get("categoryId") || null)
    : undefined;
  return ok({ filters: auth.store.listFilters(categoryId) });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.filter.manage", { write: true });
  if (!auth.ok) return auth.response;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = filterCreateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid filter definition.");
  }
  try {
    const filter = await auth.store.createFilter(auth.staff, parsed.data);
    return ok({ filter }, { status: 201 });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
