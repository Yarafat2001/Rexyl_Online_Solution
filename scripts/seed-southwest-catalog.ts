#!/usr/bin/env node
/**
 * Idempotent catalogue backup, clean, and seed script for Rexyl_SouthWest_Catalog.
 *
 * Usage:
 *   npx tsx scripts/seed-southwest-catalog.ts --dry-run
 *   npx tsx scripts/seed-southwest-catalog.ts --execute
 *
 * Aligns with:
 *   1. `.rexyl-data/catalogue-state.json` (CatalogueStore durable local disk state)
 *   2. PostgreSQL `catalogue_state_snapshots` + `catalogue_*` tables (when DATABASE_URL is set)
 */

import fs from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import { pathToFileURL } from "node:url";
import type {
  CatalogueBrand,
  CatalogueCategory,
  CatalogueCategoryRequest,
  CatalogueFilter,
  CatalogueProduct,
  CatalogueProductImage,
  CatalogueProductVariant,
} from "../src/domain/catalogue";
import {
  normalizeBrandCopy,
  normalizeBrandDisplayName,
  productCategoryIds,
  slugify,
} from "../src/domain/catalogue";

for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // Optional.
  }
}

const REPO_CSV = path.resolve(process.cwd(), "db/seeds/rexyl_south_west_catalog_fixed.csv");
const DOWNLOADS_CSV = "C:/Users/yeasi/Downloads/Rexyl_SouthWest_Catalog/rexyl_south_west_catalog_fixed.csv";
const DEFAULT_CSV = fs.existsSync(REPO_CSV) ? REPO_CSV : DOWNLOADS_CSV;
const STATE_FILE = path.resolve(process.cwd(), ".rexyl-data/catalogue-state.json");
const BACKUP_DIR = path.resolve(process.cwd(), ".rexyl-data/backups");
const PUBLIC_PRODUCTS_DIR = path.resolve(process.cwd(), "public/products");

const args = process.argv.slice(2);
const execute = args.includes("--execute");
const dryRun = args.includes("--dry-run") || !execute;
const csvArgIdx = args.indexOf("--csv");
const csvPath: string = csvArgIdx !== -1 && args[csvArgIdx + 1] ? args[csvArgIdx + 1]! : DEFAULT_CSV;

type CatalogueState = {
  categories: CatalogueCategory[];
  brands: CatalogueBrand[];
  filters: CatalogueFilter[];
  products: CatalogueProduct[];
  requests: CatalogueCategoryRequest[];
};

type CsvRow = {
  parentGroup: string;
  category: string;
  sku: string;
  productName: string;
  color: string;
  sizes: string[];
  relativeImageUrl: string;
  sourceProductUrl: string;
  sourceImageUrl: string;
  downloaded: boolean;
};

const GROUP_META: Record<string, { name: string; sortOrder: number; description: string; imageUrl?: string }> = {
  knit: {
    name: "Garments (KNIT)",
    sortOrder: 10,
    description: "Knitwear, trousers, sweatshirts, fleece mid-layers, T-shirts, polo shirts, base layers and headwear.",
    imageUrl: "/products/knit/sweatshirt/1002154/olive-305.png",
  },
  woven: {
    name: "Garments (WOVEN)",
    sortOrder: 20,
    description: "Woven jackets, shirts, blouses, vests, overalls, dresses, aprons and skirts.",
    imageUrl: "/products/woven/jackets/1001774/black-001.png",
  },
  workwear: {
    name: "Garments (WORKWEAR)",
    sortOrder: 30,
    description: "Industrial workwear jackets, trousers, sweatshirts, fleece mid-layers, T-shirts and polo shirts.",
    imageUrl: "/products/workwear/trousers/1002375/sand-259.png",
  },
  "terry-towel": {
    name: "Terry Towel",
    sortOrder: 40,
    description: "Commercial terry towels and hospitality textile programmes.",
    imageUrl: "/products/terry-towel/towels/1000407/black-001.png",
  },
};

function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r") {
        // ignore CR
      } else if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function normalizeColorLabel(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function toRelativeImageUrl(localImageUrl: string): string {
  const stripped = localImageUrl.trim().replace(/^https?:\/\/[^/]+/i, "");
  return stripped.startsWith("/") ? stripped : `/${stripped}`;
}

export function loadCsvRows(filePath: string): CsvRow[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = parseCSV(raw);
  const data = parsed.slice(1).filter((r) => r.length >= 10 && (r[0] ?? "").trim() !== "");

  return data.map((r) => {
    const pg = r[0] ?? "";
    const cat = r[1] ?? "";
    const sku = r[2] ?? "";
    const name = r[3] ?? "";
    const color = r[4] ?? "";
    const sizesRaw = r[5] ?? "";
    const localImg = r[6] ?? "";
    const srcProd = r[7] ?? "";
    const srcImg = r[8] ?? "";
    const dl = r[9] ?? "";
    const sizes = sizesRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      parentGroup: pg.trim(),
      category: cat.trim(),
      sku: sku.trim(),
      productName: name.trim(),
      color: normalizeColorLabel(color),
      sizes,
      relativeImageUrl: toRelativeImageUrl(localImg),
      sourceProductUrl: srcProd.trim(),
      sourceImageUrl: srcImg.trim(),
      downloaded: dl.trim().toLowerCase() === "true",
    };
  });
}

