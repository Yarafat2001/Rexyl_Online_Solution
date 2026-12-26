import { filterUpdateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.filter.manage", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = filterUpdateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid filter update.");
  }
  try {
    const filter = await auth.store.updateFilter(auth.staff, id, parsed.data);
    return ok({ filter });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.filter.manage", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    await auth.store.deleteFilter(auth.staff, id);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
