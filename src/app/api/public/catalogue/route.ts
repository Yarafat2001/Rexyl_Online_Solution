import { ok } from "@/lib/http";
import { getPublicCatalogueSnapshot } from "@/lib/catalogue-public";
import { descendantIds } from "@/domain/catalogue";
import { getCatalogueStore } from "@/lib/catalogue-store";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const categoryParam = url.searchParams.get("category")?.trim() || "";
  const brandParam = url.searchParams.get("brand")?.trim() || "";
  const colorParam = url.searchParams.get("color")?.trim().toLowerCase() || "";
  const sizeParam = url.searchParams.get("size")?.trim().toLowerCase() || "";
  const query = url.searchParams.get("q")?.trim().toLowerCase() || "";

  const snapshot = getPublicCatalogueSnapshot();
  let products = snapshot.products;

  if (categoryParam) {
    const activeCats = getCatalogueStore().listCategories({ includeHidden: false, includeDeleted: false });
    const target = activeCats.find((c) => c.id === categoryParam || c.slug === categoryParam);
    if (target) {
      const allowed = descendantIds(target.id, activeCats);
      allowed.add(target.id);
      products = products.filter((p) => allowed.has(p.categoryId));
    } else {
      products = [];
    }
  }
  if (brandParam) {
    products = products.filter((p) => p.brandId === brandParam || p.brandName?.toLowerCase() === brandParam.toLowerCase());
  }
  if (colorParam) {
    products = products.filter((p) => p.colors.some((c) => c.name.toLowerCase() === colorParam));
  }
  if (sizeParam) {
    products = products.filter((p) => p.sizes.some((s) => s.toLowerCase() === sizeParam));
  }
  if (query) {
    products = products.filter((p) =>
      [p.name, p.sku, p.description, p.brandName ?? "", ...p.categoryPath.map((n) => n.name)].some((field) =>
        field.toLowerCase().includes(query),
      ),
    );
  }

  return ok(
    {
      categories: snapshot.categories,
      brands: snapshot.brands,
      filters: snapshot.filters,
      facets: snapshot.facets,
      products,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
      },
    },
  );
}
