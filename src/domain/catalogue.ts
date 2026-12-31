import { z } from "zod";

/* ------------------------------------------------------------------- types */

export const CATEGORY_NODE_TYPES = ["root", "subcategory", "product_type"] as const;
export type CategoryNodeType = (typeof CATEGORY_NODE_TYPES)[number];

export const PRODUCT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const STOCK_STATUSES = ["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "MADE_TO_ORDER"] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const REQUEST_TYPES = ["NEW_CATEGORY", "CATEGORY_IMAGE_CHANGE"] as const;
export type CategoryRequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;
export type CategoryRequestStatus = (typeof REQUEST_STATUSES)[number];

export const FILTER_INPUT_TYPES = ["select", "multi_select", "boolean", "range"] as const;
export type FilterInputType = (typeof FILTER_INPUT_TYPES)[number];

export type CatalogueCategory = {
  id: string;
  parentId: string | null;
  name: string;
  sourceLabel: string;
  slug: string;
  depth: 1 | 2 | 3;
  nodeType: CategoryNodeType;
  description: string | null;
  sortOrder: number;
  isVisible: boolean;
  imageUrl: string | null;
  imageAlt: string | null;
  bannerUrl: string | null;
  sourceUrl: string | null;
  imageSearchQuery: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CatalogueBrand = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  website: string | null;
  description: string | null;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CatalogueFilter = {
  id: string;
  code: string;
  label: string;
  categoryId: string | null; // null = global / common facet
  inputType: FilterInputType;
  options: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CatalogueProductImage = {
  id: string;
  imageUrl: string;
  imageAlt: string;
  imageSourceUrl: string | null;
  sortOrder: number;
  isPrimary: boolean;
  updatedAt: string;
};

export type CatalogueProductVariant = {
  id: string;
  sku: string;
  color: string | null;
  size: string | null;
  stockQuantity: number;
  stockStatus: StockStatus;
  attributes: Record<string, string>;
};

export type CatalogueProduct = {
  id: string;
  sku: string;
  name: string;
  slug: string;
  categoryId: string;
  /** Extra category placements for the same physical style (e.g. KNIT + WORKWEAR). */
  additionalCategoryIds?: string[];
  brandId: string | null;
  description: string;
  technicalSpecs: Record<string, string>;
  attributes: Record<string, string[]>;
  status: ProductStatus;
  isVisible: boolean;
  stockStatus: StockStatus;
  stockQuantity: number;
  images: CatalogueProductImage[];
  variants: CatalogueProductVariant[];
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CatalogueCategoryRequest = {
  id: string;
  requestType: CategoryRequestType;
  targetCategoryId: string | null;
  requestedName: string;
  parentCategoryId: string | null;
  description: string | null;
  suggestedImageUrl: string | null;
  businessJustification: string;
  status: CategoryRequestStatus;
  requestedBy: string;
  requestedByName: string;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewComment: string | null;
  createdCategoryId: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type CatalogueCategoryImpact = {
  categoryId: string;
  categoryName: string;
  directProductCount: number;
  descendantProductCount: number;
  directChildCount: number;
  totalDescendantCount: number;
  attachedFilterCount: number;
  historicalRequestCount: number;
  canDeleteDirectly: boolean;
  requiresProductReassignment: boolean;
  requiresChildReassignment: boolean;
};

export type CatalogueReport = {
  totalCategories: number;
  activeMainCategories: number;
  activeSubcategories: number;
  activeProductTypes: number;
  hiddenCategories: number;
  totalBrands: number;
  totalFilters: number;
  totalProducts: number;
  publishedProducts: number;
  draftProducts: number;
  archivedProducts: number;
  totalVariants: number;
  lowOrOutOfStockProducts: number;
  productsWithoutImages: number;
  pendingRequests: number;
  approvedRequests: number;
  rejectedRequests: number;
  productsByRootCategory: Array<{ categoryId: string; name: string; count: number }>;
  stockBreakdown: Record<StockStatus, number>;
};

/* ----------------------------------------------------------------- helpers */

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¾]/g, "34")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96) || "item";
}

/**
 * Legacy catalogue imports used the working title "Rexyl SouthWest".
 * Public and internal displays should show only "Rexyl".
 */
export function normalizeBrandDisplayName(name: string): string {
  const normalized = name
    .replace(/\bRexyl\s+South\s*West\b/gi, "Rexyl")
    .replace(/\s+/g, " ")
    .trim();
  return normalized || "Rexyl";
}

export function normalizeBrandCopy(value: string): string {
  return value.replace(/\bRexyl\s+South\s*West\b/gi, "Rexyl").replace(/\s+/g, " ").trim();
}

/**
 * Returns every category a product is placed in: its primary `categoryId`
 * followed by any additional memberships, de-duplicated in order.
 */
export function productCategoryIds(
  product: { categoryId?: string | null; additionalCategoryIds?: readonly string[] | null },
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const raw of [product.categoryId ?? "", ...(product.additionalCategoryIds ?? [])]) {
    const id = typeof raw === "string" ? raw.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

export function productMatchesCategories(
  product: { categoryId?: string | null; additionalCategoryIds?: readonly string[] | null },
  allowedCategoryIds: ReadonlySet<string>,
): boolean {
  return productCategoryIds(product).some((id) => allowedCategoryIds.has(id));
}

export function nodeTypeForDepth(depth: number): CategoryNodeType {
  if (depth <= 1) return "root";
  if (depth === 2) return "subcategory";
  return "product_type";
}

export function buildCategoryPath(
  categoryId: string,
  byId: ReadonlyMap<string, CatalogueCategory>,
): CatalogueCategory[] {
  const trail: CatalogueCategory[] = [];
  const seen = new Set<string>();
  let current = byId.get(categoryId);
  while (current && !seen.has(current.id)) {
    trail.unshift(current);
    seen.add(current.id);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return trail;
}

export function descendantIds(
  rootId: string,
  categories: readonly CatalogueCategory[],
): Set<string> {
  const result = new Set<string>();
  const childrenByParent = new Map<string, string[]>();
  for (const cat of categories) {
    if (cat.deletedAt || !cat.parentId) continue;
    const list = childrenByParent.get(cat.parentId) ?? [];
    list.push(cat.id);
    childrenByParent.set(cat.parentId, list);
  }
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    for (const child of childrenByParent.get(id) ?? []) stack.push(child);
  }
  return result;
}

export function maxSubtreeDepth(
  nodeId: string,
  categories: readonly CatalogueCategory[],
): number {
  const childrenByParent = new Map<string, string[]>();
  for (const cat of categories) {
    if (cat.deletedAt || !cat.parentId) continue;
    const list = childrenByParent.get(cat.parentId) ?? [];
    list.push(cat.id);
    childrenByParent.set(cat.parentId, list);
  }
  const visit = (id: string, depth: number): number => {
    const children = childrenByParent.get(id) ?? [];
    if (children.length === 0) return depth;
    return Math.max(...children.map((child) => visit(child, depth + 1)));
  };
  return visit(nodeId, 0);
}

/** Validates moving `categoryId` under `newParentId` without creating cycles or exceeding 3 hierarchy levels. */
export function validateHierarchyMove(
  categoryId: string,
  newParentId: string | null,
  categories: readonly CatalogueCategory[],
): { ok: true; nextDepth: 1 | 2 | 3 } | { ok: false; message: string } {
  const active = categories.filter((c) => !c.deletedAt);
  const byId = new Map(active.map((c) => [c.id, c]));
  if (newParentId === categoryId) {
    return { ok: false, message: "A category cannot be its own parent." };
  }
  const descendants = descendantIds(categoryId, active);
  if (newParentId && descendants.has(newParentId)) {
    return { ok: false, message: "Cannot move a category under one of its own descendants." };
  }
  let nextDepthNum = 1;
  if (newParentId) {
    const parent = byId.get(newParentId);
    if (!parent) return { ok: false, message: "Selected parent category does not exist." };
    nextDepthNum = parent.depth + 1;
  }
  const subtreeHeight = maxSubtreeDepth(categoryId, active);
  if (nextDepthNum + subtreeHeight > 3) {
    return {
      ok: false,
      message: "Hierarchy cannot exceed 3 levels (Main Category → Subcategory → Product Type).",
    };
  }
  return { ok: true, nextDepth: nextDepthNum as 1 | 2 | 3 };
}

export function computeCatalogueReport(input: {
  categories: readonly CatalogueCategory[];
  brands: readonly CatalogueBrand[];
  filters: readonly CatalogueFilter[];
  products: readonly CatalogueProduct[];
  requests: readonly CatalogueCategoryRequest[];
}): CatalogueReport {
  const activeCats = input.categories.filter((c) => !c.deletedAt);
  const byId = new Map(activeCats.map((c) => [c.id, c]));
  const activeProducts = input.products.filter((p) => !p.deletedAt);

  const rootCounts = new Map<string, number>();
  for (const cat of activeCats.filter((c) => c.depth === 1)) {
    rootCounts.set(cat.id, 0);
  }

  const stockBreakdown: Record<StockStatus, number> = {
    IN_STOCK: 0,
    LOW_STOCK: 0,
    OUT_OF_STOCK: 0,
    MADE_TO_ORDER: 0,
  };

  let totalVariants = 0;
  let productsWithoutImages = 0;
  for (const product of activeProducts) {
    stockBreakdown[product.stockStatus] += 1;
    totalVariants += product.variants.length;
    if (product.images.length === 0) productsWithoutImages += 1;
    const rootIds = new Set<string>();
    for (const categoryId of productCategoryIds(product)) {
      const root = buildCategoryPath(categoryId, byId)[0];
      if (root) rootIds.add(root.id);
    }
    for (const rootId of rootIds) {
      rootCounts.set(rootId, (rootCounts.get(rootId) ?? 0) + 1);
    }
  }

  const productsByRootCategory = activeCats
    .filter((c) => c.depth === 1)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((cat) => ({
      categoryId: cat.id,
      name: cat.name,
      count: rootCounts.get(cat.id) ?? 0,
    }));

  return {
    totalCategories: activeCats.length,
    activeMainCategories: activeCats.filter((c) => c.depth === 1 && c.isVisible).length,
    activeSubcategories: activeCats.filter((c) => c.depth === 2 && c.isVisible).length,
    activeProductTypes: activeCats.filter((c) => c.depth === 3 && c.isVisible).length,
    hiddenCategories: activeCats.filter((c) => !c.isVisible).length,
    totalBrands: input.brands.filter((b) => !b.deletedAt).length,
    totalFilters: input.filters.filter((f) => f.isActive).length,
    totalProducts: activeProducts.length,
    publishedProducts: activeProducts.filter((p) => p.status === "PUBLISHED").length,
    draftProducts: activeProducts.filter((p) => p.status === "DRAFT").length,
    archivedProducts: activeProducts.filter((p) => p.status === "ARCHIVED").length,
    totalVariants,
    lowOrOutOfStockProducts: stockBreakdown.LOW_STOCK + stockBreakdown.OUT_OF_STOCK,
    productsWithoutImages,
    pendingRequests: input.requests.filter((r) => r.status === "PENDING").length,
    approvedRequests: input.requests.filter((r) => r.status === "APPROVED").length,
    rejectedRequests: input.requests.filter((r) => r.status === "REJECTED").length,
    productsByRootCategory,
    stockBreakdown,
  };
}

/* ----------------------------------------------------------------- schemas */

const safeOptionalUrl = z
  .string()
  .trim()
  .max(600)
  .refine((value) => value === "" || /^(\/|https?:\/\/)/i.test(value), {
    message: "URL must start with https://, http://, or /",
  })
  .optional()
  .nullable();

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters.").max(120),
  parentId: z.string().trim().min(1).nullable().optional(),
  slug: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isVisible: z.boolean().optional(),
  imageUrl: safeOptionalUrl,
  imageAlt: z.string().trim().max(200).nullable().optional(),
  bannerUrl: safeOptionalUrl,
  sourceUrl: safeOptionalUrl,
});

