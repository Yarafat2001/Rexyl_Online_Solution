import { config } from "@/lib/config";
import { getRepo } from "@/lib/repo-index";
import { getCatalogueStoreReady } from "@/lib/catalogue-store";
import { isLocalDiskStoreEnabled } from "@/lib/local-store";
import { fail, ok } from "@/lib/http";

export async function GET(): Promise<Response> {
  const started = Date.now();
  try {
    const repo = await getRepo();
    const catalogue = (await getCatalogueStoreReady()).persistenceInfo;
    const storageMode = repo.kind === "postgres" ? "postgres" : isLocalDiskStoreEnabled() ? "local-disk" : "memory";
    return ok({
      status: "ok",
      adapter: repo.kind,
      storage: {
        mode: storageMode,
        durable: storageMode !== "memory",
        catalogue: catalogue.mode,
        catalogueLastError: catalogue.lastError,
      },
      assistant: config.flags.assistant ? (config.assistant.apiKey ? "ai" : "search") : "disabled",
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    return fail(
      new Request("http://localhost/api/health"),
      503,
      "UNHEALTHY",
      error instanceof Error ? error.message : "The service is not ready.",
    );
  }
}
