import {
  buildCategoryPath,
  normalizeBrandDisplayName,
  productCategoryIds,
  type CatalogueCategory,
  type CatalogueProduct,
} from "@/domain/catalogue";
import { getCatalogueStore } from "@/lib/catalogue-store";
import type { CategoryCode } from "@/content/categories";
import {
  resolveColorSwatch,
  type PublicCatalogueProduct,
  type PublicCatalogueSnapshot,
} from "@/lib/catalogue-public-types";

export {
  COLOR_SWATCH_MAP,
  resolveColorSwatch,
  STOCK_PUBLIC_META,
  type PublicCatalogueProduct,
  type PublicCatalogueSnapshot,
} from "@/lib/catalogue-public-types";

/**
 * Aligns any public catalogue product back to Rexyl's sourcing brief category
 * code so "Start a sourcing brief" prefills `/brief` accurately.
 */
export function briefCategoryForProduct(product: CatalogueProduct, categoriesById: Map<string, CatalogueCategory>): CategoryCode {
  for (const categoryId of productCategoryIds(product)) {
    const path = buildCategoryPath(categoryId, categoriesById);
    const rootId = path[0]?.id ?? "";
    if (rootId === "cat-knits" || rootId === "cat-knit") return "KNITS";
    if (rootId === "cat-woven") return "WOVEN";
    if (rootId === "cat-denim") return "DENIM";
    if (rootId === "cat-sweaters") return "SWEATERS";
  }
  return "OTHER";
}

/**
 * Maps each Rexyl `/capabilities/[slug]` route directly to the aligned 6-parent
 * catalogue categories and certified product lines with zero ambiguity.
 */
export function filterProductsForCapabilitySlug(
  slug: string,
  products: CatalogueProduct[],
  categories: CatalogueCategory[],
): CatalogueProduct[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const normalized = slug.toLowerCase();

  return products.filter((product) => {
    const categoryIds = productCategoryIds(product);
    const rootIds = new Set(
      categoryIds
        .map((categoryId) => buildCategoryPath(categoryId, byId)[0]?.id ?? "")
        .filter(Boolean),
    );
    const certs = (product.attributes.certified_materials ?? []).join(" ").toLowerCase();
    const haystack = `${product.name} ${product.description} ${certs}`.toLowerCase();

    switch (normalized) {
      case "knits":
        return rootIds.has("cat-knits") || rootIds.has("cat-knit");
      case "woven":
        return rootIds.has("cat-woven");
      case "denim":
        return rootIds.has("cat-denim");
      case "sweaters":
        return rootIds.has("cat-sweaters");
      case "workwear":
        return rootIds.has("cat-workwear");
      case "terry-towels":
        return rootIds.has("cat-terry-towel") || categoryIds.some((id) => id.startsWith("cat-home-accessories-terry"));
      case "organic-cotton":
        return haystack.includes("organic") || certs.includes("gots");
      case "fair-trade":
        return haystack.includes("fair-trade") || certs.includes("fair-trade") || certs.includes("gots");
      default:
        return false;
    }
  });
}

