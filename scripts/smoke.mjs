#!/usr/bin/env node
/**
 * Run `db/tests/smoke.sql` against DATABASE_URL.
 *
 *   npm run db:smoke
 *
 * The script opens a transaction, exercises the schema's constraints and views,
 * then rolls back. Exit code 1 means the schema is not fit to run the app.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadEnvFile } from "node:process";
import postgres from "postgres";

for (const file of [".env.local", ".env"]) {
  try {
    loadEnvFile(path.resolve(process.cwd(), file));
  } catch {
    // Optional.
  }
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env.local or set it in the shell.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 15 });

try {
  const suite = await readFile(path.resolve(process.cwd(), "db/tests/smoke.sql"), "utf8");
  const results = await sql.unsafe(suite);
  for (const result of Array.isArray(results) ? results : [results]) {
    if (result && Array.isArray(result) && result.length > 0) {
      console.table(result);
    }
  }
  console.log("Schema smoke test passed.");
} catch (error) {
  console.error(`Schema smoke test FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
