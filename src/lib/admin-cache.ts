import { getRepo, onRepoReset } from "@/lib/repo-index";

const OVERDUE_TTL_MS = 3000;
const overdueCache = new Map<string, { count: number; expiresAt: number }>();

onRepoReset(() => overdueCache.clear());

export async function getCachedOverdueCount(staffId: string): Promise<number> {
  const now = Date.now();
  const hit = overdueCache.get(staffId);
  if (hit && hit.expiresAt > now) return hit.count;
  const repo = await getRepo();
  const count = await repo.countOverdueTasks(staffId);
  overdueCache.set(staffId, { count, expiresAt: now + OVERDUE_TTL_MS });
  return count;
}

export function invalidateOverdueCache(staffId?: string): void {
  if (staffId) overdueCache.delete(staffId);
  else overdueCache.clear();
}
