import { brandUpdateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.brand.manage", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = brandUpdateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid brand update.");
  }
  try {
    const brand = await auth.store.updateBrand(auth.staff, id, parsed.data);
    return ok({ brand });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.brand.manage", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    await auth.store.deleteBrand(auth.staff, id);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
