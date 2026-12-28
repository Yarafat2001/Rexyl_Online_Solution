# Rexyl Sourcing Desk

A communication-first buyer intake system, a grounded assistant and an in-house CRM desk — built as one
TypeScript application. The public site teaches the process, the brief wizard captures a structured
requirement, and the desk carries it through a defined state machine with named ownership, a written
reason at every step and an audit trail.

The design record is in [`docs/`](docs/README.md), the physical schema is in [`db/`](db/README.md) and
the typed contracts are in [`spec/`](spec/). This README is the runbook.

---

## 1. Quick start (no database)

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. With no `DATABASE_URL`, the app uses the **local durable store**: the
memory repository and catalogue store persist to atomic JSON files in `.rexyl-data/` (override the
folder with `REXYL_DATA_DIR`), so briefs, companies, buyers, approvals, messages and catalogue edits
survive server restarts and PC reboots. Unit tests run the same repositories with disk persistence
disabled (`VITEST=true`).

**Demo staff** (all use the same password):

| Email | Role |
|---|---|
| `md@rexyl.net` | Super Admin (MD/CEO) — full access including finance |
| `admin@rexyl.net` | Admin — operational desk only |

Password: `ChangeMe!2026`

Useful pages:

- `/` — homepage, communication standard and assistant
- `/brief` — buyer brief wizard (creates a real record and a signed status link)
- `/admin` — dedicated admin console (redirects to `/admin/login` when signed out; legacy `/desk/*` and `/login` redirect here)
- `/how-we-communicate`, `/capabilities`, `/materials`, `/about`, `/privacy`, `/terms`

### Buyer portal locally (no email provider needed)

Run the app with the buyer portal experiment enabled:

```powershell
$env:NEXT_PUBLIC_EXPERIMENT = "1"
npm run dev
```

1. Sign in to <http://localhost:3000/admin/login> and open a brief (for example `RX-2026-001001`).
2. Click **Approve Buyer Access**. The buyer is enrolled as pending, then approved, and a single-use
   profile setup / sign-in link is generated.
3. With `EMAIL_PROVIDER` empty and the request on `localhost`/`127.0.0.1`, the link is shown directly
   on the brief page as **Open buyer sign-in link**. Open it, press **Continue to buyer portal** on the
   confirmation page, complete the profile, and you are inside `/customer/dashboard`.
4. Later, sign in at `/customer/login` with the approved business email (the browser shows a fresh
   local sign-in link instead of emailing it) or with the personal password set on `/customer/profile`.
5. Buyers never self-register: submitted briefs create a `PENDING_APPROVAL` account, and portal access
   stays blocked until an MD or Admin approves it. The local preview and link generation require both
   loopback and no configured email provider; production deployments always send links by email.

### Local durable store (`.rexyl-data/`)

- `desk-state.json` holds staff, sessions, companies, contacts, briefs, buyers, approvals, messages,
  audit logs and the rest of the desk repository state.
- `catalogue-state.json` holds categories, brands, filters, products and category requests.
- Every mutation writes a unique temp file, `fsync`s it and renames it into place. The previous valid
  file is kept as `<file>.bak`; if the primary file is corrupt or fails schema validation it is
  recovered from `.bak` automatically. Unreadable files are preserved as `<file>.corrupt-<timestamp>`
  instead of deleting the last good backup.
- Transient Windows OneDrive/antivirus rename locks (`EPERM`/`EBUSY`/`EACCES`) are retried, then fall
  back to a direct durable write. Failed writes throw instead of silently reporting success.
- `REXYL_DATA_DIR=/absolute/path` moves the folder; `REXYL_DISABLE_DISK_STORE=1` forces RAM-only mode.
- This mode is single-process and local-machine only. Use PostgreSQL (`DATABASE_URL`) for cloud or
  multi-user production.

---

## 2. Run with PostgreSQL

The production adapter is PostgreSQL 17+ with `pgvector` (used by the knowledge base). Two ways to
run it locally:

### With Docker

```bash
docker compose up -d
cp .env.example .env.local          # already points at the compose database
npm run db:migrate                  # applies db/migrations in order
npm run db:seed                     # staff, companies, contacts, demo briefs, approved knowledge
npm run db:smoke                    # 26 schema assertions, rolled back
npm run dev
```

### Without Docker (rootless local PostgreSQL)

`scripts/local-pg.sh` runs PostgreSQL 18 extracted from Ubuntu packages under
`~/.local/opt/rexyl-pg`, with data in `~/.local/share/rexyl-pgdata` on `127.0.0.1:5432`.

```bash
npm run db:local:start              # initdb on first run, then start PostgreSQL
cp .env.example .env.local          # set DATABASE_URL=postgres://rexyl:rexyl@127.0.0.1:5432/rexyl
npm run db:migrate
npm run db:seed
npm run db:smoke
npm run dev
```

`npm run db:local:stop`, `npm run db:local:status` and `npm run db:local:psql` manage the
local server. The script only needs the extracted packages already installed on this machine
(`postgresql-18`, `postgresql-client-18`, `postgresql-18-pgvector`, `libpq5`).

