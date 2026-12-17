import { newDppProductSchema } from "@/domain/dpp";
import { auditDppChange, dppExpectedFailure, dppStaffContext, isDppStaffContext } from "@/lib/dpp-api";
import { created, fail, fieldErrors, ok, readJson } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.read");
  if (!isDppStaffContext(context)) return context;
  const products = await context.repo.listDppProducts();
  return ok({
    products: products.map(({ id, gtin, sku, styleCode, productName, createdAt }) => ({
      id,
      gtin,
      sku,
      styleCode,
      productName,
      createdAt,
    })),
  });
}

export async function POST(request: Request): Promise<Response> {
  const context = await dppStaffContext(request, "dpp.write", true);
  if (!isDppStaffContext(context)) return context;
  const body = await readJson<unknown>(request);
  if (!body.ok) return body.response;
  const parsed = newDppProductSchema.safeParse(body.value);
  if (!parsed.success) {
    return fail(request, 422, "VALIDATION_FAILED", "Some product fields need attention.", fieldErrors(parsed.error.issues));
  }
  try {
    const product = await context.repo.createDppProduct({ ...parsed.data, createdBy: context.staff.id });
    await auditDppChange(context, request, {
      action: "dpp.product.created",
      entityType: "DPP_PRODUCT",
      entityId: product.id,
      after: { gtin: product.gtin, sku: product.sku, styleCode: product.styleCode },
    });
    return created({
      product: { id: product.id, gtin: product.gtin, sku: product.sku, styleCode: product.styleCode, productName: product.productName },
    });
  } catch (error) {
    const response = dppExpectedFailure(request, error);
    if (response) return response;
    throw error;
  }
}
