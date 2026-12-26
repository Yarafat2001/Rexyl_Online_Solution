import { requireCatalogueApi } from "@/lib/catalogue-api";
import { ok } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "audit.read");
  if (!auth.ok) return auth.response;
  const rawLimit = Number(new URL(request.url).searchParams.get("limit") ?? "60");
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.round(rawLimit))) : 60;
  const logs = await auth.store.listAuditLogs(limit);
  return ok({ logs });
}
