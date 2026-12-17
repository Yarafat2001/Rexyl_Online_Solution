/**
 * Rexyl Sourcing Desk — outbox worker.
 *
 * A separate process so a slow or failing email provider never delays a buyer's
 * submission or a desk action. Run one or more replicas; `claimOutbox` locks
 * rows, so they do not duplicate work.
 *
 *   npm run worker            # long-running loop
 *   npm run worker -- --once  # drain the current queue and exit
 *
 * The worker needs PostgreSQL. The in-memory adapter lives inside the web
 * process, so it cannot be shared with another process; in demo mode the web
 * app drains its own outbox with `after()`.
 */

import path from "node:path";
import { loadEnvFile } from "node:process";

// tsx does not load Next.js env files, so load them before reading config.
for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // Optional.
  }
}

// Imported after env loading because config is read at module initialisation.
const { assertProductionConfig, config } = await import("@/lib/config");
const { processOutbox } = await import("@/lib/outbox");
const { getRepo } = await import("@/lib/repo-index");

const once = process.argv.includes("--once");
const pollMs = Math.max(500, Number.parseInt(process.env.WORKER_POLL_MS ?? "5000", 10) || 5000);
const batchSize = Math.max(1, Math.min(100, Number.parseInt(process.env.WORKER_BATCH_SIZE ?? "20", 10) || 20));
const workerId = process.env.WORKER_ID?.trim() || `worker-${process.pid}`;

let stopping = false;

function log(level: "info" | "warn" | "error", message: string, extra: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, msg: message, at: new Date().toISOString(), workerId, ...extra });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main(): Promise<void> {
  assertProductionConfig();

  if (!config.hasDatabase) {
    log("error", "worker.database_required", {
      detail:
        "DATABASE_URL is not set. The in-memory adapter is per-process and cannot back a separate worker. " +
        "The web app drains its own outbox for demos; set DATABASE_URL for real delivery.",
    });
    process.exitCode = 1;
    return;
  }

  const repo = await getRepo();
  log("info", "worker.started", { adapter: repo.kind, pollMs, batchSize, once });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      if (stopping) {
        log("warn", "worker.forced_exit", { signal });
        process.exit(1);
      }
      stopping = true;
      log("info", "worker.stopping", { signal, detail: "Finishing the current batch, then exiting." });
    });
  }

  do {
    try {
      const result = await processOutbox(repo, { limit: batchSize, workerId });
      if (result.claimed > 0) {
        log("info", "worker.batch", result);
      }
      if (once) break;
      if (result.claimed === 0) await sleep(pollMs);
    } catch (error) {
      log("error", "worker.cycle_failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      if (once) {
        process.exitCode = 1;
        break;
      }
      await sleep(Math.min(60_000, pollMs * 2));
    }
  } while (!stopping);

  log("info", "worker.stopped");
}

main().catch((error: unknown) => {
  log("error", "worker.fatal", { error: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
});
