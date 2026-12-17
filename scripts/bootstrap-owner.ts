#!/usr/bin/env node
/**
 * Controlled one-time bootstrap for the first Super Admin (PDF §5.4 / AC-03).
 *
 * This is intentionally a server-side CLI, never a web route or public API.
 * It creates the first active MD (Super Admin) and records an immutable
 * `super_admin.bootstrapped` audit event. Once completed, the DB bootstrap
 * marker and the presence of an active MD disable all further use.
 *
 * Required environment (can live in .env.local):
 *   DATABASE_URL
 *   BOOTSTRAP_OWNER_EMAIL
 *   BOOTSTRAP_OWNER_NAME
 *   BOOTSTRAP_OWNER_PASSWORD   (min 12 chars; only the scrypt hash is stored)
 * Optional:
 *   BOOTSTRAP_ACTOR            (label written to the audit event)
 *
 *   npm run bootstrap:owner
 */

import path from "node:path";
import { loadEnvFile } from "node:process";

for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // Optional.
  }
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Bootstrap requires the target database.");
  process.exit(1);
}

const email = (process.env.BOOTSTRAP_OWNER_EMAIL ?? "").trim().toLowerCase();
const fullName = (process.env.BOOTSTRAP_OWNER_NAME ?? "").trim();
const password = process.env.BOOTSTRAP_OWNER_PASSWORD ?? "";
const actor = (process.env.BOOTSTRAP_ACTOR ?? "bootstrap-cli").trim();

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Set BOOTSTRAP_OWNER_EMAIL to the designated owner's verified email address.");
  process.exit(1);
}
if (fullName.length < 2) {
  console.error("Set BOOTSTRAP_OWNER_NAME to the designated owner's full name.");
  process.exit(1);
}
if (password.length < 12) {
  console.error("Set BOOTSTRAP_OWNER_PASSWORD to a strong password of at least 12 characters.");
  process.exit(1);
}

const { PostgresRepository } = await import("../src/lib/repo-postgres");
const { hashPassword } = await import("../src/lib/crypto");

const repo = new PostgresRepository(url);
await repo.init();

const before = await repo.getBootstrapState();
if (!before.enabled) {
  console.error(
    before.completedAt
      ? `Bootstrap has already been completed at ${before.completedAt}. The bootstrap capability is disabled.`
      : "An active Super Admin already exists. Bootstrap is disabled; invite staff through the CRM.",
  );
  process.exit(1);
}

const passwordHash = await hashPassword(password);
const result = await repo.completeBootstrap({
  email,
  fullName,
  passwordHash,
  actorLabel: actor,
});

console.log(
  JSON.stringify(
    {
      bootstrapped: true,
      staffId: result.staff.id,
      email: result.staff.email,
      role: result.staff.role,
      completedAt: result.state.completedAt,
      bootstrapEnabled: result.state.enabled,
    },
    null,
    2,
  ),
);
console.log("First Super Admin created. The bootstrap capability is now disabled.");
process.exit(0);
