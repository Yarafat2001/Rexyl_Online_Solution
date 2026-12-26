import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { ok } from "@/lib/http";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.category.delete");
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    const impact = auth.store.inspectCategoryImpact(id);
    return ok({ impact });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