export function buildBriefPrefillHref(
  product: CatalogueProduct,
  categoriesById: Map<string, CatalogueCategory>,
  selected?: { color?: string | null; size?: string | null; variantSku?: string | null },
): string {
  const category = briefCategoryForProduct(product, categoriesById);
  const fabric =
    product.technicalSpecs["Fabric weight"] ??
    product.technicalSpecs["Main fabric"] ??
    product.technicalSpecs["Fabric"] ??
    product.technicalSpecs["Composition"] ??
    "";
  const variantBits = [
    selected?.variantSku ? `SKU ${selected.variantSku}` : `Master SKU ${product.sku}`,
    selected?.color ? `Color: ${selected.color}` : null,
    selected?.size ? `Size: ${selected.size}` : null,
  ].filter(Boolean);

  const notes = `Catalogue style inquiry: ${product.name} (${variantBits.join(", ")}). Please share written quotation, MOQ, sampling plan and lead time.`;

  const params = new URLSearchParams({ category, notes });
  if (fabric) params.set("fabric", fabric);
  return `/brief?${params.toString()}`;
}

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL", "5XL"];
function sortSizesCanonically(list: string[]): string[] {
  return [...list].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.toUpperCase());
    const ib = SIZE_ORDER.indexOf(b.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

type PublicCache = { store: ReturnType<typeof getCatalogueStore>; version: number; snapshot: PublicCatalogueSnapshot };
let cachedPublicSnapshot: PublicCache | null = null;

/**
 * Strictly public projection of the live catalogue (O(1) cached by store instance & version):
 * - Never includes hidden/deleted categories (or children of hidden categories)
 * - Never includes DRAFT, ARCHIVED, hidden, or deleted products
 * - Never exposes internal staff IDs, audit logs, or admin metadata
 */
export function getPublicCatalogueSnapshot(): PublicCatalogueSnapshot {
  const store = getCatalogueStore();
  if (cachedPublicSnapshot && cachedPublicSnapshot.store === store && cachedPublicSnapshot.version === store.version) {
    return cachedPublicSnapshot.snapshot;
  }
  const rawVisibleCats = store.listCategories({ includeHidden: false, includeDeleted: false });
  const visibleMap = new Map(rawVisibleCats.map((c) => [c.id, c]));

  // Drop nodes whose parent/ancestor is hidden so hiding a main category hides its whole branch publicly.
  const categories = rawVisibleCats.filter((cat) => {
    let cursor: string | null = cat.parentId;
    const seen = new Set<string>();
    while (cursor) {
      if (seen.has(cursor)) return false;
      seen.add(cursor);
      const parent = visibleMap.get(cursor);
      if (!parent) return false;
      cursor = parent.parentId;
    }
    return true;
  });

  const activeCatById = new Map(categories.map((c) => [c.id, c]));
  const brands = store.listBrands({ includeInactive: false });
  const brandById = new Map(brands.map((b) => [b.id, b]));
  const filters = store.listFilters().filter((f) => f.isActive && (!f.categoryId || activeCatById.has(f.categoryId)));

  const rawProducts = store
    .listProducts({ status: "PUBLISHED" })
    .filter((p) => p.isVisible && !p.deletedAt)
    .map((product) => ({
      product,
      memberIds: productCategoryIds(product).filter((categoryId) => activeCatById.has(categoryId)),
    }))
    .filter((entry) => entry.memberIds.length > 0);

  // Count unique products per category branch (each style counted once per branch)
  const catProductCounts = new Map<string, number>();
  for (const { memberIds } of rawProducts) {
    const counted = new Set<string>();
    for (const memberId of memberIds) {
      let cur: string | null = memberId;
      while (cur && !counted.has(cur)) {
        counted.add(cur);
        cur = activeCatById.get(cur)?.parentId ?? null;
      }
    }
    for (const categoryId of counted) {
      catProductCounts.set(categoryId, (catProductCounts.get(categoryId) ?? 0) + 1);
    }
  }

  const colorCounts = new Map<string, number>();
  const sizeCounts = new Map<string, number>();
  const userCounts = new Map<string, number>();
  const classCounts = new Map<string, number>();
  const certCounts = new Map<string, number>();

  const products: PublicCatalogueProduct[] = rawProducts.map(({ product, memberIds }) => {
    const primaryCategoryId = activeCatById.has(product.categoryId) ? product.categoryId : memberIds[0]!;
    const categoryIds = [primaryCategoryId, ...memberIds.filter((id) => id !== primaryCategoryId)];
    const pathNodes = buildCategoryPath(primaryCategoryId, activeCatById);
    const rootNode = pathNodes[0];

    const colorNames = Array.from(
      new Set([
        ...(product.attributes.colors ?? []),
        ...product.variants.map((v) => v.color).filter((v): v is string => Boolean(v)),
      ]),
    );
    const sizes = sortSizesCanonically(
      Array.from(
        new Set([
          ...(product.attributes.size ?? []),
          ...product.variants.map((v) => v.size).filter((v): v is string => Boolean(v)),
        ]),
      ),
    );

    for (const c of colorNames) colorCounts.set(c, (colorCounts.get(c) ?? 0) + 1);
    for (const s of sizes) sizeCounts.set(s, (sizeCounts.get(s) ?? 0) + 1);
    for (const u of product.attributes.user ?? []) userCounts.set(u, (userCounts.get(u) ?? 0) + 1);
    for (const cl of product.attributes.classification ?? []) classCounts.set(cl, (classCounts.get(cl) ?? 0) + 1);
    for (const cert of product.attributes.certified_materials ?? []) certCounts.set(cert, (certCounts.get(cert) ?? 0) + 1);

    const brand = product.brandId ? brandById.get(product.brandId) : null;

    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      categoryId: primaryCategoryId,
      categoryIds,
      categoryPath: pathNodes.map((n) => ({ id: n.id, name: n.name, slug: n.slug, depth: n.depth })),
      rootCategoryId: rootNode?.id ?? primaryCategoryId,
      rootCategoryName: rootNode?.name ?? "Catalogue",
      brandId: brand?.id ?? null,
      brandName: brand ? normalizeBrandDisplayName(brand.name) : null,
      description: product.description,
      technicalSpecs: product.technicalSpecs,
      attributes: product.attributes,
      colors: colorNames.map((name) => ({ name, ...resolveColorSwatch(name) })),
      sizes,
      stockStatus: product.stockStatus,
      stockQuantity: product.stockQuantity,
      isNewArrival: (product.attributes.new_arrival ?? []).some((v) => v.toLowerCase() === "yes" || v.toLowerCase() === "true"),
      images: product.images.map((img) => ({
        id: img.id,
        imageUrl: img.imageUrl,
        imageAlt: img.imageAlt,
        isPrimary: img.isPrimary,
      })),
      variants: product.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        color: v.color,
        size: v.size,
        stockQuantity: v.stockQuantity,
        stockStatus: v.stockStatus,
      })),
      briefHref: buildBriefPrefillHref(product, activeCatById),
    };
  });

  const brandProductCounts = new Map<string, number>();
  for (const p of products) {
    if (p.brandId) brandProductCounts.set(p.brandId, (brandProductCounts.get(p.brandId) ?? 0) + 1);
  }

  const snapshot: PublicCatalogueSnapshot = {
    categories: categories.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      name: c.name,
      slug: c.slug,
      depth: c.depth,
      description: c.description,
      imageUrl: c.imageUrl,
      imageAlt: c.imageAlt,
      productCount: catProductCounts.get(c.id) ?? 0,
    })),
    brands: brands.map((b) => ({
      id: b.id,
      name: normalizeBrandDisplayName(b.name),
      slug: b.slug,
      description: b.description,
      productCount: brandProductCounts.get(b.id) ?? 0,
    })),
    filters: filters.map((f) => ({
      id: f.id,
      code: f.code,
      label: f.label,
      categoryId: f.categoryId,
      inputType: f.inputType,
      options: f.options,
    })),
    products,
    facets: {
      colors: Array.from(colorCounts.entries())
        .map(([name, count]) => ({ name, ...resolveColorSwatch(name), count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      sizes: Array.from(sizeCounts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
      users: Array.from(userCounts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count),
      classifications: Array.from(classCounts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
      certifications: Array.from(certCounts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
    },
  };
  cachedPublicSnapshot = { store, version: store.version, snapshot };
  return snapshot;
}

export function getPublicProductBySlug(slug: string): {
  product: PublicCatalogueProduct;
  related: PublicCatalogueProduct[];
  snapshot: PublicCatalogueSnapshot;
} | null {
  const snapshot = getPublicCatalogueSnapshot();
  const product = snapshot.products.find((p) => p.slug === slug);
  if (!product) return null;

  const productCategorySet = new Set(product.categoryIds ?? [product.categoryId]);
  const related = snapshot.products
    .filter(
      (p) =>
        p.id !== product.id &&
        ((p.categoryIds ?? [p.categoryId]).some((categoryId) => productCategorySet.has(categoryId)) ||
          p.rootCategoryId === product.rootCategoryId),
    )
    .slice(0, 4);

  return { product, related, snapshot };
}
