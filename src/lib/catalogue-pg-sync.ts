import postgres from "postgres";
import { config } from "@/lib/config";

type PgSyncGlobal = typeof globalThis & {
  __rexylCatalogueSql?: ReturnType<typeof postgres>;
};

/**
 * PostgreSQL snapshot sync is enabled whenever DATABASE_URL is configured in a
 * server runtime (never during unit tests). The table itself is created by
 * db/migrations/0022_catalogue_state_persistence.sql as part of deploy.
 */
export function isPostgresCatalogueSyncConfigured(): boolean {
  if (process.env.VITEST === "true" || process.env.NODE_ENV === "test") return false;
  // Static prerendering during `next build` must not open database pools or
  // write snapshots before the runtime server starts.
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") {
    return false;
  }
  return config.hasDatabase;
}

function getPgSql(): ReturnType<typeof postgres> | null {
  if (!isPostgresCatalogueSyncConfigured()) return null;
  const g = globalThis as PgSyncGlobal;
  if (!g.__rexylCatalogueSql) {
    g.__rexylCatalogueSql = postgres(config.databaseUrl, {
      max: 4,
      idle_timeout: 30,
      connect_timeout: 8,
      prepare: false,
      onnotice: () => {},
    });
  }
  return g.__rexylCatalogueSql;
}

/**
 * Loads the singleton catalogue snapshot from PostgreSQL. Returns null when no
 * snapshot has been saved yet. Connection/table errors are thrown so the store
 * can surface them instead of silently claiming durable storage.
 */
export async function loadCatalogueSnapshotFromPg<T>(): Promise<{ payload: T; version: number } | null> {
  const sql = getPgSql();
  if (!sql) return null;
  let rows;
  try {
    rows = await sql`
      select payload, version
      from catalogue_state_snapshots
      where id = 'singleton'
      limit 1
    `;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "42P01") {
      throw new Error(
        "catalogue_state_snapshots table is missing. Run `npm run db:migrate` to apply migration 0022.",
      );
    }
    throw error;
  }
  const row = rows[0];
  if (!row?.payload) return null;
  return {
    payload: row.payload as T,
    version: Number(row.version ?? 1),
  };
}

/**
 * Upserts the singleton catalogue snapshot. Throws on failure so a catalogue
 * mutation is only acknowledged after its durable snapshot is stored.
 */
export async function saveCatalogueSnapshotToPg(payload: unknown, version: number): Promise<void> {
  const sql = getPgSql();
  if (!sql) return;
  try {
    await sql`
      insert into catalogue_state_snapshots (id, payload, version, updated_at)
      values ('singleton', ${sql.json(payload as never)}, ${version}, now())
      on conflict (id) do update set
        payload = excluded.payload,
        version = excluded.version,
        updated_at = now()
    `;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "42P01") {
      throw new Error(
        "catalogue_state_snapshots table is missing. Run `npm run db:migrate` to apply migration 0022.",
      );
    }
    throw error;
  }
}