`db:seed` uses the same repository methods as the application, so it cannot drift from the state
machine or the schema. It is idempotent for staff and knowledge; demo briefs are only created when the
database has no briefs at all. Set `SEED_STAFF_PASSWORD` before seeding to use a different password.

> **Migrations are forward-only.** `scripts/migrate.mjs` records a SHA-256 checksum per file and refuses
> to run if an already-applied file changed. Add a new migration instead of editing history.

---

## 3. The outbox worker

User-visible email is written to an `outbox` table in the same transaction as the business change. A
separate worker delivers it, so a slow provider never delays a buyer's submission.

```bash
npm run worker              # long-running loop
npm run worker -- --once    # drain the current queue and exit
```

The worker requires `DATABASE_URL`. The local durable store is per-process, so a separate worker
cannot see the web process's outbox; in local no-database mode the submit route and the reply action
drain their own outbox with Next's `after()`. Delivery is at-least-once; message rows are reused by subject on retry, and
notification inserts are deduplicated.

Without `EMAIL_PROVIDER`, email is logged instead of sent. Configure `EMAIL_PROVIDER`, `EMAIL_API_KEY`
and `EMAIL_FROM` for real delivery.

---

## 4. The grounded assistant

The assistant answers only from **approved** knowledge sources and always returns citations. It refuses
commercial terms (price, MOQ, lead time, capacity, certification claims) before retrieval, and falls
back rather than guessing.

- With `AI_PROVIDER` empty it runs as grounded **search** over approved knowledge. This is the default
  and is fully functional.
- Set `AI_PROVIDER=openai|anthropic|gemini`, `AI_API_KEY` and `AI_MODEL` to use a language model behind
  the same retrieval, output guard and citation contract.
- `ASSISTANT_ENABLED=false` removes the assistant UI and endpoint.

The assistant is never the front door. The primary call to action is the brief.

---

## 5. Tests

```bash
npm run typecheck   # TypeScript, strict
npm run test        # Vitest: state machine, completeness, SLA, pipeline, permissions,
                    # assistant, auth, memory repository, outbox
npm run test:e2e    # Playwright through real Chrome against a dev server
npm run build       # production build
npm run verify      # typecheck + unit tests + build
```

The browser test creates a brief through the public API, signs in as a coordinator, assigns it, moves it
through `TRIAGE → UNDER_REVIEW`, logs a note, queues a written reply and creates a task. It exists to
cover the server actions and the flash-redirect contract, which unit tests cannot.

If Chrome is not installed, remove `channel: "chrome"` from `playwright.config.ts` and run
`npx playwright install chromium` once.

---

## 6. Layout

```
src/
  app/                 Next.js App Router
    api/               buyer, status, assistant, auth and health route handlers
    brief/             public brief wizard
    status/[token]/    account-free buyer status page (signed link)
    desk/              staff desk; actions.ts holds every desk mutation
  components/          forms, assistant panel, site chrome, UI primitives
  content/site.ts      approved copy with a copy gate (unapproved claims render fallbacks)
  domain/              stages, permissions, Zod schemas, commercial projection
  lib/                 repository contract + memory/Postgres adapters, auth, outbox,
                       assistant, email, SLA arithmetic, config
db/migrations/         authoritative physical schema (0001-0022)
db/tests/smoke.sql     schema assertions
spec/                  reference state machine, assistant policy, OpenAPI, CRM contracts
worker/main.ts         outbox worker
scripts/               migrate, seed, schema smoke
tests/unit/            Vitest
tests/e2e/             Playwright
docs/                  design package (01–12)
```

### Repository adapters

Business rules live in `src/domain` and `src/lib/*`, never in an adapter. `src/lib/repo.ts` is the
contract; `repo-memory.ts` and `repo-postgres.ts` implement it. The adapter is chosen once from
`DATABASE_URL` in `src/lib/repo-index.ts`.

`briefs.stage` is the single source of truth (16 stages). `briefs.commercial_stage` is a trigger-derived
projection for the pipeline — application code never writes it. The desk's pipeline therefore cannot
disagree with the brief.

---

## 7. Security and operations

- **Staff auth:** email + password (scrypt), opaque session token stored as a SHA-256 hash in
  `staff_sessions`, `httpOnly`/`SameSite=Lax` cookie, 8-hour expiry. TOTP MFA is schema-ready but not
  enabled.
- **Buyers:** no account. Access is a signed, expiring token in the status URL; the buyer projection
  excludes internal notes, ownership, estimated value and decline analysis.
- **CSRF:** cookie-authenticated and browser write endpoints check the request origin; SameSite is the
  second layer.
- **Rate limits:** in-process by default. Set `REDIS_URL` to share limits across replicas.
- **Health:** `GET /api/health` reports adapter, assistant mode and latency. Use it for liveness.
- **Production config:** `SESSION_SECRET` (32+ random bytes) and `DATABASE_URL` are required; the app
  fails fast if either is missing or still the development default.
- **Logs:** structured JSON lines for outbox and worker events. `requestId` is carried on API errors.