export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  parentId: z.string().trim().min(1).nullable().optional(),
  slug: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isVisible: z.boolean().optional(),
  imageUrl: safeOptionalUrl,
  imageAlt: z.string().trim().max(200).nullable().optional(),
  bannerUrl: safeOptionalUrl,
  sourceUrl: safeOptionalUrl,
});

export const categoryDeleteSchema = z.object({
  confirm: z.literal(true, { error: "Explicit Super Admin confirmation is required before deleting a category." }),
  reassignProductsToCategoryId: z.string().trim().min(1).nullable().optional(),
  reassignChildrenToCategoryId: z.string().trim().min(1).nullable().optional(),
  permanent: z.boolean().optional(),
  reason: z.string().trim().min(3, "Provide a brief reason for the audit log.").max(400).optional(),
});

export const brandCreateSchema = z.object({
  name: z.string().trim().min(2, "Brand name must be at least 2 characters.").max(120),
  slug: z.string().trim().min(1).max(120).optional(),
  logoUrl: safeOptionalUrl,
  website: safeOptionalUrl,
  description: z.string().trim().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const brandUpdateSchema = brandCreateSchema.partial();

export const filterCreateSchema = z.object({
  code: z.string().trim().min(2).max(64).regex(/^[a-z0-9_]+$/, "Filter code must be lowercase letters, numbers, or underscores."),
  label: z.string().trim().min(2).max(100),
  categoryId: z.string().trim().min(1).nullable().optional(),
  inputType: z.enum(FILTER_INPUT_TYPES).optional(),
  options: z.array(z.string().trim().min(1).max(80)).max(80).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

export const filterUpdateSchema = filterCreateSchema.partial();

export const productImageSchema = z.object({
  id: z.string().trim().optional(),
  imageUrl: z.string().trim().min(1, "Image URL is required.").max(600).refine((value) => /^(\/|https?:\/\/)/i.test(value), {
    message: "Image URL must start with https://, http://, or /",
  }),
  imageAlt: z.string().trim().min(1, "Alt text is required.").max(200),
  imageSourceUrl: safeOptionalUrl,
  sortOrder: z.number().int().min(0).max(999).optional(),
  isPrimary: z.boolean().optional(),
});

export const productVariantSchema = z.object({
  id: z.string().trim().optional(),
  sku: z.string().trim().min(2, "Variant SKU must be at least 2 characters.").max(80),
  color: z.string().trim().max(60).nullable().optional(),
  size: z.string().trim().max(40).nullable().optional(),
  stockQuantity: z.number().int().min(0).max(1_000_000).default(0),
  stockStatus: z.enum(STOCK_STATUSES).default("IN_STOCK"),
  attributes: z.record(z.string(), z.string()).optional(),
});

export const productCreateSchema = z.object({
  sku: z.string().trim().min(2, "Product SKU is required.").max(80),
  name: z.string().trim().min(2, "Product name is required.").max(180),
  slug: z.string().trim().min(1).max(180).optional(),
  categoryId: z.string().trim().min(1, "Assign a category."),
  additionalCategoryIds: z.array(z.string().trim().min(1)).max(50).optional(),
  brandId: z.string().trim().min(1).nullable().optional(),
  description: z.string().trim().max(6000).default(""),
  technicalSpecs: z.record(z.string(), z.string()).optional(),
  attributes: z.record(z.string(), z.array(z.string())).optional(),
  status: z.enum(PRODUCT_STATUSES).optional(),
  isVisible: z.boolean().optional(),
  stockStatus: z.enum(STOCK_STATUSES).optional(),
  stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
  images: z.array(productImageSchema).max(20).optional(),
  variants: z.array(productVariantSchema).max(100).optional(),
});

export const productUpdateSchema = productCreateSchema.partial();

export const categoryRequestCreateSchema = z.object({
  requestType: z.enum(REQUEST_TYPES).default("NEW_CATEGORY"),
  targetCategoryId: z.string().trim().min(1).nullable().optional(),
  requestedName: z.string().trim().min(2, "Requested category name is required.").max(120),
  parentCategoryId: z.string().trim().min(1).nullable().optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  suggestedImageUrl: safeOptionalUrl,
  businessJustification: z.string().trim().min(10, "Provide a clear business justification (min 10 characters).").max(2000),
});

export const categoryRequestReviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewComment: z.string().trim().min(3, "Include a review comment for the audit trail.").max(1000),
});
