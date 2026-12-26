import { productCreateSchema, PRODUCT_STATUSES, STOCK_STATUSES, type ProductStatus, type StockStatus } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const rawStatus = url.searchParams.get("status");
  const rawStock = url.searchParams.get("stockStatus");
  const status = rawStatus && (PRODUCT_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as ProductStatus)
    : undefined;
  const stockStatus = rawStock && (STOCK_STATUSES as readonly string[]).includes(rawStock)
    ? (rawStock as StockStatus)
    : undefined;
  const products = auth.store.listProducts({
    categoryId: url.searchParams.get("categoryId") || undefined,
    brandId: url.searchParams.get("brandId") || undefined,
    status,
    stockStatus,
    search: url.searchParams.get("q") || undefined,
  });
  return ok({ products });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.product.write", { write: true });
  if (!auth.ok) return auth.response;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = productCreateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid product data.");
  }
  try {
    const product = await auth.store.createProduct(auth.staff, parsed.data);
    return ok({ product }, { status: 201 });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