export function buildNewCatalogueState(rows: CsvRow[], existingBrands: CatalogueBrand[]): CatalogueState {
  const nowIso = new Date().toISOString();

  // Preserve default Rexyl brands or provide clean default brand
  const brands: CatalogueBrand[] =
    existingBrands.length > 0
      ? existingBrands.map((brand) => ({
          ...brand,
          name: normalizeBrandDisplayName(brand.name),
          description: brand.description ? normalizeBrandCopy(brand.description) : brand.description,
        }))
      : [
          {
            id: "brand-rexyl-core",
            name: "Rexyl",
            slug: "rexyl",
            logoUrl: null,
            website: null,
            description: "Rexyl B2B apparel, workwear and terry towel catalogue.",
            isActive: true,
            deletedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ];
  const defaultBrandId = brands[0]?.id ?? null;

  // 1. Collect groups/categories in CSV order and collapse rows into one style per
  // base SKU + name. A style sold in multiple divisions keeps a single product
  // record with extra category memberships instead of duplicate copies.
  const groupOrder: string[] = [];
  const categoriesByGroup = new Map<string, string[]>();
  const styleRowsByKey = new Map<string, CsvRow[]>();

  for (const row of rows) {
    if (!groupOrder.includes(row.parentGroup)) {
      groupOrder.push(row.parentGroup);
      categoriesByGroup.set(row.parentGroup, []);
    }
    const catList = categoriesByGroup.get(row.parentGroup)!;
    if (!catList.includes(row.category)) {
      catList.push(row.category);
    }
    const styleKey = `${row.sku.trim().toLowerCase()}::${row.productName.trim().toLowerCase().replace(/\s+/g, " ")}`;
    const existingRows = styleRowsByKey.get(styleKey);
    if (existingRows) existingRows.push(row);
    else styleRowsByKey.set(styleKey, [row]);
  }

  // 2. Build Products first so we know primary images for categories & groups
  const products: CatalogueProduct[] = [];
  const usedSkus = new Set<string>();
  const usedSlugs = new Set<string>();
  const firstImageByCategoryId = new Map<string, string>();
  const firstImageByGroupId = new Map<string, string>();

  for (const styleRows of styleRowsByKey.values()) {
    const first = styleRows[0];
    if (!first) continue;

    const membershipKeys = new Set<string>();
    const memberships: Array<{
      groupId: string;
      catId: string;
      groupSlug: string;
      catSlug: string;
      parentGroup: string;
      category: string;
    }> = [];
    for (const row of styleRows) {
      const membershipKey = `${row.parentGroup}::${row.category}`;
      if (membershipKeys.has(membershipKey)) continue;
      membershipKeys.add(membershipKey);
      const groupSlug = slugify(row.parentGroup);
      const catSlug = slugify(row.category);
      memberships.push({
        groupId: `cat-${groupSlug}`,
        catId: `cat-${groupSlug}-${catSlug}`,
        groupSlug,
        catSlug,
        parentGroup: row.parentGroup,
        category: row.category,
      });
    }
    const primaryMembership = memberships[0]!;
    const additionalCategoryIds = memberships.slice(1).map((membership) => membership.catId);

    const prodId = `prod-${primaryMembership.groupSlug}-${primaryMembership.catSlug}-${slugify(first.sku)}`;

    // Ensure unique SKU for CatalogueStore & idx_prod_sku_active
    let uniqueSku = first.sku;
    if (usedSkus.has(uniqueSku.toLowerCase())) {
      uniqueSku = `${first.sku}-${primaryMembership.groupSlug}-${primaryMembership.catSlug}`;
    }
    usedSkus.add(uniqueSku.toLowerCase());

    // Ensure unique slug
    let uniqueSlug = slugify(`${first.productName}-${first.sku}`);
    if (usedSlugs.has(uniqueSlug)) {
      uniqueSlug = slugify(
        `${first.productName}-${primaryMembership.groupSlug}-${primaryMembership.catSlug}-${first.sku}`,
      );
    }
    usedSlugs.add(uniqueSlug);

    // Union of all sizes across every division placement
    const sizeSet = new Set<string>();
    for (const r of styleRows) {
      for (const s of r.sizes) sizeSet.add(s);
    }
    const allSizes = Array.from(sizeSet);

    // Downloaded color rows -> images + variants. When the same colorway appears
    // in multiple divisions, prefer the primary division's asset.
    const primaryMembershipKey = `${first.parentGroup}::${first.category}`;
    const chosenRowsByColor = new Map<string, CsvRow>();
    for (const row of styleRows.filter((r) => r.downloaded)) {
      const rowColorLabel = row.color || `Color ${chosenRowsByColor.size + 1}`;
      const colorKey = rowColorLabel.toLowerCase();
      const existing = chosenRowsByColor.get(colorKey);
      if (!existing) {
        chosenRowsByColor.set(colorKey, row);
        continue;
      }
      const existingIsPrimary = `${existing.parentGroup}::${existing.category}` === primaryMembershipKey;
      const candidateIsPrimary = `${row.parentGroup}::${row.category}` === primaryMembershipKey;
      if (candidateIsPrimary && !existingIsPrimary) chosenRowsByColor.set(colorKey, row);
    }

    const seenColors = new Set<string>();
    const colorNames: string[] = [];
    const images: CatalogueProductImage[] = [];
    const variants: CatalogueProductVariant[] = [];
    const usedVariantSkus = new Set<string>();

    Array.from(chosenRowsByColor.values()).forEach((r, idx) => {
      const colorLabel = r.color || `Color ${idx + 1}`;
      const colorSlug = slugify(colorLabel);
      if (!seenColors.has(colorLabel.toLowerCase())) {
        seenColors.add(colorLabel.toLowerCase());
        colorNames.push(colorLabel);
      }

      images.push({
        id: `img-${prodId}-${colorSlug}-${idx + 1}`,
        imageUrl: r.relativeImageUrl,
        imageAlt: `${first.productName} - ${colorLabel}`,
        imageSourceUrl: r.sourceImageUrl || null,
        sortOrder: idx,
        isPrimary: idx === 0,
        updatedAt: nowIso,
      });

      let variantSku = `${uniqueSku}-${colorSlug.toUpperCase()}`;
      let skuSuffix = 2;
      while (usedVariantSkus.has(variantSku.toLowerCase())) {
        variantSku = `${uniqueSku}-${colorSlug.toUpperCase()}-${skuSuffix}`;
        skuSuffix += 1;
      }
      usedVariantSkus.add(variantSku.toLowerCase());

      variants.push({
        id: `var-${prodId}-${colorSlug}-${idx + 1}`,
        sku: variantSku,
        color: colorLabel,
        size: allSizes[0] ?? null,
        stockQuantity: 100,
        stockStatus: "IN_STOCK",
        attributes: {
          colorSlug,
          imageUrl: r.relativeImageUrl,
          sourceProductUrl: r.sourceProductUrl,
        },
      });
    });

    const primaryImageUrl = images[0]?.imageUrl;
    if (primaryImageUrl) {
      for (const membership of memberships) {
        if (!firstImageByCategoryId.has(membership.catId)) firstImageByCategoryId.set(membership.catId, primaryImageUrl);
        if (!firstImageByGroupId.has(membership.groupId)) firstImageByGroupId.set(membership.groupId, primaryImageUrl);
      }
    }

    products.push({
      id: prodId,
      sku: uniqueSku,
      name: first.productName,
      slug: uniqueSlug,
      categoryId: primaryMembership.catId,
      ...(additionalCategoryIds.length > 0 ? { additionalCategoryIds } : {}),
      brandId: defaultBrandId,
      description: `${first.productName} (${first.category}) — ${colorNames.length} colorway${colorNames.length === 1 ? "" : "s"} available.`,
      technicalSpecs: {
        "Base SKU": first.sku,
        "Category": first.category,
        "Group": GROUP_META[first.parentGroup]?.name ?? first.parentGroup,
        "Sizes": allSizes.join(", "),
      },
      attributes: {
        colors: colorNames,
        size: allSizes,
      },
      status: "PUBLISHED",
      isVisible: true,
      stockStatus: "IN_STOCK",
      stockQuantity: variants.length * 100,
      images,
      variants,
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  // 3. Build Categories (Groups depth=1 + Subcategories depth=2)
  const categories: CatalogueCategory[] = [];
  let groupSort = 10;
  for (const pg of groupOrder) {
    const groupSlug = slugify(pg);
    const groupId = `cat-${groupSlug}`;
    const meta = GROUP_META[pg] ?? {
      name: pg,
      sortOrder: groupSort,
      description: `${pg} apparel and textile catalogue.`,
    };
    const groupImg = meta.imageUrl ?? firstImageByGroupId.get(groupId) ?? null;

    categories.push({
      id: groupId,
      parentId: null,
      name: meta.name,
      sourceLabel: pg,
      slug: groupSlug,
      depth: 1,
      nodeType: "root",
      description: meta.description,
      sortOrder: meta.sortOrder ?? groupSort,
      isVisible: true,
      imageUrl: groupImg,
      imageAlt: meta.name,
      bannerUrl: groupImg,
      sourceUrl: `/catalogue?category=${groupId}`,
      imageSearchQuery: null,
      deletedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    groupSort += 10;

    let subSort = 10;
    for (const catName of categoriesByGroup.get(pg) ?? []) {
      const catSlug = slugify(catName);
      const catId = `cat-${groupSlug}-${catSlug}`;
      const catImg = firstImageByCategoryId.get(catId) ?? groupImg;
      categories.push({
        id: catId,
        parentId: groupId,
        name: catName,
        sourceLabel: catName,
        slug: catSlug,
        depth: 2,
        nodeType: "subcategory",
        description: null,
        sortOrder: subSort,
        isVisible: true,
        imageUrl: catImg,
        imageAlt: `${meta.name} - ${catName}`,
        bannerUrl: null,
        sourceUrl: `/catalogue?category=${catId}`,
        imageSearchQuery: null,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      subSort += 10;
    }
  }

  // 4. Build Filters aligned with the new products
  const allColorOptions = Array.from(new Set(products.flatMap((p) => p.attributes.colors ?? []))).sort();
  const allSizeOptions = Array.from(new Set(products.flatMap((p) => p.attributes.size ?? [])));
  const filters: CatalogueFilter[] = [
    {
      id: "flt-common-colors",
      code: "colors",
      label: "Color",
      categoryId: null,
      inputType: "multi_select",
      options: allColorOptions,
      sortOrder: 10,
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
      options: allSizeOptions,
      sortOrder: 20,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  return {
    categories,
    brands,
    filters,
    products,
    requests: [],
  };
}

export type CatalogueSeedMergeResult = {
  state: CatalogueState;
  changed: boolean;
  addedCategories: number;
  addedFilters: number;
  updatedFilters: number;
  addedProducts: number;
  normalizedBrands: number;
  removedDuplicates: number;
  mergedCategoryMemberships: number;
};

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeKeyWords(value: string): string {
  return value
    .toLowerCase()
    .replace(/\.[a-z0-9]{1,6}$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Style identity used to collapse duplicate copies of the same physical style:
 * base SKU (from technical specs, or the legacy unsuffixed SKU) + product name.
 */
export function productStyleIdentity(product: CatalogueProduct): string {
  const specs =
    product.technicalSpecs && typeof product.technicalSpecs === "object"
      ? (product.technicalSpecs as Record<string, unknown>)
      : {};
  const rawBase = specs["Base SKU"] ?? specs["Base sku"] ?? specs["baseSku"];
  let baseSku = normalizeText(rawBase);
  if (!baseSku) {
    baseSku = normalizeText(product.sku);
    const legacyMatch = baseSku.match(/^(.*?)-(?:knit|woven|workwear|terry-towel)-/i);
    if (legacyMatch?.[1]) baseSku = legacyMatch[1];
  }
  const name = normalizeText(product.name).toLowerCase().replace(/\s+/g, " ");
  return `${baseSku.toLowerCase()}::${name}`;
}

/** Stable key for deduping color imagery across legacy duplicate products. */
export function productImageKey(image: Partial<CatalogueProductImage>): string {
  const alt = normalizeText(image.imageAlt);
  if (alt) {
    const sep = alt.lastIndexOf(" - ");
    const suffix = sep >= 0 ? alt.slice(sep + 3) : alt;
    const key = normalizeKeyWords(suffix);
    if (key) return key;
  }
  const url = normalizeText(image.imageUrl);
  if (url) {
    const withoutQuery = url.split(/[?#]/)[0] ?? "";
    const file = withoutQuery.split("/").pop() ?? "";
    const key = normalizeKeyWords(file);
    if (key) return key;
    return withoutQuery.toLowerCase();
  }
  return `id:${normalizeText(image.id)}`;
}

function productVariantKey(variant: Partial<CatalogueProductVariant>): string {
  const color = normalizeKeyWords(normalizeText(variant.color));
  const size = normalizeKeyWords(normalizeText(variant.size));
  return `${color}::${size}`;
}

function uniqueIdForSet(base: string, used: Set<string>): string {
  const fallback = base && base.length > 0 ? base : `id-${used.size + 1}`;
  let candidate = fallback;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${fallback}-${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

function uniqueSkuForSet(base: string, usedLower: Set<string>): string {
  let candidate = base;
  let suffix = 2;
  while (usedLower.has(candidate.toLowerCase())) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  usedLower.add(candidate.toLowerCase());
  return candidate;
}

function addCategoryMemberships(
  product: CatalogueProduct,
  categoryIds: readonly string[],
  validCategoryIds: ReadonlySet<string>,
): number {
  const currentRaw = productCategoryIds(product);
  const currentValid: string[] = [];
  for (const id of currentRaw) {
    if (validCategoryIds.has(id) && !currentValid.includes(id)) currentValid.push(id);
  }
  const incoming: string[] = [];
  for (const id of categoryIds) {
    if (validCategoryIds.has(id) && !currentValid.includes(id) && !incoming.includes(id)) incoming.push(id);
  }
  if (incoming.length === 0) return 0;

  const beforeSet = new Set(
    [product.categoryId, ...(Array.isArray(product.additionalCategoryIds) ? product.additionalCategoryIds : [])].filter(
      (id): id is string => typeof id === "string" && id.length > 0,
    ),
  );
  const primary = currentValid[0] ?? incoming[0]!;
  const existingExtras = currentValid.filter((id) => id !== primary);
  const extras: string[] = [];
  for (const id of [...existingExtras, ...incoming]) {
    if (id === primary || extras.includes(id)) continue;
    extras.push(id);
  }
  product.categoryId = primary;
  if (extras.length > 0) product.additionalCategoryIds = extras;
  else delete product.additionalCategoryIds;

  let added = 0;
  for (const id of [primary, ...extras]) {
    if (!beforeSet.has(id)) added += 1;
  }
  return added;
}

function normalizeProductMemberships(
  product: CatalogueProduct,
  validCategoryIds: ReadonlySet<string>,
): boolean {
  const before = JSON.stringify({
    primary: product.categoryId ?? null,
    additional: Array.isArray(product.additionalCategoryIds) ? product.additionalCategoryIds : null,
  });
  const raw = productCategoryIds(product);
  if (raw.length === 0) {
    if (Array.isArray(product.additionalCategoryIds) && product.additionalCategoryIds.length === 0) {
      delete product.additionalCategoryIds;
      return true;
    }
    return false;
  }
  const valid: string[] = [];
  for (const id of raw) {
    if (validCategoryIds.has(id) && !valid.includes(id)) valid.push(id);
  }
  const previousPrimary = product.categoryId;
  let nextPrimary: string | undefined = previousPrimary;
  let nextExtras: string[] = [];
  if (valid.length > 0) {
    if (previousPrimary && valid.includes(previousPrimary)) {
      nextPrimary = previousPrimary;
      nextExtras = valid.filter((id) => id !== nextPrimary);
    } else {
      nextPrimary = valid[0]!;
      nextExtras = valid.slice(1);
    }
  }
  if (nextPrimary !== undefined) product.categoryId = nextPrimary;
  if (nextExtras.length > 0) product.additionalCategoryIds = nextExtras;
  else delete product.additionalCategoryIds;
  const after = JSON.stringify({
    primary: product.categoryId ?? null,
    additional: Array.isArray(product.additionalCategoryIds) ? product.additionalCategoryIds : null,
  });
  return before !== after;
}

function mergeMediaInto(
  target: CatalogueProduct,
  source: CatalogueProduct,
  nowIso: string,
): { changed: boolean; imagesAdded: number; variantsAdded: number } {
  const targetImages = Array.isArray(target.images) ? target.images : [];
  const targetVariants = Array.isArray(target.variants) ? target.variants : [];
  if (!Array.isArray(target.images)) target.images = targetImages;
  if (!Array.isArray(target.variants)) target.variants = targetVariants;

  let changed = false;
  let imagesAdded = 0;
  let variantsAdded = 0;

  const imageKeys = new Set(targetImages.map((image) => productImageKey(image)));
  const imageUrls = new Set(
    targetImages.map((image) => normalizeText(image.imageUrl).toLowerCase()).filter(Boolean),
  );
  const imageIds = new Set(
    targetImages.map((image) => image.id).filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  for (const sourceImage of Array.isArray(source.images) ? source.images : []) {
    const key = productImageKey(sourceImage);
    const url = normalizeText(sourceImage.imageUrl).toLowerCase();
    if (imageKeys.has(key) || (url && imageUrls.has(url))) continue;
    const id = uniqueIdForSet(
      normalizeText(sourceImage.id) || `img-${target.id}-${slugify(key)}`,
      imageIds,
    );
    const hasPrimary = targetImages.some((image) => image.isPrimary);
    const newImage: CatalogueProductImage = {
      ...structuredClone(sourceImage),
      id,
      imageUrl: sourceImage.imageUrl ?? "",
      imageAlt: sourceImage.imageAlt ?? "",
      imageSourceUrl: sourceImage.imageSourceUrl ?? null,
      sortOrder: targetImages.length,
      isPrimary: !hasPrimary,
      updatedAt: sourceImage.updatedAt ?? nowIso,
    };
    targetImages.push(newImage);
    imageKeys.add(key);
    if (url) imageUrls.add(url);
    imagesAdded += 1;
    changed = true;
  }

  const variantKeys = new Set(targetVariants.map((variant) => productVariantKey(variant)));
  const variantIds = new Set(
    targetVariants
      .map((variant) => variant.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  const variantSkus = new Set(
    targetVariants.map((variant) => normalizeText(variant.sku).toLowerCase()).filter(Boolean),
  );
  for (const sourceVariant of Array.isArray(source.variants) ? source.variants : []) {
    const key = productVariantKey(sourceVariant);
    if (variantKeys.has(key)) continue;
    const id = uniqueIdForSet(
      normalizeText(sourceVariant.id) || `var-${target.id}-${slugify(key)}`,
      variantIds,
    );
    const colorPart =
      slugify(normalizeText(sourceVariant.color) || normalizeText(sourceVariant.size) || "variant").toUpperCase() ||
      "VARIANT";
    const sku = uniqueSkuForSet(`${target.sku}-${colorPart}`, variantSkus);
    const newVariant: CatalogueProductVariant = {
      ...structuredClone(sourceVariant),
      id,
      sku,
      color: sourceVariant.color ?? null,
      size: sourceVariant.size ?? null,
      stockQuantity: typeof sourceVariant.stockQuantity === "number" ? sourceVariant.stockQuantity : 0,
      stockStatus: sourceVariant.stockStatus ?? "IN_STOCK",
      attributes: sourceVariant.attributes ?? {},
    };
    targetVariants.push(newVariant);
    variantKeys.add(key);
    variantsAdded += 1;
    changed = true;
  }
  if (variantsAdded > 0) {
    target.stockQuantity = targetVariants.reduce(
      (sum, variant) => sum + (Number(variant.stockQuantity) || 0),
      0,
    );
  }

  const sourceAttrs =
    source.attributes && typeof source.attributes === "object"
      ? (source.attributes as Record<string, unknown>)
      : {};
  const incomingAttrEntries: Array<[string, string[]]> = [];
  for (const [key, value] of Object.entries(sourceAttrs)) {
    if (!Array.isArray(value)) continue;
    const list = value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
    if (list.length > 0) incomingAttrEntries.push([key, list]);
  }
  if (incomingAttrEntries.length > 0) {
    const targetAttrs =
      target.attributes && typeof target.attributes === "object"
        ? (target.attributes as Record<string, unknown>)
        : ({} as Record<string, unknown>);
    let attrsChanged = !target.attributes || typeof target.attributes !== "object";
    let colorsChanged = false;
    for (const [key, incoming] of incomingAttrEntries) {
      const existingRaw = targetAttrs[key];
      const existing = Array.isArray(existingRaw)
        ? existingRaw.filter((entry): entry is string => typeof entry === "string")
        : [];
      const seen = new Set(existing.map((entry) => entry.toLowerCase()));
      const merged = [...existing];
      let listChanged = !Array.isArray(existingRaw);
      for (const rawEntry of incoming) {
        const entry = rawEntry.trim();
        const entryKey = entry.toLowerCase();
        if (!entry || seen.has(entryKey)) continue;
        seen.add(entryKey);
        merged.push(entry);
        listChanged = true;
      }
      if (listChanged) {
        targetAttrs[key] = merged;
        attrsChanged = true;
        if (key === "colors") colorsChanged = true;
      }
    }
    if (attrsChanged) {
      target.attributes = targetAttrs as CatalogueProduct["attributes"];
      changed = true;
    }
    if (colorsChanged) {
      const colorCount = Array.isArray(targetAttrs.colors) ? (targetAttrs.colors as string[]).length : 0;
      const description = normalizeText(target.description);
      const autoDescription = description.match(/^(.*) \(([^)]+)\) — \d+ colorway(?:s)? available\.$/);
      if (autoDescription && colorCount > 0) {
        const nextDescription = `${autoDescription[1]} (${autoDescription[2]}) — ${colorCount} colorway${colorCount === 1 ? "" : "s"} available.`;
        if (nextDescription !== target.description) {
          target.description = nextDescription;
          changed = true;
        }
      }
    }
  }

  const sourceSpecs =
    source.technicalSpecs && typeof source.technicalSpecs === "object"
      ? (source.technicalSpecs as Record<string, unknown>)
      : {};
  const targetSpecs =
    target.technicalSpecs && typeof target.technicalSpecs === "object"
      ? (target.technicalSpecs as Record<string, string>)
      : null;
  let missingSpecs: Record<string, string> | null = null;
  for (const [key, value] of Object.entries(sourceSpecs)) {
    if (typeof value !== "string" || value.trim().length === 0) continue;
    const existingValue = targetSpecs ? targetSpecs[key] : undefined;
    if (typeof existingValue === "string" && existingValue.trim().length > 0) continue;
    if (!missingSpecs) missingSpecs = targetSpecs ? { ...targetSpecs } : {};
    missingSpecs[key] = value;
  }
  if (missingSpecs) {
    target.technicalSpecs = missingSpecs;
    changed = true;
  }

  if (changed) target.updatedAt = nowIso;
  return { changed, imagesAdded, variantsAdded };
}

function mergeProductInto(
  canonical: CatalogueProduct,
  duplicate: CatalogueProduct,
  validCategoryIds: ReadonlySet<string>,
  nowIso: string,
): { changed: boolean; membershipsAdded: number; imagesAdded: number; variantsAdded: number } {
  const before = JSON.stringify(canonical);
  const membershipsAdded = addCategoryMemberships(
    canonical,
    productCategoryIds(duplicate),
    validCategoryIds,
  );
  const media = mergeMediaInto(canonical, duplicate, nowIso);
  const changed = JSON.stringify(canonical) !== before;
  if (changed && media.changed === false) canonical.updatedAt = nowIso;
  return {
    changed,
    membershipsAdded,
    imagesAdded: media.imagesAdded,
    variantsAdded: media.variantsAdded,
  };
}

/**
 * Non-destructive reconciliation for existing deployments. Keeps live
 * categories/products/brands/requests and admin edits, while adding any
 * categories, filters, products, images and variants that are new in the
 * checked-in CSV seed. Legacy brand names are normalized to Rexyl.
 */
export function mergeCatalogueSeed(existing: CatalogueState, seed: CatalogueState): CatalogueSeedMergeResult {
  const nowIso = new Date().toISOString();
  const next = structuredClone(existing) as CatalogueState;
  if (!Array.isArray(next.categories)) next.categories = [];
  if (!Array.isArray(next.brands)) next.brands = [];
  if (!Array.isArray(next.filters)) next.filters = [];
  if (!Array.isArray(next.products)) next.products = [];
  if (!Array.isArray(next.requests)) next.requests = [];

  let addedCategories = 0;
  let addedFilters = 0;
  let updatedFilters = 0;
  let addedProducts = 0;
  let normalizedBrands = 0;
  let removedDuplicates = 0;
  let mergedCategoryMemberships = 0;

  // 1. Normalize legacy brand copy and add any brand missing from the snapshot.
  const brandIds = new Set<string>();
  for (const brand of next.brands) {
    brandIds.add(brand.id);
    const nextName = normalizeBrandDisplayName(brand.name);
    const nextDescription = brand.description ? normalizeBrandCopy(brand.description) : brand.description;
    const nextSlug =
      typeof brand.slug === "string" && /south[\s_-]*west/i.test(brand.slug)
        ? slugify(nextName)
        : brand.slug;
    if (nextName !== brand.name || nextDescription !== brand.description || nextSlug !== brand.slug) {
      brand.name = nextName;
      brand.description = nextDescription;
      brand.slug = nextSlug;
      brand.updatedAt = nowIso;
      normalizedBrands += 1;
    }
  }
  for (const seedBrand of seed.brands) {
    if (brandIds.has(seedBrand.id)) continue;
    next.brands.push(structuredClone(seedBrand));
    brandIds.add(seedBrand.id);
  }

  // 2. Add missing categories (groups must exist before their children).
  const categoryIds = new Set(next.categories.map((c) => c.id));
  for (const seedCategory of seed.categories) {
    if (categoryIds.has(seedCategory.id)) continue;
    next.categories.push(structuredClone(seedCategory));
    categoryIds.add(seedCategory.id);
    addedCategories += 1;
  }

  // 3. Merge filter options (new colors/sizes from the latest catalogue seed)
  // while preserving any custom filters created in production.
  const filterById = new Map(next.filters.map((f) => [f.id, f]));
  for (const seedFilter of seed.filters) {
    const existingFilter = filterById.get(seedFilter.id);
    if (!existingFilter) {
      next.filters.push(structuredClone(seedFilter));
      filterById.set(seedFilter.id, seedFilter);
      addedFilters += 1;
      continue;
    }
    const originalOptions = Array.isArray(existingFilter.options) ? existingFilter.options : [];
    const mergedOptions: string[] = [];
    const seenOptions = new Set<string>();
    for (const rawOption of [...originalOptions, ...(seedFilter.options ?? [])]) {
      const option = normalizeBrandDisplayName(rawOption);
      const key = option.toLowerCase();
      if (seenOptions.has(key)) continue;
      seenOptions.add(key);
      mergedOptions.push(option);
    }
    const optionsChanged =
      mergedOptions.length !== originalOptions.length ||
      mergedOptions.some((option, index) => option !== originalOptions[index]);
    if (optionsChanged) {
      existingFilter.options = mergedOptions;
      existingFilter.updatedAt = nowIso;
      updatedFilters += 1;
    }
  }

  const validCategoryIds = new Set(
    next.categories.filter((c) => !c.deletedAt).map((c) => c.id),
  );

  // 4. Collapse legacy duplicate product copies for the same style into one
  // canonical record, unioning category memberships plus missing imagery,
  // colorways and variants while preserving canonical/admin-edited fields.
  const seedProductByStyle = new Map<string, CatalogueProduct>();
  for (const seedProduct of seed.products) {
    const identity = productStyleIdentity(seedProduct);
    if (!seedProductByStyle.has(identity)) seedProductByStyle.set(identity, seedProduct);
  }

  const groupsByStyle = new Map<string, CatalogueProduct[]>();
  for (const product of next.products) {
    if (product.deletedAt) continue;
    const identity = productStyleIdentity(product);
    const group = groupsByStyle.get(identity);
    if (group) group.push(product);
    else groupsByStyle.set(identity, [product]);
  }

  const removedProductIds = new Set<string>();
  for (const [identity, group] of groupsByStyle.entries()) {
    if (group.length <= 1) continue;
    const seedMatch = seedProductByStyle.get(identity);
    const seedId = seedMatch?.id;
    const seedSku = seedMatch?.sku?.trim().toLowerCase();
    const ranked = group
      .map((product, index) => {
        const idRank = seedId && product.id === seedId ? 0 : 10;
        const sku = product.sku?.trim().toLowerCase() ?? "";
        const skuRank = seedSku && sku === seedSku ? 1 : 10;
        const legacySuffixRank = /-(?:knit|woven|workwear|terry-towel)-/i.test(product.sku ?? "") ? 4 : 2;
        return { product, index, rank: Math.min(idRank, skuRank, legacySuffixRank) };
      })
      .sort((a, b) => a.rank - b.rank || a.index - b.index);
    const canonical = ranked[0]!.product;
    for (const entry of ranked.slice(1)) {
      const duplicate = entry.product;
      if (!duplicate || duplicate.id === canonical.id) continue;
      const merge = mergeProductInto(canonical, duplicate, validCategoryIds, nowIso);
      mergedCategoryMemberships += merge.membershipsAdded;
      removedProductIds.add(duplicate.id);
      removedDuplicates += 1;
    }
  }
  if (removedProductIds.size > 0) {
    next.products = next.products.filter((product) => !removedProductIds.has(product.id));
  }

  // Normalize every remaining active product's memberships to valid, unique,
  // non-deleted categories (primary + additional) and drop empty extras.
  for (const product of next.products) {
    if (product.deletedAt) continue;
    if (normalizeProductMemberships(product, validCategoryIds)) {
      product.updatedAt = nowIso;
    }
  }

  // 5. Add missing seed products and reconcile memberships/media for existing
  // styles without overwriting live admin edits on matched products.
  const finalBrandIds = new Set(next.brands.map((b) => b.id));
  const defaultBrandId = finalBrandIds.has("brand-rexyl-core")
    ? "brand-rexyl-core"
    : next.brands[0]?.id ?? null;
  const allProductIds = new Set(next.products.map((product) => product.id));
  const productSlugs = new Set(next.products.map((product) => product.slug.toLowerCase()));
  const activeById = new Map<string, CatalogueProduct>();
  const activeByStyle = new Map<string, CatalogueProduct>();
  const activeBySku = new Map<string, CatalogueProduct>();
  const activeSkusLower = new Set<string>();
  for (const product of next.products) {
    if (product.deletedAt) continue;
    activeById.set(product.id, product);
    const identity = productStyleIdentity(product);
    if (!activeByStyle.has(identity)) activeByStyle.set(identity, product);
    if (product.sku) {
      activeBySku.set(product.sku.toLowerCase(), product);
      activeSkusLower.add(product.sku.toLowerCase());
    }
  }
  const claimedProductIds = new Set<string>();
  for (const seedProduct of seed.products) {
    const identity = productStyleIdentity(seedProduct);
    let existingProduct: CatalogueProduct | undefined;
    const idCandidate = activeById.get(seedProduct.id);
    if (idCandidate && !claimedProductIds.has(idCandidate.id)) existingProduct = idCandidate;
    if (!existingProduct) {
      const styleCandidate = activeByStyle.get(identity);
      if (styleCandidate && !claimedProductIds.has(styleCandidate.id)) existingProduct = styleCandidate;
    }
    if (!existingProduct) {
      const skuCandidate = seedProduct.sku
        ? activeBySku.get(seedProduct.sku.toLowerCase())
        : undefined;
      if (skuCandidate && !claimedProductIds.has(skuCandidate.id)) existingProduct = skuCandidate;
    }

    if (existingProduct) {
      const before = JSON.stringify(existingProduct);
      mergedCategoryMemberships += addCategoryMemberships(
        existingProduct,
        productCategoryIds(seedProduct),
        validCategoryIds,
      );
      mergeMediaInto(existingProduct, seedProduct, nowIso);
      if (JSON.stringify(existingProduct) !== before) existingProduct.updatedAt = nowIso;
      claimedProductIds.add(existingProduct.id);
      continue;
    }

    const product = structuredClone(seedProduct);
    if (!product.brandId || !finalBrandIds.has(product.brandId)) {
      product.brandId = defaultBrandId;
    }
    if (allProductIds.has(product.id)) {
      product.id = uniqueIdForSet(product.id, allProductIds);
    } else {
      allProductIds.add(product.id);
    }
    if (product.sku && activeSkusLower.has(product.sku.toLowerCase())) {
      product.sku = uniqueSkuForSet(product.sku, activeSkusLower);
    } else if (product.sku) {
      activeSkusLower.add(product.sku.toLowerCase());
    }
    if (productSlugs.has(product.slug.toLowerCase())) {
      let suffix = 2;
      let candidate = `${product.slug}-${suffix}`;
      while (productSlugs.has(candidate.toLowerCase())) {
        suffix += 1;
        candidate = `${product.slug}-${suffix}`;
      }
      product.slug = candidate;
    }
    normalizeProductMemberships(product, validCategoryIds);
    next.products.push(product);
    activeById.set(product.id, product);
    if (!activeByStyle.has(identity)) activeByStyle.set(identity, product);
    if (product.sku) activeBySku.set(product.sku.toLowerCase(), product);
    productSlugs.add(product.slug.toLowerCase());
    claimedProductIds.add(product.id);
    addedProducts += 1;
  }

  const changed = JSON.stringify(next) !== JSON.stringify(existing);

  return {
    state: next,
    changed,
    addedCategories,
    addedFilters,
    updatedFilters,
    addedProducts,
    normalizedBrands,
    removedDuplicates,
    mergedCategoryMemberships,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function replaceCatalogueTables(tx: any, state: CatalogueState): Promise<void> {
  // TRUNCATE all related tables in one statement so self-referencing category
  // parent foreign keys and request references are handled atomically.
  await tx`truncate table catalogue_product_variants, catalogue_product_images, catalogue_products, catalogue_category_requests, catalogue_filters, catalogue_categories`;

  const orderedCategories = [...state.categories].sort((a, b) => a.depth - b.depth);
  for (const cat of orderedCategories) {
    await tx`
      insert into catalogue_categories (
        id, parent_id, name, source_label, slug, depth, node_type, description,
        sort_order, is_visible, image_url, image_alt, banner_url, source_url,
        image_search_query, deleted_at, created_at, updated_at
      ) values (
        ${cat.id}, ${cat.parentId}, ${cat.name}, ${cat.sourceLabel}, ${cat.slug},
        ${cat.depth}, ${cat.nodeType}, ${cat.description}, ${cat.sortOrder},
        ${cat.isVisible}, ${cat.imageUrl}, ${cat.imageAlt}, ${cat.bannerUrl},
        ${cat.sourceUrl}, ${cat.imageSearchQuery}, ${cat.deletedAt},
        ${cat.createdAt}, ${cat.updatedAt}
      )
    `;
  }

  for (const b of state.brands) {
    await tx`
      insert into catalogue_brands (id, name, slug, logo_url, website, description, is_active, deleted_at, created_at, updated_at)
      values (${b.id}, ${b.name}, ${b.slug}, ${b.logoUrl}, ${b.website}, ${b.description}, ${b.isActive}, ${b.deletedAt}, ${b.createdAt}, ${b.updatedAt})
      on conflict (id) do update set
        name = excluded.name,
        slug = excluded.slug,
        description = excluded.description,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at
    `;
  }

  for (const f of state.filters) {
    await tx`
      insert into catalogue_filters (id, code, label, category_id, input_type, options, sort_order, is_active, created_at, updated_at)
      values (${f.id}, ${f.code}, ${f.label}, ${f.categoryId}, ${f.inputType}, ${tx.json(f.options as never)}, ${f.sortOrder}, ${f.isActive}, ${f.createdAt}, ${f.updatedAt})
    `;
  }

  for (const p of state.products) {
    await tx`
      insert into catalogue_products (
        id, sku, name, slug, category_id, additional_category_ids, brand_id, description,
        technical_specs, attributes, status, is_visible, stock_status,
        stock_quantity, deleted_at, created_at, updated_at
      ) values (
        ${p.id}, ${p.sku}, ${p.name}, ${p.slug}, ${p.categoryId}, ${tx.json((p.additionalCategoryIds ?? []) as never)}, ${p.brandId}, ${p.description},
        ${tx.json(p.technicalSpecs as never)}, ${tx.json(p.attributes as never)},
        ${p.status}, ${p.isVisible}, ${p.stockStatus}, ${p.stockQuantity},
        ${p.deletedAt}, ${p.createdAt}, ${p.updatedAt}
      )
    `;

    for (const img of p.images) {
      await tx`
        insert into catalogue_product_images (id, product_id, image_url, image_alt, image_source_url, sort_order, is_primary, updated_at)
        values (${img.id}, ${p.id}, ${img.imageUrl}, ${img.imageAlt}, ${img.imageSourceUrl}, ${img.sortOrder}, ${img.isPrimary}, ${img.updatedAt})
      `;
    }

    for (const v of p.variants) {
      await tx`
        insert into catalogue_product_variants (id, product_id, sku, color, size, stock_quantity, stock_status, attributes)
        values (${v.id}, ${p.id}, ${v.sku}, ${v.color}, ${v.size}, ${v.stockQuantity}, ${v.stockStatus}, ${tx.json(v.attributes as never)})
      `;
    }
  }

  await tx`
    insert into catalogue_state_snapshots (id, payload, version, updated_at)
    values ('singleton', ${tx.json(state as never)}, 1, now())
    on conflict (id) do update set
      payload = excluded.payload,
      version = catalogue_state_snapshots.version + 1,
      updated_at = now()
  `;
}

function summarizeState(state: CatalogueState) {
  const groups = state.categories.filter((c) => c.depth === 1).length;
  const subcategories = state.categories.filter((c) => c.depth > 1).length;
  const products = state.products.length;
  const variants = state.products.reduce((acc, p) => acc + p.variants.length, 0);
  const images = state.products.reduce((acc, p) => acc + p.images.length, 0);
  return { groups, subcategories, totalCategories: state.categories.length, products, variants, images };
}

async function main(): Promise<void> {
  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }

  const csvRows = loadCsvRows(csvPath);
  const currentLocalState: CatalogueState | null = fs.existsSync(STATE_FILE)
    ? (JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as CatalogueState)
    : null;

  const newState = buildNewCatalogueState(csvRows, currentLocalState?.brands ?? []);
  const newSummary = summarizeState(newState);

  console.log("=== DRY-RUN / CATALOGUE REPLACEMENT SUMMARY ===");
  if (currentLocalState) {
    const oldSummary = summarizeState(currentLocalState);
    console.log("Current Local Store (.rexyl-data/catalogue-state.json) to be backed up & replaced:");
    console.log(
      `  Groups: ${oldSummary.groups} | Subcategories: ${oldSummary.subcategories} (Total Categories: ${oldSummary.totalCategories}) | Products: ${oldSummary.products} | Variants: ${oldSummary.variants} | Images: ${oldSummary.images}`,
    );
  } else {
    console.log("Current Local Store: (none)");
  }

  const dbUrl = process.env.DATABASE_URL?.trim() ?? "";
  console.log(`PostgreSQL DATABASE_URL: ${dbUrl ? "CONFIGURED" : "NOT CONFIGURED (using .rexyl-data/catalogue-state.json)"}`);

  console.log("\nNew Seed Data (from rexyl_south_west_catalog_fixed.csv):");
  console.log(
    `  Groups: ${newSummary.groups} | Categories: ${newSummary.subcategories} | Products: ${newSummary.products} | Color Variants: ${newSummary.variants}`,
  );

  // Verify every image exists under public/products/
  let missingOnDisk = 0;
  for (const p of newState.products) {
    for (const img of p.images) {
      const diskPath = path.resolve(process.cwd(), "public", img.imageUrl.replace(/^\/+/, ""));
      if (!fs.existsSync(diskPath)) {
        missingOnDisk++;
        console.error(`  [MISSING IMAGE] ${img.imageUrl} -> ${diskPath}`);
      }
    }
  }
  console.log(`Image Disk Verification: ${newSummary.images - missingOnDisk}/${newSummary.images} images resolved on disk (${missingOnDisk} missing).`);

  if (dryRun) {
    console.log("\n[DRY-RUN COMPLETE] No records were deleted or modified. Re-run with --execute to apply.");
    return;
  }

  // 1. Backup existing local state
  if (fs.existsSync(STATE_FILE)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupPath = path.join(BACKUP_DIR, `catalogue-state.${stamp}.json`);
    fs.copyFileSync(STATE_FILE, backupPath);
    console.log(`\nBackup saved to: ${backupPath}`);
  }

  // 2. Write new local state atomically
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  const tmpFile = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(newState, null, 2), "utf8");
  fs.renameSync(tmpFile, STATE_FILE);
  console.log(`Updated local state: ${STATE_FILE}`);

  // 3. If DATABASE_URL is configured, clean & seed PostgreSQL inside a single transaction
  if (dbUrl) {
    const postgres = (await import("postgres")).default;
    const sql = postgres(dbUrl, { max: 2, onnotice: () => {} });
    try {
      await sql.begin(async (tx) => {
        await tx`truncate table catalogue_product_variants, catalogue_product_images, catalogue_products, catalogue_category_requests, catalogue_filters, catalogue_categories`;

        for (const cat of newState.categories) {
          await tx`
            insert into catalogue_categories (
              id, parent_id, name, source_label, slug, depth, node_type, description,
              sort_order, is_visible, image_url, image_alt, banner_url, source_url,
              image_search_query, deleted_at, created_at, updated_at
            ) values (
              ${cat.id}, ${cat.parentId}, ${cat.name}, ${cat.sourceLabel}, ${cat.slug},
              ${cat.depth}, ${cat.nodeType}, ${cat.description}, ${cat.sortOrder},
              ${cat.isVisible}, ${cat.imageUrl}, ${cat.imageAlt}, ${cat.bannerUrl},
              ${cat.sourceUrl}, ${cat.imageSearchQuery}, ${cat.deletedAt},
              ${cat.createdAt}, ${cat.updatedAt}
            )
          `;
        }

        for (const b of newState.brands) {
          await tx`
            insert into catalogue_brands (id, name, slug, logo_url, website, description, is_active, deleted_at, created_at, updated_at)
            values (${b.id}, ${b.name}, ${b.slug}, ${b.logoUrl}, ${b.website}, ${b.description}, ${b.isActive}, ${b.deletedAt}, ${b.createdAt}, ${b.updatedAt})
            on conflict (id) do update set
              name = excluded.name,
              slug = excluded.slug,
              description = excluded.description,
              is_active = excluded.is_active,
              updated_at = excluded.updated_at
          `;
        }

        for (const f of newState.filters) {
          await tx`
            insert into catalogue_filters (id, code, label, category_id, input_type, options, sort_order, is_active, created_at, updated_at)
            values (${f.id}, ${f.code}, ${f.label}, ${f.categoryId}, ${f.inputType}, ${tx.json(f.options as never)}, ${f.sortOrder}, ${f.isActive}, ${f.createdAt}, ${f.updatedAt})
          `;
        }

        for (const p of newState.products) {
          await tx`
            insert into catalogue_products (
              id, sku, name, slug, category_id, additional_category_ids, brand_id, description,
              technical_specs, attributes, status, is_visible, stock_status,
              stock_quantity, deleted_at, created_at, updated_at
            ) values (
              ${p.id}, ${p.sku}, ${p.name}, ${p.slug}, ${p.categoryId}, ${tx.json((p.additionalCategoryIds ?? []) as never)}, ${p.brandId}, ${p.description},
              ${tx.json(p.technicalSpecs as never)}, ${tx.json(p.attributes as never)},
              ${p.status}, ${p.isVisible}, ${p.stockStatus}, ${p.stockQuantity},
              ${p.deletedAt}, ${p.createdAt}, ${p.updatedAt}
            )
          `;

          for (const img of p.images) {
            await tx`
              insert into catalogue_product_images (id, product_id, image_url, image_alt, image_source_url, sort_order, is_primary, updated_at)
              values (${img.id}, ${p.id}, ${img.imageUrl}, ${img.imageAlt}, ${img.imageSourceUrl}, ${img.sortOrder}, ${img.isPrimary}, ${img.updatedAt})
            `;
          }

          for (const v of p.variants) {
            await tx`
              insert into catalogue_product_variants (id, product_id, sku, color, size, stock_quantity, stock_status, attributes)
              values (${v.id}, ${p.id}, ${v.sku}, ${v.color}, ${v.size}, ${v.stockQuantity}, ${v.stockStatus}, ${tx.json(v.attributes as never)})
            `;
          }
        }

        await tx`
          insert into catalogue_state_snapshots (id, payload, version, updated_at)
          values ('singleton', ${tx.json(newState as never)}, 1, now())
          on conflict (id) do update set
            payload = excluded.payload,
            version = catalogue_state_snapshots.version + 1,
            updated_at = now()
        `;
      });
      console.log("PostgreSQL catalogue tables + catalogue_state_snapshots updated inside single transaction.");
    } finally {
      await sql.end();
    }
  }

  console.log("\n=== SEEDED COUNTS ===");
  console.log("Groups | Categories | Products | Color Variants");
  console.log(`${newSummary.groups} | ${newSummary.subcategories} | ${newSummary.products} | ${newSummary.variants}`);
}

export type CatalogueSeedResult = {
  skipped: boolean;
  groups: number;
  categories: number;
  products: number;
  variants: number;
  addedProducts?: number;
  addedCategories?: number;
  addedFilters?: number;
  updatedFilters?: number;
  normalizedBrands?: number;
  removedDuplicates?: number;
  mergedCategoryMemberships?: number;
};

export async function seedSouthWestCataloguePg(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sql: any,
  options: { force?: boolean; csvFile?: string } = {},
): Promise<CatalogueSeedResult> {
  const targetCsv = options.csvFile ?? DEFAULT_CSV;
  const csvRows = loadCsvRows(targetCsv);

  const existingRows = await sql`
    select payload, version from catalogue_state_snapshots where id = 'singleton' limit 1
  `;
  const existingPayload = existingRows[0]?.payload as Partial<CatalogueState> | undefined;
  const hasExistingSnapshot =
    Boolean(existingPayload) &&
    Array.isArray(existingPayload?.categories) &&
    Array.isArray(existingPayload?.products) &&
    Array.isArray(existingPayload?.brands) &&
    Array.isArray(existingPayload?.filters);
  const snapshot = hasExistingSnapshot ? (existingPayload as CatalogueState) : null;

  // Prefer the durable snapshot's brands when present so stale rows in the
  // legacy catalogue_brands table cannot leak back into the seeded catalogue.
  let existingBrands: CatalogueBrand[];
  if (snapshot && snapshot.brands.length > 0) {
    existingBrands = snapshot.brands;
  } else {
    const brandRows = await sql`
      select id, name, slug, logo_url, website, description, is_active, deleted_at, created_at, updated_at
      from catalogue_brands
      where deleted_at is null
    `;
    existingBrands = brandRows.map((b: Record<string, unknown>) => ({
      id: String(b.id),
      name: String(b.name),
      slug: String(b.slug),
      logoUrl: b.logo_url ? String(b.logo_url) : null,
      website: b.website ? String(b.website) : null,
      description: b.description ? String(b.description) : null,
      isActive: Boolean(b.is_active),
      deletedAt: b.deleted_at ? String(b.deleted_at) : null,
      createdAt: new Date(String(b.created_at)).toISOString(),
      updatedAt: new Date(String(b.updated_at)).toISOString(),
    }));
  }

  const seedState = buildNewCatalogueState(csvRows, existingBrands);

  let nextState: CatalogueState;
  let skipped = false;
  let addedProducts = 0;
  let addedCategories = 0;
  let addedFilters = 0;
  let updatedFilters = 0;
  let normalizedBrands = 0;
  let removedDuplicates = 0;
  let mergedCategoryMemberships = 0;

  if (snapshot && !options.force) {
    const merged = mergeCatalogueSeed(snapshot, seedState);
    nextState = merged.state;
    addedProducts = merged.addedProducts;
    addedCategories = merged.addedCategories;
    addedFilters = merged.addedFilters;
    updatedFilters = merged.updatedFilters;
    normalizedBrands = merged.normalizedBrands;
    removedDuplicates = merged.removedDuplicates;
    mergedCategoryMemberships = merged.mergedCategoryMemberships;
    if (!merged.changed) skipped = true;
  } else {
    // No snapshot yet, or an explicit force reseed: write the clean seed.
    nextState = seedState;
  }

  const s = summarizeState(nextState);
  if (skipped) {
    return {
      skipped: true,
      groups: s.groups,
      categories: s.subcategories,
      products: s.products,
      variants: s.variants,
      addedProducts: 0,
      addedCategories: 0,
      addedFilters: 0,
      updatedFilters: 0,
      normalizedBrands: 0,
      removedDuplicates: 0,
      mergedCategoryMemberships: 0,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await sql.begin(async (tx: any) => {
    await replaceCatalogueTables(tx, nextState);
  });

  return {
    skipped: false,
    groups: s.groups,
    categories: s.subcategories,
    products: s.products,
    variants: s.variants,
    addedProducts,
    addedCategories,
    addedFilters,
    updatedFilters,
    normalizedBrands,
    removedDuplicates,
    mergedCategoryMemberships,
  };
}

const isEntryPoint =
  import.meta.url === pathToFileURL(process.argv[1] ?? "").href ||
  (process.argv[1] ?? "").endsWith("seed-southwest-catalog.ts");

if (isEntryPoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
