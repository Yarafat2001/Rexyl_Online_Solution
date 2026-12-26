import { categoryRequestCreateSchema, REQUEST_STATUSES, type CategoryRequestStatus } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;
  const rawStatus = new URL(request.url).searchParams.get("status");
  const status = rawStatus && (REQUEST_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as CategoryRequestStatus)
    : undefined;
  return ok({ requests: auth.store.listCategoryRequests(status) });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.request.submit", { write: true });
  if (!auth.ok) return auth.response;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = categoryRequestCreateSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Invalid category request.");
  }
  try {
    const created = await auth.store.submitCategoryRequest(auth.staff, parsed.data);
    return ok({ request: created }, { status: 201 });
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
