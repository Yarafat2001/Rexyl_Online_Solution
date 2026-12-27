import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), ".rexyl-data");

/**
 * Local JSON file persistence is active whenever running outside unit tests
 * (Vitest sets VITEST=true / NODE_ENV=test) so local evaluation & dev restarts
 * retain submitted briefs, registered buyers, approvals, messages and catalogue
 * edits even before PostgreSQL DATABASE_URL is connected.
 */
export function isLocalDiskStoreEnabled(): boolean {
  if (process.env.VITEST === "true" || process.env.NODE_ENV === "test") return false;
  if (process.env.REXYL_DISABLE_DISK_STORE === "1") return false;
  return true;
}

export function localStorePath(filename: string): string {
  return path.join(DATA_DIR, filename);
}

export function readLocalJson<T>(filename: string): T | null {
  if (!isLocalDiskStoreEnabled()) return null;
  const target = localStorePath(filename);
  try {
    if (!fs.existsSync(target)) return null;
    const raw = fs.readFileSync(target, "utf8");
    if (!raw.trim()) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[local-store] Failed to read ${filename}, falling back to seed:`, err instanceof Error ? err.message : err);
    return null;
  }
}

export function writeLocalJsonAtomic(filename: string, data: unknown): void {
  if (!isLocalDiskStoreEnabled()) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const target = localStorePath(filename);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), "utf8");
    fs.renameSync(tmp, target);
  } catch (err) {
    console.warn(`[local-store] Failed to write ${filename}:`, err instanceof Error ? err.message : err);
  }
}
