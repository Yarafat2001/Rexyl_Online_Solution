import { productUpdateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const product = auth.store.getProduct(id);
  if (!product) return fail(request, 404, "PRODUCT_NOT_FOUND", "Product not found.");
  return ok({ product });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.product.write", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = productUpdateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid product update.");
  }
  try {
    const product = await auth.store.updateProduct(auth.staff, id, parsed.data);
    return ok({ product });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.product.delete", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    await auth.store.deleteProduct(auth.staff, id);
    return ok({ deleted: true, id });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
