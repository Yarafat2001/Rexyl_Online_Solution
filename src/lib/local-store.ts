import fs from "node:fs";
import path from "node:path";

const DATA_DIR_NAME = ".rexyl-data";
const WRITE_RETRIES = 4;
const RETRY_DELAY_MS = 40;
const RETRYABLE_FS_CODES = new Set(["EPERM", "EBUSY", "EACCES", "ENOTEMPTY", "EMFILE"]);

/**
 * The standalone server (`node .next/standalone/server.js`) calls
 * `process.chdir(__dirname)`, so `process.cwd()` becomes `<repo>/.next/standalone`.
 * Anchor the default data directory to the repository root instead of that
 * build artifact folder, so the standalone server and `next dev` / scripts share
 * the same `.rexyl-data` store and rebuilds never shadow real records.
 */
export function resolveRepoRoot(cwd: string = process.cwd()): string {
  const resolved = path.resolve(/* turbopackIgnore: true */ cwd);
  if (
    path.basename(resolved) === "standalone" &&
    path.basename(path.dirname(resolved)) === ".next"
  ) {
    return path.dirname(path.dirname(resolved));
  }
  return resolved;
}

function resolveDataDir(): string {
  const override = (process.env.REXYL_DATA_DIR ?? "").trim();
  return override ? path.resolve(override) : path.join(resolveRepoRoot(), DATA_DIR_NAME);
}

/**
 * Local JSON file persistence is active whenever running outside unit tests
 * (Vitest sets VITEST=true / NODE_ENV=test) so local evaluation & dev restarts
 * retain submitted briefs, companies, registered buyers, approvals, messages
 * and catalogue edits even before PostgreSQL DATABASE_URL is connected.
 *
 * Tests can opt in explicitly by setting REXYL_DATA_DIR to a temporary folder.
 */
export function isLocalDiskStoreEnabled(): boolean {
  if (process.env.REXYL_DISABLE_DISK_STORE === "1") return false;
  if (process.env.VITEST === "true" || process.env.NODE_ENV === "test") {
    return Boolean((process.env.REXYL_DATA_DIR ?? "").trim());
  }
  return true;
}

export function localStoreDir(): string {
  return resolveDataDir();
}

export function localStorePath(filename: string): string {
  return path.join(resolveDataDir(), filename);
}

function retryableFsError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code !== undefined && RETRYABLE_FS_CODES.has(code);
}

function sleepSync(ms: number): void {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      // Busy wait fallback.
    }
  }
}

function parseJson(raw: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

function readRawFile(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    return raw.trim() ? raw : null;
  } catch {
    return null;
  }
}

