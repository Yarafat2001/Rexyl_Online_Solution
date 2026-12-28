import fs from "node:fs";
import path from "node:path";
import type {
  CatalogueBrand,
  CatalogueCategory,
  CatalogueCategoryRequest,
  CatalogueFilter,
  CatalogueProduct,
  CatalogueProductImage,
  CatalogueProductVariant,
} from "@/domain/catalogue";
import { slugify } from "@/domain/catalogue";

export type SouthWestCsvRow = {
  parent_group: string;
  category: string;
  sku: string;
  product_name: string;
  color: string;
  sizes: string;
  local_image_url: string;
  source_product_url: string;
  source_image_url: string;
  downloaded: string;
};

export type CatalogueSeedState = {
  categories: CatalogueCategory[];
  brands: CatalogueBrand[];
  filters: CatalogueFilter[];
  products: CatalogueProduct[];
  requests: CatalogueCategoryRequest[];
};

export const DEFAULT_SOUTHWEST_CSV_PATH = path.resolve(
  "public/assets/aistudio/rexyl_south_west_catalog_fixed_3b329d59.csv",
);

/**
 * Exactly the 4 parent divisions from the South West catalogue / drive structure:
 *   1. Garments (KNIT)      — 8 subcategories
 *   2. Garments (WOVEN)     — 7 subcategories
 *   3. Garments (WORKWEAR)  — 6 subcategories
 *   4. Terry Towel          — 1 subcategory
 *
 * All other legacy divisions (Denim, Sweaters, Home Accessories, depth-3 nodes) are removed.
 */
export const GROUP_META: Record<
  string,
  { name: string; description: string; imageAlt: string; sortOrder: number; preferredThumb?: string }
> = {
  knit: {
    name: "Garments (KNIT)",
    description:
      "South West knit garments — trousers, sweatshirts, fleece mid-layers, t-shirts, polo shirts, knits, base layers and headwear.",
    imageAlt: "South West knit garments collection",
    sortOrder: 10,
    preferredThumb: "/images/cat-knits.webp",
  },
  woven: {
    name: "Garments (WOVEN)",
    description:
      "South West woven garments — jackets, shirts & blouses, vests, overalls, dresses, aprons and skirts.",
    imageAlt: "South West woven garments collection",
    sortOrder: 20,
    preferredThumb: "/images/cat-woven.webp",
  },
  workwear: {
    name: "Garments (WORKWEAR)",
    description:
      "South West workwear — durable jackets, trousers, sweatshirts, fleece mid-layers, t-shirts and polo shirts.",
    imageAlt: "South West workwear garments collection",
    sortOrder: 30,
    preferredThumb: "/images/cat-workwear.webp",
  },
  "terry-towel": {
    name: "Terry Towel",
    description:
      "South West terry towels — hospitality, gym and promotional cotton towels in core neutral colorways.",
    imageAlt: "South West terry towels collection",
    sortOrder: 40,
    preferredThumb: "/images/cat-terry-towels.webp",
  },
};

export function parseCsv(text: string): SouthWestCsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && text[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length === 0) return [];
  const headers = (rows[0] ?? []).map((h) => h.replace(/^\uFEFF/, "").trim());
  return rows
    .slice(1)
    .filter((r) => r.length >= headers.length && r.some((c) => c.trim().length > 0))
    .map((r) => {
      const entry: Record<string, string> = {};
      headers.forEach((h, idx) => {
        entry[h] = r[idx] ?? "";
      });
      return entry as unknown as SouthWestCsvRow;
    });
}

