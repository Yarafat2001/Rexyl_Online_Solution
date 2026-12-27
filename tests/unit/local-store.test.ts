import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  isLocalDiskStoreEnabled,
  readJsonFileWithBackup,
  resolveRepoRoot,
  readLocalJson,
  writeJsonFileAtomicWithDir,
  writeLocalJsonAtomic,
} from "@/lib/local-store";

const tempDirs: string[] = [];
const ENV_KEYS = ["REXYL_DATA_DIR", "REXYL_DISABLE_DISK_STORE", "VITEST"] as const;
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rexyl-local-store-"));
  tempDirs.push(dir);
  return dir;
}

function restoreEnv(): void {
  for (const key of ENV_KEYS) {
    const value = originalEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

type SampleState = { version: number; items: string[] };
const isSampleState = (value: unknown): value is SampleState => {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<SampleState>;
  return typeof state.version === "number" && Array.isArray(state.items);
};

afterEach(() => {
  restoreEnv();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("local durable JSON store", () => {
  it("writes atomically and keeps the previous valid state in a .bak snapshot", () => {
    const dir = makeTempDir();
    const target = path.join(dir, "state.json");

    writeJsonFileAtomicWithDir(dir, "state.json", { version: 1, items: ["a"] });
    expect(readJsonFileWithBackup<SampleState>(dir, "state.json", isSampleState)).toEqual({ version: 1, items: ["a"] });
    expect(fs.existsSync(`${target}.bak`)).toBe(false);

    writeJsonFileAtomicWithDir(dir, "state.json", { version: 2, items: ["a", "b"] });
    expect(readJsonFileWithBackup<SampleState>(dir, "state.json", isSampleState)).toEqual({ version: 2, items: ["a", "b"] });
    expect(JSON.parse(fs.readFileSync(`${target}.bak`, "utf8"))).toEqual({ version: 1, items: ["a"] });
    expect(fs.readdirSync(dir).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("recovers from the rolling .bak when the primary file is corrupt", () => {
    const dir = makeTempDir();
    const target = path.join(dir, "state.json");
    writeJsonFileAtomicWithDir(dir, "state.json", { version: 1, items: ["good"] });
    writeJsonFileAtomicWithDir(dir, "state.json", { version: 2, items: ["newer"] });
    fs.writeFileSync(target, "{ definitely not json", "utf8");

    const recovered = readJsonFileWithBackup<SampleState>(dir, "state.json", isSampleState);
    expect(recovered).toEqual({ version: 1, items: ["good"] });
    expect(JSON.parse(fs.readFileSync(target, "utf8"))).toEqual({ version: 1, items: ["good"] });
  });

  it("treats schema-invalid files as corrupt and returns null when both copies are invalid", () => {
    const dir = makeTempDir();
    const target = path.join(dir, "state.json");
    writeJsonFileAtomicWithDir(dir, "state.json", { version: 1, items: ["good"] });
    writeJsonFileAtomicWithDir(dir, "state.json", { version: 2, items: ["newer"] });

    fs.writeFileSync(target, JSON.stringify({ version: "not-a-number", items: [] }), "utf8");
    expect(readJsonFileWithBackup<SampleState>(dir, "state.json", isSampleState)).toEqual({ version: 1, items: ["good"] });

    fs.writeFileSync(target, JSON.stringify({ nope: true }), "utf8");
    fs.writeFileSync(`${target}.bak`, JSON.stringify({ nope: true }), "utf8");
    expect(readJsonFileWithBackup<SampleState>(dir, "state.json", isSampleState)).toBeNull();
  });

  it("preserves an unreadable primary as .corrupt-<timestamp> instead of overwriting the last good backup", () => {
    const dir = makeTempDir();
    const target = path.join(dir, "state.json");
    writeJsonFileAtomicWithDir(dir, "state.json", { version: 1, items: ["good"] });
    writeJsonFileAtomicWithDir(dir, "state.json", { version: 2, items: ["newer"] });
    fs.writeFileSync(target, "{ broken", "utf8");

    writeJsonFileAtomicWithDir(dir, "state.json", { version: 3, items: ["latest"] });

    expect(readJsonFileWithBackup<SampleState>(dir, "state.json", isSampleState)).toEqual({ version: 3, items: ["latest"] });
    expect(JSON.parse(fs.readFileSync(`${target}.bak`, "utf8"))).toEqual({ version: 1, items: ["good"] });
    const corrupt = fs.readdirSync(dir).filter((name) => name.startsWith("state.json.corrupt-"));
    expect(corrupt).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, corrupt[0]!), "utf8")).toBe("{ broken");
  });

  it("gates disk access through REXYL_DATA_DIR / REXYL_DISABLE_DISK_STORE", () => {
    const dir = makeTempDir();
    process.env.VITEST = "true";
    delete process.env.REXYL_DATA_DIR;
    delete process.env.REXYL_DISABLE_DISK_STORE;

    expect(isLocalDiskStoreEnabled()).toBe(false);
    writeLocalJsonAtomic("env-state.json", { saved: true });
    expect(fs.existsSync(path.join(dir, "env-state.json"))).toBe(false);

    process.env.REXYL_DATA_DIR = dir;
    expect(isLocalDiskStoreEnabled()).toBe(true);
    writeLocalJsonAtomic("env-state.json", { saved: true });
    expect(readLocalJson<{ saved: boolean }>("env-state.json")).toEqual({ saved: true });
    expect(fs.existsSync(path.join(dir, "env-state.json"))).toBe(true);

    process.env.REXYL_DISABLE_DISK_STORE = "1";
    expect(isLocalDiskStoreEnabled()).toBe(false);
    expect(readLocalJson<{ saved: boolean }>("env-state.json")).toBeNull();
  });

  it("throws instead of silently succeeding when data cannot be serialized", () => {
    const dir = makeTempDir();
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => writeJsonFileAtomicWithDir(dir, "circular.json", circular)).toThrow(TypeError);
    expect(fs.existsSync(path.join(dir, "circular.json"))).toBe(false);
  });

  it("anchors the default data directory to the repo root when run from .next/standalone", () => {
    const repoRoot = path.join(makeTempDir(), "app");
    expect(resolveRepoRoot(path.join(repoRoot, ".next", "standalone"))).toBe(repoRoot);
    expect(resolveRepoRoot(repoRoot)).toBe(repoRoot);
    expect(resolveRepoRoot(path.join(repoRoot, "some-standalone-dir"))).toBe(
      path.join(repoRoot, "some-standalone-dir"),
    );
  });
});
