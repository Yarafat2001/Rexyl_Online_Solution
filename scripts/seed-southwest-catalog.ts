import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import {
  slugify,
  type CatalogueBrand,
  type CatalogueCategory,
  type CatalogueCategoryRequest,
  type CatalogueFilter,
  type CatalogueProduct,
  type CatalogueProductImage,
  type CatalogueProductVariant,
} from "@/domain/catalogue";
import { localStorePath, readLocalJson, writeLocalJsonAtomic } from "@/lib/local-store";

type CsvRow = {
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

type CatalogueState = {
  categories: CatalogueCategory[];
  brands: CatalogueBrand[];
  filters: CatalogueFilter[];
  products: CatalogueProduct[];
  requests: CatalogueCategoryRequest[];
};

const DEFAULT_CSV_PATH = path.resolve(
  "public/assets/aistudio/rexyl_south_west_catalog_fixed_3b329d59.csv",
);
const PUBLIC_PRODUCTS_DIR = path.resolve("public/products");
const CATALOGUE_STATE_FILE = "catalogue-state.json";

const GROUP_META: Record<
  string,
  { name: string; description: string; imageAlt: string; sortOrder: number }
> = {
  knit: {
    name: "Garments (KNIT)",
    description:
      "South West knit garments — trousers, sweatshirts, fleece mid-layers, t-shirts, polo shirts, knits, base layers and headwear.",
    imageAlt: "South West knit garments collection",
    sortOrder: 10,
  },
  woven: {
    name: "Garments (WOVEN)",
    description:
      "South West woven garments — jackets, shirts & blouses, vests, overalls, dresses, aprons and skirts.",
    imageAlt: "South West woven garments collection",
    sortOrder: 20,
  },
  workwear: {
    name: "Garments (WORKWEAR)",
    description:
      "South West workwear — durable jackets, trousers, sweatshirts, fleece mid-layers, t-shirts and polo shirts.",
    imageAlt: "South West workwear garments collection",
    sortOrder: 30,
  },
  "terry-towel": {
    name: "Terry Towel",
    description:
      "South West terry towels — hospitality, gym and promotional cotton towels in core neutral colorways.",
    imageAlt: "South West terry towels collection",
    sortOrder: 40,
  },
};

function parseCsv(text: string): CsvRow[] {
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
      return entry as unknown as CsvRow;
    });
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function toRelativeProductPath(localImageUrl: string): string {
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

function buildBrand(): CatalogueBrand {
  const nowIso = new Date().toISOString();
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

function extractColorCode(colorLabel: string): string | null {
  const match = /\b(\d{3})\s*$/.exec(colorLabel.trim());
  return match?.[1] ?? null;
}

function buildCatalogueStateFromRows(allRows: CsvRow[]): {
  state: CatalogueState;
  downloadedRows: CsvRow[];
  skippedRows: CsvRow[];
  groupsCount: number;
  categoriesCount: number;
  productsCount: number;
  variantsCount: number;
} {
  const nowIso = new Date().toISOString();
  const downloadedRows = allRows.filter(
    (r) => r.downloaded.trim().toLowerCase() === "true",
  );
  const skippedRows = allRows.filter(
    (r) => r.downloaded.trim().toLowerCase() !== "true",
  );

  // Track which raw SKUs appear in more than one (parent_group, category)
  const skuOccurrences = new Map<string, Set<string>>();
  for (const row of downloadedRows) {
    const rawSku = cleanText(row.sku);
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
  const productGroups = new Map<string, CsvRow[]>();

  for (const row of downloadedRows) {
    const groupSlug = slugify(row.parent_group);
    const catName = cleanText(row.category);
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
    const prodKey = `${groupSlug}||${slugify(catName)}||${cleanText(row.sku)}`;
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
    const firstImg = groupFirstImage.get(groupSlug) ?? null;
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
    const catName = cleanText(first.category);
    const catSlug = slugify(catName);
    const categoryId = `cat-${groupSlug}-${catSlug}`;
    const rawSku = cleanText(first.sku);
    const productName = cleanText(first.product_name);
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
      const colorLabel = cleanText(row.color);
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
        imageSourceUrl: cleanText(row.source_image_url) || null,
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

    const sourceProductUrl = cleanText(first.source_product_url);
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

  const brands: CatalogueBrand[] = [buildBrand()];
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

async function downloadAllImages(rows: CsvRow[]): Promise<void> {
  // Clean obsolete/orphaned files under public/products/
  if (fs.existsSync(PUBLIC_PRODUCTS_DIR)) {
    fs.rmSync(PUBLIC_PRODUCTS_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(PUBLIC_PRODUCTS_DIR, { recursive: true });

  const cache = new Map<string, Buffer>();
  const uniqueUrls = Array.from(
    new Set(rows.map((r) => cleanText(r.source_image_url)).filter(Boolean)),
  );
  console.log(`Downloading ${uniqueUrls.length} unique source images for ${rows.length} catalog paths...`);

  const concurrency = 6;
  let index = 0;
  const failures: string[] = [];

  async function worker() {
    while (index < uniqueUrls.length) {
      const url = uniqueUrls[index]!;
      index += 1;
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt += 1) {
        try {
          const res = await fetch(url, {
            headers: { "User-Agent": "RexylCatalogSync/1.0" },
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 100) throw new Error(`Tiny buffer (${buf.length} bytes)`);
          cache.set(url, buf);
          ok = true;
        } catch (err) {
          if (attempt === 3) {
            failures.push(`${url}: ${err instanceof Error ? err.message : String(err)}`);
          } else {
            await new Promise((r) => setTimeout(r, 400 * attempt));
          }
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  if (failures.length > 0) {
    console.error("Failed image downloads:");
    for (const f of failures) console.error("  -", f);
    process.exit(1);
  }

  let written = 0;
  for (const row of rows) {
    const srcUrl = cleanText(row.source_image_url);
    const relPath = toRelativeProductPath(row.local_image_url);
    const buf = cache.get(srcUrl);
    if (!buf) {
      throw new Error(`Missing cached image for ${srcUrl}`);
    }
    const diskPath = path.resolve("public", relPath.replace(/^\/+/, ""));
    if (!diskPath.startsWith(PUBLIC_PRODUCTS_DIR + path.sep)) {
      throw new Error(`Refusing to write outside public/products: ${diskPath}`);
    }
    fs.mkdirSync(path.dirname(diskPath), { recursive: true });
    fs.writeFileSync(diskPath, buf);
    written += 1;
  }
  console.log(`Done: wrote ${written} image files into public/products/ (${cache.size} unique downloads).`);
}

function verifyImagesOnDisk(state: CatalogueState): {
  checked: number;
  missing: string[];
} {
  const missing: string[] = [];
  let checked = 0;
  for (const product of state.products) {
    for (const img of product.images) {
      checked += 1;
      const diskPath = path.resolve("public", img.imageUrl.replace(/^\/+/, ""));
      if (!fs.existsSync(diskPath) || fs.statSync(diskPath).size === 0) {
        missing.push(`${product.sku}: ${img.imageUrl} -> ${diskPath}`);
      }
    }
  }
  return { checked, missing };
}

async function readCurrentCounts(databaseUrl: string): Promise<{
  backend: "postgres" | "local-disk";
  groups: number;
  categories: number;
  productTypes: number;
  products: number;
  images: number;
  variants: number;
  brands: number;
  filters: number;
  requests: number;
  snapshot: CatalogueState | null;
}> {
  if (databaseUrl) {
    const sql = postgres(databaseUrl, { max: 2, connect_timeout: 8, prepare: false });
    try {
      const [
        [g],
        [c],
        [pt],
        [p],
        [img],
        [v],
        [b],
        [f],
        [r],
        snapRows,
      ] = await Promise.all([
        sql`select count(*)::int as n from catalogue_categories where depth = 1`,
        sql`select count(*)::int as n from catalogue_categories where depth = 2`,
        sql`select count(*)::int as n from catalogue_categories where depth = 3`,
        sql`select count(*)::int as n from catalogue_products`,
        sql`select count(*)::int as n from catalogue_product_images`,
        sql`select count(*)::int as n from catalogue_product_variants`,
        sql`select count(*)::int as n from catalogue_brands`,
        sql`select count(*)::int as n from catalogue_filters`,
        sql`select count(*)::int as n from catalogue_category_requests`,
        sql`select payload from catalogue_state_snapshots where id = 'singleton' limit 1`.catch(() => []),
      ]);
      return {
        backend: "postgres",
        groups: g?.n ?? 0,
        categories: c?.n ?? 0,
        productTypes: pt?.n ?? 0,
        products: p?.n ?? 0,
        images: img?.n ?? 0,
        variants: v?.n ?? 0,
        brands: b?.n ?? 0,
        filters: f?.n ?? 0,
        requests: r?.n ?? 0,
        snapshot: (snapRows[0]?.payload as CatalogueState | undefined) ?? null,
      };
    } finally {
      await sql.end();
    }
  }

  const current = readLocalJson<CatalogueState>(
    CATALOGUE_STATE_FILE,
    (v): v is CatalogueState => Boolean(v && typeof v === "object" && Array.isArray((v as CatalogueState).categories)),
  );
  if (!current) {
    return {
      backend: "local-disk",
      groups: 0,
      categories: 0,
      productTypes: 0,
      products: 0,
      images: 0,
      variants: 0,
      brands: 0,
      filters: 0,
      requests: 0,
      snapshot: null,
    };
  }
  return {
    backend: "local-disk",
    groups: current.categories.filter((c) => c.depth === 1).length,
    categories: current.categories.filter((c) => c.depth === 2).length,
    productTypes: current.categories.filter((c) => c.depth === 3).length,
    products: current.products.length,
    images: current.products.reduce((s, p) => s + p.images.length, 0),
    variants: current.products.reduce((s, p) => s + p.variants.length, 0),
    brands: current.brands.length,
    filters: current.filters.length,
    requests: current.requests.length,
    snapshot: current,
  };
}

async function applyToPostgres(databaseUrl: string, state: CatalogueState): Promise<void> {
  const sql = postgres(databaseUrl, { max: 4, connect_timeout: 10, prepare: false });
  try {
    await sql.begin(async (tx) => {
      // Remove previous catalog records in strict FK order.
      // Never touches staff_users, auth sessions, orders, briefs, companies or settings.
      await tx`delete from catalogue_product_variants`;
      await tx`delete from catalogue_product_images`;
      await tx`delete from catalogue_products`;
      await tx`delete from catalogue_category_requests`;
      await tx`delete from catalogue_filters`;
      await tx`delete from catalogue_categories where depth = 3`;
      await tx`delete from catalogue_categories where depth = 2`;
      await tx`delete from catalogue_categories where depth = 1`;
      await tx`delete from catalogue_brands`;

      for (const brand of state.brands) {
        await tx`
          insert into catalogue_brands (
            id, name, slug, logo_url, website, description, is_active, deleted_at, created_at, updated_at
          ) values (
            ${brand.id}, ${brand.name}, ${brand.slug}, ${brand.logoUrl}, ${brand.website},
            ${brand.description}, ${brand.isActive}, ${brand.deletedAt}, ${brand.createdAt}, ${brand.updatedAt}
          )
          on conflict (id) do update set
            name = excluded.name, slug = excluded.slug, description = excluded.description,
            website = excluded.website, is_active = excluded.is_active, updated_at = now()
        `;
      }

      // Insert roots first, then subcategories
      for (const depth of [1, 2] as const) {
        for (const cat of state.categories.filter((c) => c.depth === depth)) {
          await tx`
            insert into catalogue_categories (
              id, parent_id, name, source_label, slug, depth, node_type, description,
              sort_order, is_visible, image_url, image_alt, banner_url, source_url,
              image_search_query, deleted_at, created_at, updated_at
            ) values (
              ${cat.id}, ${cat.parentId}, ${cat.name}, ${cat.sourceLabel}, ${cat.slug},
              ${cat.depth}, ${cat.nodeType}, ${cat.description}, ${cat.sortOrder}, ${cat.isVisible},
              ${cat.imageUrl}, ${cat.imageAlt}, ${cat.bannerUrl}, ${cat.sourceUrl},
              ${cat.imageSearchQuery}, ${cat.deletedAt}, ${cat.createdAt}, ${cat.updatedAt}
            )
            on conflict (id) do update set
              parent_id = excluded.parent_id, name = excluded.name, source_label = excluded.source_label,
              slug = excluded.slug, depth = excluded.depth, node_type = excluded.node_type,
              description = excluded.description, sort_order = excluded.sort_order,
              is_visible = excluded.is_visible, image_url = excluded.image_url,
              image_alt = excluded.image_alt, banner_url = excluded.banner_url, updated_at = now()
          `;
        }
      }

      for (const flt of state.filters) {
        await tx`
          insert into catalogue_filters (
            id, code, label, category_id, input_type, options, sort_order, is_active, created_at, updated_at
          ) values (
            ${flt.id}, ${flt.code}, ${flt.label}, ${flt.categoryId}, ${flt.inputType},
            ${tx.json(flt.options as never)}, ${flt.sortOrder}, ${flt.isActive}, ${flt.createdAt}, ${flt.updatedAt}
          )
          on conflict (id) do update set
            label = excluded.label, options = excluded.options, is_active = excluded.is_active, updated_at = now()
        `;
      }

      for (const prod of state.products) {
        await tx`
          insert into catalogue_products (
            id, sku, name, slug, category_id, brand_id, description, technical_specs,
            attributes, status, is_visible, stock_status, stock_quantity,
            created_by, updated_by, deleted_at, created_at, updated_at
          ) values (
            ${prod.id}, ${prod.sku}, ${prod.name}, ${prod.slug}, ${prod.categoryId},
            ${prod.brandId}, ${prod.description}, ${tx.json(prod.technicalSpecs as never)},
            ${tx.json(prod.attributes as never)}, ${prod.status}, ${prod.isVisible},
            ${prod.stockStatus}, ${prod.stockQuantity}, ${prod.createdBy}, ${prod.updatedBy},
            ${prod.deletedAt}, ${prod.createdAt}, ${prod.updatedAt}
          )
          on conflict (id) do update set
            sku = excluded.sku, name = excluded.name, slug = excluded.slug,
            category_id = excluded.category_id, brand_id = excluded.brand_id,
            description = excluded.description, technical_specs = excluded.technical_specs,
            attributes = excluded.attributes, status = excluded.status, is_visible = excluded.is_visible,
            stock_status = excluded.stock_status, stock_quantity = excluded.stock_quantity, updated_at = now()
        `;

        for (const img of prod.images) {
          await tx`
            insert into catalogue_product_images (
              id, product_id, image_url, image_alt, image_source_url, sort_order, is_primary, updated_at
            ) values (
              ${img.id}, ${prod.id}, ${img.imageUrl}, ${img.imageAlt}, ${img.imageSourceUrl},
              ${img.sortOrder}, ${img.isPrimary}, ${img.updatedAt}
            )
            on conflict (id) do update set
              image_url = excluded.image_url, image_alt = excluded.image_alt,
              sort_order = excluded.sort_order, is_primary = excluded.is_primary, updated_at = now()
          `;
        }

        for (const v of prod.variants) {
          await tx`
            insert into catalogue_product_variants (
              id, product_id, sku, color, size, stock_quantity, stock_status, attributes
            ) values (
              ${v.id}, ${prod.id}, ${v.sku}, ${v.color}, ${v.size},
              ${v.stockQuantity}, ${v.stockStatus}, ${tx.json(v.attributes as never)}
            )
            on conflict (id) do update set
              sku = excluded.sku, color = excluded.color, size = excluded.size,
              stock_quantity = excluded.stock_quantity, stock_status = excluded.stock_status,
              attributes = excluded.attributes
          `;
        }
      }

      // Sync singleton snapshot table so CatalogueStore & admin console read exact same state
      await tx`
        insert into catalogue_state_snapshots (id, payload, version, updated_at)
        values ('singleton', ${tx.json(state as never)}, 1, now())
        on conflict (id) do update set
          payload = excluded.payload,
          version = catalogue_state_snapshots.version + 1,
          updated_at = now()
      `;
    });
  } finally {
    await sql.end();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const doDownload = args.includes("--download-images");
  const doApply = args.includes("--apply");
  const csvArg = args.find((a) => a.startsWith("--csv="))?.slice("--csv=".length);
  const csvPath = csvArg ? path.resolve(csvArg) : DEFAULT_CSV_PATH;
  const databaseUrl = (process.env.DATABASE_URL ?? "").trim();

  if (!fs.existsSync(csvPath)) {
    throw new Error(`CSV file not found: ${csvPath}`);
  }
  const allRows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  const built = buildCatalogueStateFromRows(allRows);

  if (doDownload) {
    await downloadAllImages(built.downloadedRows);
  }

  const current = await readCurrentCounts(databaseUrl);
  const imgCheck = verifyImagesOnDisk(built.state);

  console.log("\n=== CURRENT CATALOG STATE (WILL BE REPLACED) ===");
  console.log(`Backend: ${current.backend}`);
  console.log(
    `Groups (d1): ${current.groups} | Categories (d2): ${current.categories} | Product Types (d3): ${current.productTypes} | Products: ${current.products} | Images: ${current.images} | Variants: ${current.variants} | Brands: ${current.brands} | Filters: ${current.filters} | Requests: ${current.requests}`,
  );

  console.log("\n=== NEW SOUTH WEST CATALOG STATE (FROM CSV) ===");
  console.log(`CSV rows total: ${allRows.length} | downloaded=True: ${built.downloadedRows.length} | skipped (downloaded=False): ${built.skippedRows.length}`);
  console.log(`Groups | Categories | Products | Color Variants`);
  console.log(`${built.groupsCount}      | ${built.categoriesCount}         | ${built.productsCount}       | ${built.variantsCount}`);
  console.log(`Images verified on disk under public/products/: ${imgCheck.checked - imgCheck.missing.length}/${imgCheck.checked}`);
  if (imgCheck.missing.length > 0) {
    console.log("Missing images:");
    for (const m of imgCheck.missing.slice(0, 10)) console.log("  -", m);
  }

  if (!doApply) {
    console.log("\n[DRY-RUN] No catalog records were deleted or modified. Re-run with --apply after confirmation.");
    return;
  }

  if (imgCheck.missing.length > 0) {
    throw new Error(`Cannot apply: ${imgCheck.missing.length} product images are missing on disk. Run with --download-images first.`);
  }

  // Backup existing catalog state before deleting
  const backupDir = path.resolve(".rexyl-data/backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFile = path.join(backupDir, `catalogue-backup-${current.backend}-${stamp}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(current.snapshot ?? current, null, 2), "utf8");
  console.log(`\nBackup saved: ${backupFile}`);

  if (databaseUrl) {
    await applyToPostgres(databaseUrl, built.state);
    console.log("Applied South West catalog inside a single PostgreSQL transaction (including catalogue_state_snapshots).");
  } else {
    writeLocalJsonAtomic(CATALOGUE_STATE_FILE, built.state);
    console.log(`Applied South West catalog atomically to ${localStorePath(CATALOGUE_STATE_FILE)}.`);
  }

  const after = await readCurrentCounts(databaseUrl);
  console.log("\n=== VERIFIED POST-SEED COUNTS ===");
  console.log(`Groups | Categories | Products | Color Variants`);
  console.log(`${after.groups}      | ${after.categories}         | ${after.products}       | ${after.variants}`);
  console.log(`Total images: ${after.images} | On-disk verified: ${imgCheck.checked}/${imgCheck.checked}`);
}

main().catch((err) => {
  console.error("[seed-southwest-catalog] ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
