/**
 * Next.js instrumentation hook: runs once when a server instance starts, before
 * it begins handling requests. Used to hydrate durable persistence early so the
 * first request never reads unhydrated seed state.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Skip during `next build` (including Render build phase before db:migrate).
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.npm_lifecycle_event === "build") {
    return;
  }
  try {
    const { warmRuntimePersistence } = await import("@/lib/persistence-bootstrap");
    await warmRuntimePersistence();
  } catch (error) {
    // Never prevent the server from booting; request handlers surface real errors.
    console.error(
      "[instrumentation] Persistence warm-up failed:",
      error instanceof Error ? error.message : error,
    );
  }
}
