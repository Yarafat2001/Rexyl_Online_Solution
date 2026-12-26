import { config } from "@/lib/config";
import type { Repository } from "@/lib/repo";
import { MemoryRepository } from "@/lib/repo-memory";

type RepoGlobal = typeof globalThis & {
  __rexylRepo?: Repository;
  __rexylRepoPromise?: Promise<Repository>;
  __rexylResetHooks?: Set<() => void>;
};

export function onRepoReset(hook: () => void): void {
  const g = globalThis as RepoGlobal;
  if (!g.__rexylResetHooks) g.__rexylResetHooks = new Set();
  g.__rexylResetHooks.add(hook);
}

async function createAndInitRepo(): Promise<Repository> {
  let repo: Repository;
  if (config.hasDatabase) {
    try {
      const { PostgresRepository } = await import("@/lib/repo-postgres");
      repo = new PostgresRepository(config.databaseUrl);
      await repo.init();
      return repo;
    } catch (err) {
      if (!config.isProduction) {
        console.warn(
          "[repo] Postgres unreachable in development, falling back to MemoryRepository:",
          err instanceof Error ? err.message : err,
        );
        repo = new MemoryRepository();
      } else {
        throw err;
      }
    }
  } else {
    repo = new MemoryRepository();
  }
  await repo.init();
  return repo;
}

/**
 * Concurrency-safe singleton accessor: coalesces concurrent cold-start calls
 * onto one shared initialization promise so parallel requests never race to
 * spawn duplicate database connection pools.
 */
export async function getRepo(): Promise<Repository> {
  const g = globalThis as RepoGlobal;
  if (g.__rexylRepo) return g.__rexylRepo;
  if (!g.__rexylRepoPromise) {
    g.__rexylRepoPromise = createAndInitRepo()
      .then((repo) => {
        g.__rexylRepo = repo;
        return repo;
      })
      .catch((err) => {
        delete g.__rexylRepoPromise;
        throw err;
      });
  }
  return g.__rexylRepoPromise;
}

/** Test helper: drop the singleton so the next call builds a fresh adapter. */
export function resetRepo(): void {
  const g = globalThis as RepoGlobal;
  delete g.__rexylRepo;
  delete g.__rexylRepoPromise;
  g.__rexylResetHooks?.forEach((fn) => fn());
}
