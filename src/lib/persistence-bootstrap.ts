import { getCatalogueStoreReady } from "@/lib/catalogue-store";
import { getRepo } from "@/lib/repo-index";

/**
 * Warm durable storage once at server startup:
 * - initializes the repository adapter (PostgreSQL when DATABASE_URL is set,
 *   otherwise the local durable store in REXYL_DATA_DIR / .rexyl-data);
 * - hydrates the catalogue snapshot from PostgreSQL (or the local JSON file)
 *   before the first request is served, so no seed state can overwrite durable data.
 */
export async function warmRuntimePersistence(): Promise<void> {
  await Promise.all([getRepo(), getCatalogueStoreReady()]);
}