function atomicReplace(target: string, contents: string): void {
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  try {
    const fd = fs.openSync(tmp, "w");
    try {
      fs.writeFileSync(fd, contents, "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, target);
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // Best effort cleanup of the temporary file.
    }
  }
}

/**
 * Temp-file + fsync + atomic rename, with retries for transient Windows
 * antivirus / OneDrive rename locks (EPERM/EBUSY/EACCES) and a direct-overwrite
 * fallback when rename is blocked entirely. Throws if the final write fails so
 * callers never report a successful mutation that was not written to disk.
 */
function atomicReplaceWithRetry(target: string, contents: string): void {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < WRITE_RETRIES; attempt += 1) {
    try {
      atomicReplace(target, contents);
      return;
    } catch (error) {
      lastError = error;
      if (!retryableFsError(error) || attempt === WRITE_RETRIES - 1) break;
      sleepSync(RETRY_DELAY_MS * (attempt + 1));
    }
  }

  // Rename can be persistently blocked by a folder-level lock/filter driver.
  // Fall back to truncating/rewriting the target directly; throws on failure.
  try {
    const fd = fs.openSync(target, "w");
    try {
      fs.writeFileSync(fd, contents, "utf8");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch (fallbackError) {
    throw fallbackError ?? lastError ?? new Error(`Could not write ${target}`);
  }
}

function validateOrAccept<T>(
  value: unknown,
  validate?: (value: unknown) => value is T,
): value is T {
  return validate ? validate(value) : true;
}

/**
 * Read a JSON file, falling back to its rolling `.bak` snapshot if the primary
 * file is missing, corrupt, or fails schema validation. When the backup is used
 * successfully the primary file is repaired from it.
 */
export function readJsonFileWithBackup<T>(
  dir: string,
  filename: string,
  validate?: (value: unknown) => value is T,
): T | null {
  const target = path.join(dir, filename);
  const primaryRaw = readRawFile(target);
  if (primaryRaw !== null) {
    const parsed = parseJson(primaryRaw);
    if (parsed.ok && validateOrAccept<T>(parsed.value, validate)) {
      return parsed.value;
    }
    console.warn(`[local-store] ${filename} is unreadable or invalid; checking rolling .bak snapshot.`);
  }

  const backupRaw = readRawFile(`${target}.bak`);
  if (backupRaw !== null) {
    const parsed = parseJson(backupRaw);
    if (parsed.ok && validateOrAccept<T>(parsed.value, validate)) {
      console.warn(`[local-store] Recovered ${filename} from rolling .bak snapshot.`);
      try {
        atomicReplaceWithRetry(target, backupRaw);
      } catch (error) {
        console.warn(
          `[local-store] Could not restore ${filename} from backup:`,
          error instanceof Error ? error.message : error,
        );
      }
      return parsed.value;
    }
  }
  return null;
}

export function readLocalJson<T>(
  filename: string,
  validate?: (value: unknown) => value is T,
): T | null {
  if (!isLocalDiskStoreEnabled()) return null;
  return readJsonFileWithBackup<T>(resolveDataDir(), filename, validate);
}

/**
 * Write JSON durably:
 * - Previous valid state is kept as `<filename>.bak` (atomically, verified before replacing).
 * - A corrupt/schema-invalid primary is preserved as `<filename>.corrupt-<timestamp>`
 *   and never overwrites the last known-good `.bak`.
 * - The new state is written via temp file + fsync + atomic rename with lock retries
 *   and a direct-write fallback for Windows OneDrive/AV locks.
 * - Throws when the write cannot be completed (never silently drops data).
 */
export function writeJsonFileAtomicWithDir(
  dir: string,
  filename: string,
  data: unknown,
  validate?: (value: unknown) => boolean,
): void {
  const target = path.join(dir, filename);
  const backup = `${target}.bak`;
  fs.mkdirSync(dir, { recursive: true });
  const serialized = JSON.stringify(data);
  if (typeof serialized !== "string") {
    throw new Error(`[local-store] Cannot serialize ${filename}: value is not JSON-serializable.`);
  }

  const previousRaw = readRawFile(target);
  if (previousRaw !== null) {
    const parsed = parseJson(previousRaw);
    const previousValid = parsed.ok && (!validate || validate(parsed.value));
    if (previousValid) {
      try {
        atomicReplaceWithRetry(backup, previousRaw);
      } catch (error) {
        console.warn(
          `[local-store] Could not refresh backup for ${filename}:`,
          error instanceof Error ? error.message : error,
        );
      }
    } else {
      // Keep a forensics copy of the unreadable/invalid file instead of destroying .bak.
      const corrupt = `${target}.corrupt-${Date.now()}`;
      try {
        fs.copyFileSync(target, corrupt);
      } catch {
        // Best effort only.
      }
    }
  }

  atomicReplaceWithRetry(target, serialized);
}

export function writeLocalJsonAtomic(
  filename: string,
  data: unknown,
  validate?: (value: unknown) => boolean,
): void {
  if (!isLocalDiskStoreEnabled()) return;
  writeJsonFileAtomicWithDir(resolveDataDir(), filename, data, validate);
}

/** Test helper: database-free listing of data files for diagnostics/tests. */
export function listLocalStoreFiles(): string[] {
  try {
    return fs.readdirSync(resolveDataDir()).sort();
  } catch {
    return [];
  }
}
