import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { ok } from "@/lib/http";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.request.submit", { write: true });
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    const updated = await auth.store.cancelCategoryRequest(auth.staff, id);
    return ok({ request: updated });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
