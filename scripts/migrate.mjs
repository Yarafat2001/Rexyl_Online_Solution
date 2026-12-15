#!/usr/bin/env node
/**
 * Apply the SQL migrations in `db/migrations` in filename order.
 *
 *   npm run db:migrate
 *
 * Each migration runs in its own transaction and is recorded in
 * `schema_migrations` with a SHA-256 checksum. A migration that has already been
 * applied with different content is refused: the schema is forward-only, and
 * silently editing history is how two environments stop matching.
 *
 * Environment comes from `.env.local`, then `.env`, then the process.
 */

import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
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

const directory = path.resolve(process.cwd(), "db/migrations");
const sql = postgres(url, {
  max: 1,
  prepare: false,
  onnotice: () => {},
  connect_timeout: 15,
});

function checksum(content) {
  return createHash("sha256").update(content).digest("hex");
}

try {
  await sql`
    create table if not exists schema_migrations (
      version    text primary key,
      checksum   text not null,
      applied_at timestamptz not null default now()
    )
  `;

  const files = (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort();
  if (files.length === 0) throw new Error(`No migrations found in ${directory}.`);

  const applied = new Map(
    (await sql`select version, checksum from schema_migrations`).map((row) => [row.version, row.checksum]),
  );

  let ran = 0;
  for (const file of files) {
    const content = await readFile(path.join(directory, file), "utf8");
    const digest = checksum(content);
    const previous = applied.get(file);

    if (previous) {
      if (previous !== digest) {
        throw new Error(
          `${file} changed after it was applied. Do not edit an applied migration; add a new one.`,
        );
      }
      console.log(`skip  ${file}`);
      continue;
    }

    process.stdout.write(`apply ${file} … `);
    await sql.begin(async (tx) => {
      await tx.unsafe(content);
      await tx`insert into schema_migrations (version, checksum) values (${file}, ${digest})`;
    });
    console.log("done");
    ran += 1;
  }

  console.log(ran === 0 ? "Schema is up to date." : `Applied ${ran} migration${ran === 1 ? "" : "s"}.`);
} catch (error) {
  console.error(`\nMigration failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