Deploy the web app and the worker as separate processes from the same image. Run migrations before
starting the new version. Do not expose the worker port; it has none.

---

## 8. Known boundaries

These are deliberate, documented limits rather than unfinished work:

1. **Response-time commitments (CR-04).** The MD has not approved a public response window. Pages render
   qualified copy (“we aim to respond within two business days”), and unapproved strings are gated in
   `src/content/site.ts`. Internal SLA targets still drive the desk queue but are not published as a
   guarantee.
2. **Attachments are off** (`ATTACHMENTS_ENABLED=false`). The schema and scan-status model exist; the
   upload flow and object storage are not wired.
3. **Admin REST API is a design contract.** `spec/openapi.yaml` documents both surfaces; desk mutations
   are implemented as Next server actions, not separate REST endpoints.
4. **Buyer token format.** The OpenAPI path uses `/briefs/{id}`; the implementation puts the signed token
   in that position. The token is opaque and verifies to the brief id server-side.
5. **MFA is schema-ready, not enabled.** TOTP enrolment and recovery codes are the next auth step.
6. **The local durable store is single-process, not multi-instance.** `.rexyl-data/` JSON files
   survive local restarts and reboots for development, demos and single-user use; unit tests use the
   same repositories with disk writes disabled. Production and any multi-user/cloud deployment must
   use PostgreSQL (`DATABASE_URL`), where desk records live in relational tables and the catalogue
   snapshot is stored in `catalogue_state_snapshots` (migration 0022).

---

## 9. Environment

See [`.env.example`](.env.example). The important ones:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Omit to use the local durable store (`.rexyl-data/`). |
| `REXYL_DATA_DIR` | Optional folder for local durable JSON state. Defaults to `.rexyl-data/` in the project directory. |
| `REXYL_DISABLE_DISK_STORE` | Set to `1` to force RAM-only mode (unit tests disable disk writes automatically). |
| `SESSION_SECRET` | Signs sessions and buyer links. Required in production. |
| `APP_URL` | Public origin used in emails and absolute links. |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL` | Optional model provider; empty means grounded search. |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM` | Optional email provider; empty means log only. |
| `SEED_STAFF_PASSWORD` | Password used by `db:seed`. |
| `RESET_SEED_STAFF_PASSWORDS` | Temporary opt-in to reset all four seeded staff passwords during `db:seed`. |
| `REDIS_URL` | Optional shared rate limiting. |
| `WORKER_POLL_MS`, `WORKER_BATCH_SIZE`, `WORKER_ID` | Worker tuning. |

## 10. Test deploy to Render for free

The root [`render.yaml`](render.yaml) is a free Render Blueprint for the Next.js web app. It asks
for `DATABASE_URL` instead of creating a database, so you can connect an existing free Render
PostgreSQL database (Render allows one active free database per workspace). Only use a database
that is safe to share with this test app: the web service runs migrations and seeds demo staff/data
as part of each deploy build, not every time the free service wakes.

The Blueprint enables `NEXT_PUBLIC_EXPERIMENT=1` and sets
`NEXT_PUBLIC_DPP_RESOLVER_DOMAIN=rexyl-sourcing-desk.onrender.com` so the Render deployment matches
the experimental local build (buyer portal, approval workflow, navbar search, Insights/DPP). Both
are public build-time variables: after changing either one, trigger a fresh deploy so Next.js
rebuilds with the new value. Existing staff accounts are
reused without changing their passwords; newly created
accounts use `SEED_STAFF_PASSWORD`. Seed logs never print this value. Sign in as `md@rexyl.net`
with its existing password if the account was already present.

To recover access to seeded staff accounts, set a new `SEED_STAFF_PASSWORD` of at least 12
characters and set `RESET_SEED_STAFF_PASSWORDS=true` in Render, then deploy once. This resets all
four seeded staff passwords and revokes their active sessions. Remove `RESET_SEED_STAFF_PASSWORDS`
after the reset deployment; the flag is intentionally off by default and resets passwords on every
seed run while enabled.

With `DATABASE_URL` set, desk data is stored in PostgreSQL and the catalogue is saved to the durable
`catalogue_state_snapshots` table created by migration `0022`; Render's build runs `db:migrate`
before starting the new release, so both survive redeploys. The Super Admin (MD/CEO) can download a
full JSON backup at `/api/admin/backup` (button on `/admin/settings`).

The Blueprint copies the app's `public/images` and Next.js build assets into the standalone runtime.
It intentionally does not publish the reference PDF or HTML files under `public/assets/aistudio`.
The standalone server binds to `0.0.0.0` so Render can route public requests to it. The free setup
omits the separate worker; the app drains the outbox inline, and email delivery is logged until an
email provider and its credentials are configured in Render.

Free Render web services spin down after 15 minutes without traffic and can take about a minute to
wake; this free-tier cold start cannot be removed by app code. Free PostgreSQL has a 1 GB limit and
expires after 30 days, so this setup is for testing only; export any data you want to keep before it
expires. From Render, create a new Blueprint using this repository, choose the Free web plan, and
provide the existing database's internal connection string for `DATABASE_URL`.
