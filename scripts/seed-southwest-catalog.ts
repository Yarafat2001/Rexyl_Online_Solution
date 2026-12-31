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
import { normalizeBrandCopy, normalizeBrandDisplayName, slugify } from "../src/domain/catalogue";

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

  // 1. Collect groups and categories in CSV order
  const groupOrder: string[] = [];
  const categoriesByGroup = new Map<string, string[]>();
  const productGroups = new Map<string, CsvRow[]>();

  for (const row of rows) {
    if (!groupOrder.includes(row.parentGroup)) {
      groupOrder.push(row.parentGroup);
      categoriesByGroup.set(row.parentGroup, []);
    }
    const catList = categoriesByGroup.get(row.parentGroup)!;
    if (!catList.includes(row.category)) {
      catList.push(row.category);
    }
    const prodKey = `${row.parentGroup}::${row.category}::${row.sku}`;
    if (!productGroups.has(prodKey)) {
      productGroups.set(prodKey, []);
    }
    productGroups.get(prodKey)!.push(row);
  }

  // 2. Build Products first so we know primary images for categories & groups
  const products: CatalogueProduct[] = [];
  const usedSkus = new Set<string>();
  const usedSlugs = new Set<string>();
  const firstImageByCategoryId = new Map<string, string>();
  const firstImageByGroupId = new Map<string, string>();

  for (const [, groupRows] of productGroups.entries()) {
    const first = groupRows[0];
    if (!first) continue;
    const groupSlug = slugify(first.parentGroup);
    const catSlug = slugify(first.category);
    const groupId = `cat-${groupSlug}`;
    const catId = `cat-${groupSlug}-${catSlug}`;
    const prodId = `prod-${groupSlug}-${catSlug}-${slugify(first.sku)}`;

    // Ensure unique SKU for CatalogueStore & idx_prod_sku_active
    let uniqueSku = first.sku;
    if (usedSkus.has(uniqueSku.toLowerCase())) {
      uniqueSku = `${first.sku}-${groupSlug}-${catSlug}`;
    }
    usedSkus.add(uniqueSku.toLowerCase());

    // Ensure unique slug
    let uniqueSlug = slugify(`${first.productName}-${first.sku}`);
    if (usedSlugs.has(uniqueSlug)) {
      uniqueSlug = slugify(`${first.productName}-${groupSlug}-${catSlug}-${first.sku}`);
    }
    usedSlugs.add(uniqueSlug);

    // Union of all sizes
    const sizeSet = new Set<string>();
    for (const r of groupRows) {
      for (const s of r.sizes) sizeSet.add(s);
    }
    const allSizes = Array.from(sizeSet);

    // Downloaded color rows -> images + variants
    const downloadedRows = groupRows.filter((r) => r.downloaded);
    const seenColors = new Set<string>();
    const colorNames: string[] = [];
    const images: CatalogueProductImage[] = [];
    const variants: CatalogueProductVariant[] = [];

    downloadedRows.forEach((r, idx) => {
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

      variants.push({
        id: `var-${prodId}-${colorSlug}-${idx + 1}`,
        sku: `${uniqueSku}-${colorSlug.toUpperCase()}`,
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
      if (!firstImageByCategoryId.has(catId)) firstImageByCategoryId.set(catId, primaryImageUrl);
      if (!firstImageByGroupId.has(groupId)) firstImageByGroupId.set(groupId, primaryImageUrl);
    }

    products.push({
      id: prodId,
      sku: uniqueSku,
      name: first.productName,
      slug: uniqueSlug,
      categoryId: catId,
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
};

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

  let changed = false;
  let addedCategories = 0;
  let addedFilters = 0;
  let updatedFilters = 0;
  let addedProducts = 0;
  let normalizedBrands = 0;

  // 1. Normalize legacy brand copy and add any brand missing from the snapshot.
  const brandIds = new Set<string>();
  for (const brand of next.brands) {
    brandIds.add(brand.id);
    const nextName = normalizeBrandDisplayName(brand.name);
    const nextDescription = brand.description ? normalizeBrandCopy(brand.description) : brand.description;
    if (nextName !== brand.name || nextDescription !== brand.description) {
      brand.name = nextName;
      brand.description = nextDescription;
      brand.updatedAt = nowIso;
      normalizedBrands += 1;
      changed = true;
    }
  }
  for (const seedBrand of seed.brands) {
    if (brandIds.has(seedBrand.id)) continue;
    next.brands.push(structuredClone(seedBrand));
    brandIds.add(seedBrand.id);
    changed = true;
  }

  // 2. Add missing categories (groups must exist before their children).
  const categoryIds = new Set(next.categories.map((c) => c.id));
  for (const seedCategory of seed.categories) {
    if (categoryIds.has(seedCategory.id)) continue;
    next.categories.push(structuredClone(seedCategory));
    categoryIds.add(seedCategory.id);
    addedCategories += 1;
    changed = true;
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
      changed = true;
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
      changed = true;
    }
  }

  // 4. Add new seed products (and their images + variants), skipping anything
  // already present by id or SKU so admin changes to existing products survive.
  const finalBrandIds = new Set(next.brands.map((b) => b.id));
  const defaultBrandId = finalBrandIds.has("brand-rexyl-core")
    ? "brand-rexyl-core"
    : next.brands[0]?.id ?? null;
  const productIds = new Set(next.products.map((p) => p.id));
  const productSkus = new Set(next.products.map((p) => p.sku.toLowerCase()));
  const productSlugs = new Set(next.products.map((p) => p.slug.toLowerCase()));
  for (const seedProduct of seed.products) {
    if (productIds.has(seedProduct.id) || productSkus.has(seedProduct.sku.toLowerCase())) continue;
    const product = structuredClone(seedProduct);
    if (!product.brandId || !finalBrandIds.has(product.brandId)) {
      product.brandId = defaultBrandId;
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
    next.products.push(product);
    productIds.add(product.id);
    productSkus.add(product.sku.toLowerCase());
    productSlugs.add(product.slug.toLowerCase());
    addedProducts += 1;
    changed = true;
  }

  return {
    state: next,
    changed,
    addedCategories,
    addedFilters,
    updatedFilters,
    addedProducts,
    normalizedBrands,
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
        id, sku, name, slug, category_id, brand_id, description,
        technical_specs, attributes, status, is_visible, stock_status,
        stock_quantity, deleted_at, created_at, updated_at
      ) values (
        ${p.id}, ${p.sku}, ${p.name}, ${p.slug}, ${p.categoryId}, ${p.brandId}, ${p.description},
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
              id, sku, name, slug, category_id, brand_id, description,
              technical_specs, attributes, status, is_visible, stock_status,
              stock_quantity, deleted_at, created_at, updated_at
            ) values (
              ${p.id}, ${p.sku}, ${p.name}, ${p.slug}, ${p.categoryId}, ${p.brandId}, ${p.description},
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

  if (snapshot && !options.force) {
    const merged = mergeCatalogueSeed(snapshot, seedState);
    nextState = merged.state;
    addedProducts = merged.addedProducts;
    addedCategories = merged.addedCategories;
    addedFilters = merged.addedFilters;
    updatedFilters = merged.updatedFilters;
    normalizedBrands = merged.normalizedBrands;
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
