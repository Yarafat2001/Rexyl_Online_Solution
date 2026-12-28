import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import {
  buildCatalogueStateFromRows,
  cleanCsvText,
  DEFAULT_SOUTHWEST_CSV_PATH,
  parseCsv,
  toRelativeProductPath,
  type CatalogueSeedState,
  type SouthWestCsvRow,
} from "@/content/catalogue-taxonomy-seed";
import { localStorePath, readLocalJson, writeLocalJsonAtomic } from "@/lib/local-store";

const PUBLIC_PRODUCTS_DIR = path.resolve("public/products");
const CATALOGUE_STATE_FILE = "catalogue-state.json";

async function downloadAllImages(rows: SouthWestCsvRow[]): Promise<void> {
  // Clean obsolete/orphaned files under public/products/
  if (fs.existsSync(PUBLIC_PRODUCTS_DIR)) {
    fs.rmSync(PUBLIC_PRODUCTS_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(PUBLIC_PRODUCTS_DIR, { recursive: true });

  const cache = new Map<string, Buffer>();
  const uniqueUrls = Array.from(
    new Set(rows.map((r) => cleanCsvText(r.source_image_url)).filter(Boolean)),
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
    const srcUrl = cleanCsvText(row.source_image_url);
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

function verifyImagesOnDisk(state: CatalogueSeedState): {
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
  snapshot: CatalogueSeedState | null;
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
        snapshot: (snapRows[0]?.payload as CatalogueSeedState | undefined) ?? null,
      };
    } finally {
      await sql.end();
    }
  }

  const current = readLocalJson<CatalogueSeedState>(
    CATALOGUE_STATE_FILE,
    (v): v is CatalogueSeedState =>
      Boolean(v && typeof v === "object" && Array.isArray((v as CatalogueSeedState).categories)),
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

async function applyToPostgres(databaseUrl: string, state: CatalogueSeedState): Promise<void> {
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
  const csvPath = csvArg ? path.resolve(csvArg) : DEFAULT_SOUTHWEST_CSV_PATH;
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
