import { currentStaff } from "@/lib/auth";
import { can } from "@/domain/permissions";
import { getRepo } from "@/lib/repo-index";
import { getCatalogueStoreReady } from "@/lib/catalogue-store";
import { fail } from "@/lib/http";

export async function GET(request: Request): Promise<Response> {
  const staff = await currentStaff();
  if (!staff) return fail(request, 401, "UNAUTHENTICATED", "Sign in as Super Admin to export a backup.");
  if (staff.role !== "MD" || !can(staff.role, "export.run")) {
    return fail(request, 403, "FORBIDDEN", "Only the Super Admin (MD/CEO) can export a full system backup.");
  }

  const repo = await getRepo();
  const store = await getCatalogueStoreReady();
  const [companies, briefs, contacts, tasks, activities] = await Promise.all([
    repo.listCompanies(),
    repo.listBriefs({ limit: 500 }),
    repo.listContacts(),
    repo.listTasks({ limit: 500 }),
    repo.listActivities({ limit: 500 }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    exportedBy: { id: staff.id, email: staff.email, role: staff.role },
    storageAdapter: repo.kind,
    counts: {
      companies: companies.length,
      briefs: briefs.items.length,
      contacts: contacts.length,
      tasks: tasks.length,
      activities: activities.length,
      catalogueProducts: store.listProducts().length,
      catalogueCategories: store.listCategories({ includeHidden: true }).length,
    },
    data: {
      companies,
      briefs: briefs.items,
      contacts,
      tasks,
      activities,
      catalogue: {
        categories: store.listCategories({ includeHidden: true }),
        brands: store.listBrands({ includeInactive: true }),
        filters: store.listFilters(),
        products: store.listProducts(),
        requests: store.listCategoryRequests(),
      },
    },
  };

  await repo.audit({
    actorType: "staff",
    actorId: staff.id,
    action: "system.backup_exported",
    entityType: "STAFF",
    entityId: staff.id,
    after: payload.counts,
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="rexyl-backup-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
}
