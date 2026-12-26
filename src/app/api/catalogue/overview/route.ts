import { can } from "@/domain/permissions";
import { requireCatalogueApi } from "@/lib/catalogue-api";
import { ok } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireCatalogueApi(request, "catalogue.read");
  if (!auth.ok) return auth.response;

  const isSuperAdmin = auth.staff.role === "MD";
  const categories = auth.store.listCategories({ includeHidden: isSuperAdmin });
  const brands = auth.store.listBrands({ includeInactive: isSuperAdmin });
  const filters = auth.store.listFilters();
  const products = auth.store.listProducts();
  const requests = auth.store.listCategoryRequests();
  const report = auth.store.report();
  const auditLogs = can(auth.staff.role, "audit.read")
    ? await auth.store.listAuditLogs(40)
    : [];

  return ok({
    role: auth.staff.role,
    capabilities: {
      canManageCategories: can(auth.staff.role, "catalogue.category.write"),
      canDeleteCategories: can(auth.staff.role, "catalogue.category.delete"),
      canManageBrands: can(auth.staff.role, "catalogue.brand.manage"),
      canManageFilters: can(auth.staff.role, "catalogue.filter.manage"),
      canReviewRequests: can(auth.staff.role, "catalogue.request.review"),
      canSubmitRequests: can(auth.staff.role, "catalogue.request.submit"),
      canManageProducts: can(auth.staff.role, "catalogue.product.write"),
      canDeleteProducts: can(auth.staff.role, "catalogue.product.delete"),
      canViewAudit: can(auth.staff.role, "audit.read"),
    },
    categories,
    brands,
    filters,
    products,
    requests,
    report,
    auditLogs,
  });
}
