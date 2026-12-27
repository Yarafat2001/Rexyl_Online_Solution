/**
 * Typed runtime configuration.
 *
 * Everything the application needs from the environment is read here once, so
 * there is no scattered `process.env` access and no silent `undefined` in a
 * request path. Feature flags are explicit and default to the safe value.
 */

function str(name: string, fallback = ""): string {
  const value = process.env[name];
  return value === undefined || value.trim() === "" ? fallback : value.trim();
}

function flag(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function int(name: string, fallback: number): number {
  const value = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) ? value : fallback;
}

export const config = {
  appUrl: str("APP_URL", str("RENDER_EXTERNAL_URL", "http://localhost:3000")),
  dppResolverDomain: str("NEXT_PUBLIC_DPP_RESOLVER_DOMAIN"),
  nodeEnv: str("NODE_ENV", "development"),
  databaseUrl: str("DATABASE_URL"),
  /** When no database is configured the app uses the local durable store (.rexyl-data). */
  get hasDatabase(): boolean {
    return this.databaseUrl.length > 0;
  },
  sessionSecret: str("SESSION_SECRET", "development-only-secret-change-me-please-32b"),
  assistant: {
    enabled: flag("ASSISTANT_ENABLED", true),
    provider: str("AI_PROVIDER").toLowerCase(),
    apiKey: str("AI_API_KEY"),
    model: str("AI_MODEL"),
    dailyTokenBudget: int("AI_DAILY_TOKEN_BUDGET", 200_000),
    maxTurns: 8,
    maxInputChars: 600,
    topK: 5,
    minScore: 0.18,
  },
  email: {
    provider: str("EMAIL_PROVIDER").toLowerCase(),
    apiKey: str("EMAIL_API_KEY"),
    from: str("EMAIL_FROM", "Rexyl Sourcing <sourcing@rexyl.net>"),
  },
  flags: {
    assistant: flag("ASSISTANT_ENABLED", true),
    crm: flag("CRM_ENABLED", true),
    finance: flag("FINANCE_ENABLED", false),
    attachments: flag("ATTACHMENTS_ENABLED", false),
  },
  seed: {
    staffEmail: str("SEED_STAFF_EMAIL", "admin@rexyl.net"),
    staffPassword: str("SEED_STAFF_PASSWORD", "ChangeMe!2026"),
    staffName: str("SEED_STAFF_NAME", "Rexyl Admin"),
  },
  redisUrl: str("REDIS_URL"),
  isProduction: str("NODE_ENV", "development") === "production",
} as const;

/** Fail fast in production if a secret is still the development default. */
export function assertProductionConfig(): void {
  if (!config.isProduction) return;
  if (config.sessionSecret.length < 32 || config.sessionSecret.includes("development-only")) {
    throw new Error("SESSION_SECRET must be set to at least 32 random bytes in production.");
  }
  if (!config.hasDatabase) {
    throw new Error("DATABASE_URL is required in production; the local disk adapter is not durable on cloud instances.");
  }
}