export function cleanCsvText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function toRelativeProductPath(localImageUrl: string): string {
  const trimmed = localImageUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    const parsed = new URL(trimmed);
    return parsed.pathname.startsWith("/") ? parsed.pathname : `/${parsed.pathname}`;
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function parseSizes(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

function extractColorCode(colorLabel: string): string | null {
  const match = /\b(\d{3})\s*$/.exec(colorLabel.trim());
  return match?.[1] ?? null;
}

export function buildSeedBrand(nowIso: string): CatalogueBrand {
  return {
    id: "brand-south-west",
    name: "South West",
    slug: "south-west",
    logoUrl: null,
    website: "https://www.bastadgruppen.com/en/",
    description:
      "Rexyl × South West apparel, workwear and terry towel catalogue sourced via Båstadgruppen reference specifications.",
    isActive: true,
    deletedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function buildCatalogueStateFromRows(
  allRows: SouthWestCsvRow[],
  nowIso: string = new Date().toISOString(),
): {
  state: CatalogueSeedState;
  downloadedRows: SouthWestCsvRow[];
  skippedRows: SouthWestCsvRow[];
  groupsCount: number;
  categoriesCount: number;
  productsCount: number;
  variantsCount: number;
} {
  const downloadedRows = allRows.filter(
    (r) => r.downloaded.trim().toLowerCase() === "true",
  );
  const skippedRows = allRows.filter(
    (r) => r.downloaded.trim().toLowerCase() !== "true",
  );

  // Track which raw SKUs appear in more than one (parent_group, category)
  const skuOccurrences = new Map<string, Set<string>>();
  for (const row of downloadedRows) {
    const rawSku = cleanCsvText(row.sku);
    const key = `${slugify(row.parent_group)}||${slugify(row.category)}`;
    const set = skuOccurrences.get(rawSku) ?? new Set<string>();
    set.add(key);
    skuOccurrences.set(rawSku, set);
  }

  // Group rows by parent_group -> category -> sku preserving CSV order
  const groupOrder: string[] = [];
  const groupCats = new Map<string, string[]>();
  const groupFirstImage = new Map<string, string>();
  const catFirstImage = new Map<string, string>();
  const productGroups = new Map<string, SouthWestCsvRow[]>();

  for (const row of downloadedRows) {
    const groupSlug = slugify(row.parent_group);
    const catName = cleanCsvText(row.category);
    const catKey = `${groupSlug}||${slugify(catName)}`;
    const relPath = toRelativeProductPath(row.local_image_url);

    if (!groupOrder.includes(groupSlug)) {
      groupOrder.push(groupSlug);
      groupCats.set(groupSlug, []);
      groupFirstImage.set(groupSlug, relPath);
    }
    const catsList = groupCats.get(groupSlug)!;
    if (!catsList.some((c) => slugify(c) === slugify(catName))) {
      catsList.push(catName);
      catFirstImage.set(catKey, relPath);
    }
    const prodKey = `${groupSlug}||${slugify(catName)}||${cleanCsvText(row.sku)}`;
    const pRows = productGroups.get(prodKey) ?? [];
    pRows.push(row);
    productGroups.set(prodKey, pRows);
  }

  // Build categories (depth 1 = parent groups, depth 2 = subcategories)
  const categories: CatalogueCategory[] = [];
  let gSort = 10;
  for (const groupSlug of groupOrder) {
    const meta = GROUP_META[groupSlug] ?? {
      name: groupSlug.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase()),
      description: `South West ${groupSlug} product group.`,
      imageAlt: `South West ${groupSlug} collection`,
      sortOrder: gSort,
    };
    const rootId = `cat-${groupSlug}`;
    const firstImg = groupFirstImage.get(groupSlug) ?? meta.preferredThumb ?? null;
    categories.push({
      id: rootId,
      parentId: null,
      name: meta.name,
      sourceLabel: groupSlug,
      slug: groupSlug,
      depth: 1,
      nodeType: "root",
      description: meta.description,
      sortOrder: meta.sortOrder ?? gSort,
      isVisible: true,
      imageUrl: firstImg,
      imageAlt: meta.imageAlt,
      bannerUrl: firstImg,
      sourceUrl: `/catalogue?category=${rootId}`,
      imageSearchQuery: `South West ${groupSlug}`,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    gSort += 10;

    let cSort = 10;
    for (const catName of groupCats.get(groupSlug) ?? []) {
      const catSlug = slugify(catName);
      const catId = `cat-${groupSlug}-${catSlug}`;
      const catImg = catFirstImage.get(`${groupSlug}||${catSlug}`) ?? null;
      categories.push({
        id: catId,
        parentId: rootId,
        name: catName,
        sourceLabel: catName,
        slug: catSlug,
        depth: 2,
        nodeType: "subcategory",
        description: null,
        sortOrder: cSort,
        isVisible: true,
        imageUrl: catImg,
        imageAlt: `${meta.name} — ${catName}`,
        bannerUrl: null,
        sourceUrl: `/catalogue?category=${catId}`,
        imageSearchQuery: null,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      cSort += 10;
    }
  }

  // Build products, images and color variants
  const products: CatalogueProduct[] = [];
  const allColorsSet = new Set<string>();
  const allSizesSet = new Set<string>();
  let totalVariants = 0;

  for (const [, rows] of productGroups.entries()) {
    const first = rows[0]!;
    const groupSlug = slugify(first.parent_group);
    const catName = cleanCsvText(first.category);
    const catSlug = slugify(catName);
    const categoryId = `cat-${groupSlug}-${catSlug}`;
    const rawSku = cleanCsvText(first.sku);
    const productName = cleanCsvText(first.product_name);
    const isSharedSku = (skuOccurrences.get(rawSku)?.size ?? 1) > 1;
    // Keep unique active SKU per product to honor PostgreSQL idx_prod_sku_active and admin validation
    const productSku = isSharedSku ? `${rawSku}-${groupSlug.toUpperCase()}` : rawSku;
    const productSlug = isSharedSku
      ? slugify(`${productName}-${rawSku}-${groupSlug}`)
      : slugify(`${productName}-${rawSku}`);
    const productId = `prod-${groupSlug}-${catSlug}-${slugify(rawSku)}`;

    const sizes = parseSizes(first.sizes);
    sizes.forEach((s) => allSizesSet.add(s));

    const images: CatalogueProductImage[] = [];
    const variants: CatalogueProductVariant[] = [];
    const colors: string[] = [];

    rows.forEach((row, idx) => {
      const colorLabel = cleanCsvText(row.color);
      const colorSlug = slugify(colorLabel);
      const relImagePath = toRelativeProductPath(row.local_image_url);
      const colorCode = extractColorCode(colorLabel);
      const imgId = `img-${groupSlug}-${catSlug}-${slugify(rawSku)}-${colorSlug}`;
      const varId = `var-${groupSlug}-${catSlug}-${slugify(rawSku)}-${colorSlug}`;
      const varSku = `${productSku}-${colorSlug.toUpperCase()}`;

      if (!colors.includes(colorLabel)) colors.push(colorLabel);
      allColorsSet.add(colorLabel);

      images.push({
        id: imgId,
        imageUrl: relImagePath,
        imageAlt: `${productName} — ${colorLabel}`,
        imageSourceUrl: cleanCsvText(row.source_image_url) || null,
        sortOrder: idx,
        isPrimary: idx === 0,
        updatedAt: nowIso,
      });

      variants.push({
        id: varId,
        sku: varSku,
        color: colorLabel,
        size: sizes.join(", "),
        stockQuantity: 100,
        stockStatus: "IN_STOCK",
        attributes: {
          color_slug: colorSlug,
          ...(colorCode ? { color_code: colorCode } : {}),
          image_url: relImagePath,
          source_sku: rawSku,
        },
      });
      totalVariants += 1;
    });

    const sourceProductUrl = cleanCsvText(first.source_product_url);
    products.push({
      id: productId,
      sku: productSku,
      name: productName,
      slug: productSlug,
      categoryId,
      brandId: "brand-south-west",
      description: `${productName} (${GROUP_META[groupSlug]?.name ?? groupSlug} · ${catName}). Available in ${colors.length} color variation${colors.length === 1 ? "" : "s"} and sizes ${sizes.join(", ")}.`,
      technicalSpecs: {
        "Article SKU": rawSku,
        "Group": groupSlug,
        "Category": catName,
        "Sizes": sizes.join(", "),
        "Color variations": `${colors.length} (${colors.join(", ")})`,
        ...(sourceProductUrl ? { "Reference URL": sourceProductUrl } : {}),
      },
      attributes: {
        colors,
        size: sizes,
        source_sku: [rawSku],
        parent_group: [groupSlug],
        category: [catName],
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: variants.reduce((sum, v) => sum + v.stockQuantity, 0),
      images,
      variants,
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const brands: CatalogueBrand[] = [buildSeedBrand(nowIso)];
  const filters: CatalogueFilter[] = [
    {
      id: "flt-common-brand",
      code: "brand",
      label: "Brand",
      categoryId: null,
      inputType: "multi_select",
      options: ["South West"],
      sortOrder: 10,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "flt-common-colors",
      code: "colors",
      label: "Color",
      categoryId: null,
      inputType: "multi_select",
      options: Array.from(allColorsSet).sort((a, b) => a.localeCompare(b)),
      sortOrder: 20,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "flt-common-size",
      code: "size",
      label: "Size",
      categoryId: null,
      inputType: "multi_select",
      options: Array.from(allSizesSet),
      sortOrder: 30,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return {
    state: {
      categories,
      brands,
      filters,
      products,
      requests: [],
    },
    downloadedRows,
    skippedRows,
    groupsCount: groupOrder.length,
    categoriesCount: categories.filter((c) => c.depth === 2).length,
    productsCount: products.length,
    variantsCount: totalVariants,
  };
}

let cachedDefaultRows: SouthWestCsvRow[] | null = null;

function getDefaultCsvRows(): SouthWestCsvRow[] {
  if (cachedDefaultRows) return cachedDefaultRows;
  if (!fs.existsSync(DEFAULT_SOUTHWEST_CSV_PATH)) {
    throw new Error(`South West catalog CSV not found at ${DEFAULT_SOUTHWEST_CSV_PATH}`);
  }
  cachedDefaultRows = parseCsv(fs.readFileSync(DEFAULT_SOUTHWEST_CSV_PATH, "utf8"));
  return cachedDefaultRows;
}

export function buildSeedCategories(nowIso: string): CatalogueCategory[] {
  return buildCatalogueStateFromRows(getDefaultCsvRows(), nowIso).state.categories;
}

export function buildSeedBrands(nowIso: string): CatalogueBrand[] {
  return [buildSeedBrand(nowIso)];
}

export function buildSeedFilters(nowIso: string): CatalogueFilter[] {
  return buildCatalogueStateFromRows(getDefaultCsvRows(), nowIso).state.filters;
}

export function buildSeedProducts(nowIso: string): CatalogueProduct[] {
  return buildCatalogueStateFromRows(getDefaultCsvRows(), nowIso).state.products;
}

export function buildSeedCategoryRequests(_nowIso: string): CatalogueCategoryRequest[] {
  return [];
}
