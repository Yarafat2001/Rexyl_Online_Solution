import type { Metadata } from "next";
import { can } from "@/domain/permissions";
import { requirePermission } from "@/lib/auth";
import { getCatalogueStore } from "@/lib/catalogue-store";
import { CatalogueWorkspace } from "@/components/catalogue/catalogue-workspace";

export const metadata: Metadata = {
  title: "Catalogue Management — Rexyl Admin",
  robots: { index: false, follow: false },
};

export default async function AdminCataloguePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requirePermission("catalogue.read", "/admin/catalogue");
  const params = await searchParams;
  const rawTab = typeof params.tab === "string" ? params.tab : undefined;
  const store = getCatalogueStore();
  const isSuperAdmin = staff.role === "MD";

  const categories = store.listCategories({ includeHidden: isSuperAdmin });
  const brands = store.listBrands({ includeInactive: isSuperAdmin });
  const filters = store.listFilters();
  const products = store.listProducts();
  const requests = store.listCategoryRequests();
  const report = store.report();
  const auditLogs = can(staff.role, "audit.read") ? await store.listAuditLogs(50) : [];

  return (
    <CatalogueWorkspace
      initialTab={rawTab}
      staff={{ id: staff.id, fullName: staff.fullName, role: staff.role }}
      capabilities={{
        canManageCategories: can(staff.role, "catalogue.category.write"),
        canDeleteCategories: can(staff.role, "catalogue.category.delete"),
        canManageBrands: can(staff.role, "catalogue.brand.manage"),
        canManageFilters: can(staff.role, "catalogue.filter.manage"),
        canReviewRequests: can(staff.role, "catalogue.request.review"),
        canSubmitRequests: can(staff.role, "catalogue.request.submit"),
        canManageProducts: can(staff.role, "catalogue.product.write"),
        canDeleteProducts: can(staff.role, "catalogue.product.delete"),
        canViewAudit: can(staff.role, "audit.read"),
      }}
      initialData={{
        categories,
        brands,
        filters,
        products,
        requests,
        report,
        auditLogs,
      }}
    />
  );
}
