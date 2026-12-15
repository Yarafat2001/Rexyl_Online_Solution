# Database — Rexyl Sourcing Desk

Physical schema for the public site, the buyer intake pipeline, the grounded assistant and the
internal CRM desk. This directory is authoritative; `docs/11-database-schema-and-erd.md` explains the
design and `docs/10-crm-and-admin-desk.md` explains the product behaviour.

```
db/
  migrations/
    0001_extensions_and_enums.sql      extensions, enums, shared trigger function
    0002_identity.sql                  staff users, sessions, recovery codes
    0003_crm_core.sql                  companies, contacts, campaigns, pipeline, tags, merges, views
    0004_briefs.sql                    briefs, versions, stage events, messages, files, consent, ownership
    0005_activity.sql                  activities, tasks, notifications, preferences
    0006_knowledge_and_assistant.sql   knowledge sources/chunks, assistant sessions/messages/feedback
    0007_platform.sql                  outbox, idempotency, audit, integrations, calendars, SLAs, templates
    0008_triggers_and_views.sql        derived commercial stage, append-only guards, reporting views
    0009_seed.sql                      pipeline stages, stage map, decline reasons, calendar, SLAs, tags
```

## Requirements

- PostgreSQL **15 or newer** (uses `gen_random_uuid`, `security_invoker` views, identity columns).
- Extensions: `pgcrypto`, `citext`, `pg_trgm`, `btree_gin`, `vector` (pgvector).
  Neon, Supabase and RDS all provide these; a plain local Postgres needs `pgvector` installed.
- Timezone data available (queries use `Asia/Dhaka`).

## Apply

```bash
# fresh database
createdb rexyl
for f in db/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -d rexyl -f "$f"; done

# verify
psql -d rexyl -c "select count(*) from pipeline_stages;"          # 11
psql -d rexyl -c "select count(*) from brief_stage_map;"          # 16
psql -d rexyl -c "select quote_ident(code) from pipeline_stages order by sort_order;"
```

Migrations are **forward-only** and numbered. Never edit an applied migration: add the next number.
The application runs them with Drizzle (`drizzle-kit migrate`) or a plain runner in CI; either way the
SQL above is the contract.

## Design rules

1. **One brief, one record.** CRM never duplicates a brief; the deal *is* the brief.
2. **One state machine.** `briefs.stage` is the operational truth. `briefs.commercial_stage` is a
   trigger-derived projection (`brief_stage_map`) and cannot be written by the application.
3. **Nothing disappears.** `stage_events`, `brief_versions` and `audit_log` are append-only by trigger.
   `messages`, `ownership_events` and `delivery_events` cannot be deleted. Retention anonymises; it does
   not drop rows.
4. **Every relationship is a real foreign key** with an explicit delete policy. Polymorphic references
   exist only where the domain is genuinely polymorphic (`entity_merges`, `notifications`,
   `external_refs`) and are constrained by an enum plus a check.
5. **Enums are closed sets; lookup tables are business data.** Pipeline stages, decline reasons and tags
   are tables so the business can change them without a deploy.
6. **Money is `numeric(14,2)` + ISO currency.** Never `float`. `estimated_value` is internal forecast
   only and must never reach a buyer-facing surface.
7. **Every external effect goes through `outbox`** in the same transaction as the state change.
8. **Idempotency is storage, not hope.** `idempotency_keys` and `outbox.dedupe_key` are unique.

## Verification

```bash
# syntax (CI runs this before applying)
python - <<'PY'
import glob, pglast
for f in sorted(glob.glob('db/migrations/*.sql')):
    pglast.parse_sql(open(f).read()); print('ok', f)
PY

# schema smoke tests after apply
psql -d rexyl -f db/tests/smoke.sql
```

`db/tests/smoke.sql` is the acceptance gate for the schema: it asserts the constraints, the derived
stage, the append-only guards and the views.

## Backup and restore

- Managed Postgres with PITR enabled (7-day minimum; 30-day preferred).
- Nightly logical dump to private object storage, encrypted, 30-day retention.
- Quarterly restore rehearsal into a scratch database; record the date and duration in the ops log.
- Migrations are applied to staging first; production runs require a verified backup timestamp.

## Capacity expectations

At 200 briefs/month the schema stays trivially small for years. The tables that grow are `activities`,
`audit_log`, `assistant_messages` and `delivery_events`; each has a retention policy in
`docs/11-database-schema-and-erd.md` §12 and can be partitioned by month when it exceeds ~10M rows.
