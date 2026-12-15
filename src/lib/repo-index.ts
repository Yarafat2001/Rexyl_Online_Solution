import { config } from "@/lib/config";
import type { Repository } from "@/lib/repo";
import { MemoryRepository } from "@/lib/repo-memory";

type RepoGlobal = typeof globalThis & { __rexylRepo?: Repository };

export async function getRepo(): Promise<Repository> {
  const global = globalThis as RepoGlobal;
  if (global.__rexylRepo) return global.__rexylRepo;

  let repo: Repository;
  if (config.hasDatabase) {
    try {
      const { PostgresRepository } = await import("@/lib/repo-postgres");
      repo = new PostgresRepository(config.databaseUrl);
      await repo.init();
      global.__rexylRepo = repo;
      return repo;
    } catch (err) {
      if (!config.isProduction) {
        console.warn("[repo] Postgres unreachable in development, falling back to MemoryRepository:", err instanceof Error ? err.message : err);
        repo = new MemoryRepository();
      } else {
        throw err;
      }
    }
  } else {
    repo = new MemoryRepository();
  }
  await repo.init();
  global.__rexylRepo = repo;
  return repo;
}

/** Test helper: drop the singleton so the next call builds a fresh adapter. */
export function resetRepo(): void {
  const global = globalThis as RepoGlobal;
  delete global.__rexylRepo;
}
