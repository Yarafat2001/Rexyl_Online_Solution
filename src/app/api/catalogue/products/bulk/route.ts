import { z } from "zod";
import { STOCK_STATUSES } from "@/domain/catalogue";
import { handleCatalogueError, requireCatalogueApi } from "@/lib/catalogue-api";
import { fail, ok } from "@/lib/http";

const bulkProductSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Select at least one product.").max(100),
  action: z.enum(["publish", "draft", "set_stock", "reassign_category", "delete"]),
  stockStatus: z.enum(STOCK_STATUSES).optional(),
  targetCategoryId: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return fail(request, 400, "INVALID_JSON", "Invalid JSON payload.");
  }

  const parsed = bulkProductSchema.safeParse(raw);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid bulk request.");
  }

  // Strictly enforce Super Admin permission for bulk delete; Admin allowed for product operations.
  const requiredPerm = parsed.data.action === "delete" ? "catalogue.product.delete" : "catalogue.product.write";
  const gate = await requireCatalogueApi(request, requiredPerm, { write: true });
  if (!gate.ok) return gate.response;

  try {
    const result = await gate.store.bulkUpdateProducts(gate.staff, parsed.data);
    return ok(result);
  } catch (error) {
    return handleCatalogueError(request, error);
  }
}
