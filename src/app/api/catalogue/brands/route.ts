import { brandCreateSchema } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  return ok({ brands: auth.store.listBrands({ includeInactive: auth.staff.role === "MD" }) });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.brand.manage", { write: true });
  if (!auth.ok) return auth.response;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = brandCreateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid brand payload.");
  }
  try {
    const brand = await auth.store.createBrand(auth.staff, parsed.data);
    return ok({ brand }, { status: 201 });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
