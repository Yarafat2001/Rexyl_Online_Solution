# 12 — Technology Stack and Engineering Approach

**Status:** Locked decision (ADR-17), supersedes the loose "tech choices" table in `04` §9.
**Audience:** engineering, DevOps, whoever maintains this after handover.
**Rule:** this document explains *why*; `docs/04` explains the architecture, `docs/11` and `db/` own the
schema. If code and this document disagree, the code wins and this document is corrected in the same PR.

---

## 1. The decision in one paragraph

Build the product **TypeScript end-to-end** — one Next.js application (public site, brief wizard, admin
CRM desk) plus a worker process, one PostgreSQL database with `pgvector`, and managed infrastructure —
and **keep explicit seams** where a different language could be added later without a rewrite. That is
the best combination for *this* system: a small team, ~200 briefs/month, a business-application workload
(workflow, RBAC, audit, reporting), a grounded AI assistant, and a five-year maintenance horizon.
Rust, .NET and FastAPI are all excellent and all rejected **as the core runtime today** — for reasons in
§9 — while each keeps a documented door (§8) in case the constraints change.

This is not "TypeScript because it is trendy". It is: the cheapest correct system that does not paint us
into a corner.

---

## 2. Why this combination

| Principle | What it means here |
|---|---|
| **One language until proven otherwise** | Frontend, API, worker, validation and domain rules share TypeScript types. No contract drift between two runtimes, no duplicated schemas, one hiring profile. |
| **Boring, managed, replaceable** | PostgreSQL, Redis, S3-compatible storage, an email API. No exotic broker, no self-hosted ML platform, no vendor SDK leaking into the domain. |
| **The database is the contract** | Constraints, triggers and migrations (`db/`) enforce invariants. Any future backend in any language can adopt the same schema. |
| **Contract-first, not framework-first** | The HTTP surface is OpenAPI 3.1 (`spec/*.openapi.yaml`). The frontend depends on the contract, not on Next.js internals — which is what makes a future .NET backend a swap, not a rewrite. |
| **Monolith, not microservices** | One deployable + one worker. Microservices add network failure modes a 3-person team cannot staff. |
| **Seams over speculation** | We do not build a Python or Rust service "just in case". We define the interface and the trigger that would justify one. |
| **Everything observable** | Traces, structured logs, metrics and an append-only audit log from day one — not bolted on after the first incident. |

---

## 3. The stack

Versions are *targets*: pin the current stable/LTS at kickoff and let the upgrade policy (§11) move them.
The architecture does not depend on a specific minor version.

### 3.1 Frontend

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19** | SSR/SSG for SEO on the marketing site, React Server Components for the data-heavy desk, one deployable with the API |
| Language | **TypeScript, `strict: true`** | Refactor safety across a domain that will change a lot in year one |
| Rendering | RSC + SSG/ISR for public pages; client components only for the wizard and interactive desk | Fast first paint for buyers, rich interaction only where needed |
| Styling | **Tailwind CSS v4 + CSS-variable design tokens + Radix primitives** | Preserves the prototype's identity, accessible behaviour without an opaque UI kit |
| Forms | **React Hook Form + Zod** | One schema validated on client and server; good keyboard/screen-reader control |
| Data | Typed `fetch`/server-side client generated from OpenAPI; **TanStack Query** for client cache | Contract-driven, no hidden coupling to a framework |
| Tables/charts | TanStack Table + a light chart library | Desk lists and reports without a heavy dashboard dependency |
| Accessibility | WCAG 2.2 AA, axe in CI | Part of acceptance, not a later audit |

### 3.2 Backend

| Layer | Choice | Why |
|---|---|---|
| Runtime | **Node.js 24 LTS + TypeScript** | Same language as the frontend; mature Postgres/HTTP ecosystem; long support window |
| API style | **REST via Next.js Route Handlers**, contract in OpenAPI 3.1 | Portable to any future backend; testable; cache-friendly; no GraphQL tax for this shape |
| Architecture | **Modular monolith** (domain → application → adapters) | Clear module boundaries without distributed-systems cost |
| Validation | **Zod 4**, server-authoritative | Reject unknown keys, enforce limits, share with the client |
| Auth | **Auth.js v5 + TOTP MFA**, sessions in `staff_sessions`, RBAC resolved from the DB | Staff-only; buyers stay account-free via signed draft tokens |
| Jobs | **Postgres outbox + a worker process** (`FOR UPDATE SKIP LOCKED`) | Reliable retries without a broker; same repo, separate process |
| Cache / limits | **Redis** (managed) | Rate limits, idempotency locks, hot caches — never the system of record |
| Files | **Private S3-compatible bucket** with presigned upload + scan | The DB stores metadata only |
| Email | **Resend or Amazon SES** + webhooks | Deliverability and delivery evidence |

**Module boundaries** (enforced by lint/import rules, not discipline):

```
intake · qualification · notifications · documents · admin/CRM · assistant · knowledge · audit · platform
```

Each module owns its tables and exposes a service interface. Cross-module writes go through that
interface. This is what lets a module later move to another runtime without untangling the app.

### 3.3 Database

| Layer | Choice | Why |
|---|---|---|
| Engine | **PostgreSQL 17+** (Neon/Supabase or managed) | Relational integrity, JSONB for the brief payload, real constraints/triggers |
| Extensions | `pgcrypto`, `citext`, `pg_trgm`, `btree_gin`, **`pgvector`** | UUIDs, case-insensitive email, trigram search, vector retrieval — all in one store |
| Access | **Drizzle ORM** for typed queries + the committed **SQL migrations** in `db/` | SQL-first schema review; no ORM-generated drift; typed result shapes |
| Search | Postgres trigram + GIN/JSONB indexes | No Elasticsearch needed at this scale |
| Vectors | `pgvector` in the same database | Transactional knowledge approval; one backup, one connection pool |

The schema is the durable asset: **42 tables, 7 views, 23 triggers (14 explicit + 9 generated
`updated_at` guards), 9 forward-only migrations**, with the
append-only guards, derived pipeline and relationship contract described in `docs/11`.

### 3.4 AI assistant

| Layer | Choice | Why |
|---|---|---|
| Pattern | Retrieval-augmented generation over **approved** sources only | Satisfies BRD FR-05 without ungrounded claims |
| Provider | **Behind an interface** (OpenAI / Anthropic / Gemini, DPA + region chosen) | Model choice is reversible; no vendor lock in the domain |
| Retrieval | `pgvector` cosine search + prompt version + output filter | Auditable provenance (`retrieved_chunk_ids`) |
| Gate | Evaluation harness before production; kill switch | "Real AI or no AI" (ADR-12) |
| Failure | Fallback to search results or handoff to the brief | The site never breaks because a provider is down |

### 3.5 Infrastructure and operations

| Layer | Choice |
|---|---|
| Hosting A (recommended) | Vercel (app + worker) + Neon/Supabase (Postgres) + Upstash (Redis) + R2/S3 |
| Hosting B | One VPS: Caddy (TLS) + app + worker + Postgres + Redis + MinIO via Docker Compose |
| Observability | OpenTelemetry traces + Sentry + `pino` structured logs + request IDs |
| CI/CD | GitHub Actions: typecheck → lint → unit → integration (Testcontainers Postgres) → Playwright → axe → migration lint (`pglast`) → deploy |
| Secrets | Environment/KMS; never in the repo; rotation documented |
| IaC | Terraform (or provider CLI) for the managed option; Compose committed for the VPS option |

---

## 4. Proposed repository layout

One repo, one language, clear seams:

```
rexyl/
  apps/
    web/                 Next.js app (public + wizard + /desk)
    worker/              outbox dispatcher, email, SLA timers, retention
  packages/
    domain/              state machine, rules, permissions (pure, no I/O)
    db/                  Drizzle schema + query helpers (wraps db/migrations)
    contracts/           Zod schemas + OpenAPI-generated types
    ui/                  design tokens + shared components
  db/
    migrations/          forward-only SQL (source of truth)
    tests/               smoke + constraint tests
  spec/                  OpenAPI + domain reference contracts
  docs/                  this package
```

The dependency rule: `domain` imports nothing; `apps/*` and `packages/db` depend inward. A module that
breaks the rule fails CI.

---

## 5. Engineering practices (non-negotiable)

These are the "current best approaches" that actually matter for a business system — not framework
fashion.

1. **Contract-first API.** OpenAPI is committed and linted; clients are generated; breaking changes are
   versioned. The frontend never reaches into server internals.
2. **Schema-first data.** Every invariant that can live in PostgreSQL does (checks, FKs, unique indexes,
   triggers). Application validation is the second line, never the only line.
3. **Migrations are forward-only and reviewed.** Expand → migrate → contract. Never edit an applied
   migration. CI parses every migration and applies it to a scratch database.
4. **Outbox for every external effect.** Email, storage, scan and any future sync happen in a worker, in
   the same transaction as the state change. No network call inside a DB transaction.
5. **Idempotency and optimistic concurrency.** `Idempotency-Key` on writes; `If-Match`/version on the
   brief. A double-submit or a retry cannot duplicate records.
6. **Least privilege, server-side authorization.** Roles in the DB, permission checks on every endpoint,
   the UI hides but does not enforce.
7. **Observability by default.** Every request carries a trace and request id; the audit log is
   append-only; alerts on SLA breach, outbox `DEAD`, and error-rate spikes.
8. **Testing pyramid with real infrastructure.** Vitest for domain rules, Testcontainers for Postgres
   integration (constraints and triggers included), Playwright for buyer and desk journeys, axe for
   accessibility, `pglast` for migration syntax.
9. **Accessibility and performance budgets in CI.** WCAG 2.2 AA, LCP/CLS/INP budgets, Lighthouse ≥ 90.
10. **Security baseline: OWASP ASVS L2.** MFA for staff, CSP/HSTS, secure cookies, rate limiting,
    Turnstile on submit, dependency and secret scanning, SAST.
11. **Feature flags for scope.** `assistant_enabled`, `crm_enabled`, `attachments_enabled` — ship dark,
    enable deliberately.
12. **Boring dependencies.** Add a library only for a problem we cannot solve in a screen of code;
    prefer the platform (Postgres, Node core) over a new service.

---

## 6. What we deliberately did not choose

| Rejected | Why not (for this system) |
|---|---|
| **Microservices** | One team, one database, 200 briefs/month. Adds latency, deployments and failure modes for zero benefit. Modular monolith preserves the option to split later. |
| **NoSQL / document store** | The domain is relational: accounts, contacts, briefs, events, consent. JSONB covers the flexible payload without giving up joins and constraints. |
| **GraphQL** | One consumer type, a small surface, and a need for caching and simple authz. REST + OpenAPI is less machinery for the same result. |
| **A heavy UI kit / admin framework** | Fights the design system and accessibility; adds bundle weight and an upgrade treadmill. Tailwind + Radix primitives keep control. |
| **A third-party CRM in the MVP** | BRD-excluded; duplicate records and sync drift. The in-house module reuses the brief (ADR-14). |
| **A hosted CMS at launch** | Content is small and approval-gated. Typed content files + CI checks are simpler; revisit if editors need self-service. |
| **Fine-tuning an LLM on company data** | Expensive, unverifiable, and the BRD requires *approved information*. Retrieval over approved sources is auditable and cheap to update (ADR-11). |

---

## 7. Why TypeScript, and not Rust / .NET / FastAPI (today)

The system is **I/O-bound CRUD + workflow + reporting**, not compute-bound. Desk targets are p95 < 250 ms
at ~100k briefs — a workload any of the four clears with headroom. The deciding factors are therefore
team velocity, type safety, ecosystem fit and total cost of ownership.

| Criterion | TypeScript | .NET | FastAPI | Rust |
|---|---|---|---|---|
| Fit for CRM/workflow/CRUD | Strong | Strongest | Strong | Weak |
| Velocity for a small team | **Strongest** | Moderate | Strong | Weak |
| AI/RAG ecosystem | Good | Good | **Strongest** | Weak |
| Shared types with the Next.js frontend | **Native** | Via OpenAPI codegen | Via OpenAPI codegen | Via OpenAPI codegen |
| Ops simplicity (one deployable) | **Best** | Extra service | Extra service | Extra service |
| Hiring pool (BD market) | Good | Good | Good | Thin |
| Performance headroom | Ample | Ample | Ample | Overkill |

**Verdict:** TypeScript gives the smallest correct system with the fewest moving parts, and the OpenAPI
boundary means we are not trapped. The others are not "worse languages"; they are worse *fits for this
constraint set today*.

---

## 8. Extension seams (how this stays future-proof)

We do not build these now. We build the **interface**, document the **trigger**, and keep the cost of
adoption low. This is the difference between "future-proof" and "speculative".

| Seam | Interface today | Activate when | What changes | What does **not** change |
|---|---|---|---|---|
| **AI service** | `AssistantProvider` port in the assistant module | Need self-hosted embeddings/rerankers, custom models, or residency rules forbid an API provider | A FastAPI (or similar) service is called behind the port | Schema, contracts, frontend, worker |
| **Enterprise backend** | OpenAPI 3.1 `/api/v1` | C#-strong team, enterprise integration (ERP/EDI), acquisition, or heavy back-office processing | ASP.NET Core replaces the route handlers behind the same contract | Frontend, database, docs, tests |
| **Hot path** | Module boundary + measured budgets | A specific endpoint's p99 exceeds budget, profiling shows CPU-bound work, and caching/indexing cannot fix it | A small Rust service for that endpoint only | Everything else; the monolith stays |

Activation is an **ADR**, not an impulse. Each seam has a measurable trigger, so the decision is made on
evidence rather than preference.

**Why not start polyglot?** Because a second runtime doubles deploys, auth/session sharing, validation
and on-call surface — for a team that does not yet have the traffic or the headcount to justify it. Every
polyglot system we admire was simplified into one after it hurt; we start where they ended up.

---

## 9. Alternatives considered (decision record detail)

- **Rust (Axum/Actix + SQLx):** superb correctness and performance, but compile-time iteration, a thin
  hiring pool, and a thinner AI ecosystem. It solves a throughput problem this system does not have.
  Reserved for a measured hot path (§8).
- **.NET (ASP.NET Core + EF Core):** the strongest long-term CRM/back-office platform of the three —
  excellent domain modelling, auth, tooling and LTS support. Rejected *today* because it adds a second
  language and a second deploy, and duplicates the Zod contracts already written. It is the designated
  enterprise seam.
- **FastAPI + SQLAlchemy:** the best AI/RAG ecosystem and a pleasant API layer. Rejected as the *core*
  because it duplicates the validation/contracts and splits the stack, with no advantage for the 90% of
  the system that is business CRUD. It is the designated AI-service seam.
- **PHP/Laravel, Rails, Django:** all credible for a CRM; none beats TypeScript's shared-type advantage
  with the chosen frontend, and each would split the stack.

The stack is intentionally **boring**: it is easy to hire for, easy to hand over, and every component has
a managed option.

---

## 10. Cost and operations sanity check (MVP scale)

- One app + one worker on Vercel or a single small VPS.
- Managed Postgres at a small tier (Neon/Supabase) with PITR; Redis at a small tier; R2/S3 for files.
- Email and error tracking at entry tiers.
- Expected order of magnitude: **low hundreds of USD/month or less** at launch volumes, dominated by
  managed Postgres and any LLM usage. Nothing here requires a platform team.
- Vertical scaling is the first lever; the schema and outbox are already built to add a worker or a read
  replica before anything else.

---

## 11. Version and upgrade policy

1. **Runtimes: LTS only** (Node LTS, PostgreSQL major with a supported lifecycle).
2. **Pin majors**, commit the lockfile, automate minor/patch updates (Renovate/Dependabot).
3. **Security patches:** critical within 48 hours, high within 7 days; never wait for the quarterly window.
4. **Major upgrades:** one per quarter, behind a branch, with the full CI suite and a staging deploy.
5. **No major framework jump mid-phase.** Upgrade between phases, never during a launch freeze.
6. **Remove before adding.** A dependency that is unused for a release is deleted.

---

## 12. Security baseline (summary)

OWASP ASVS L2 · MFA for all staff · RBAC enforced server-side · least-privilege DB roles · parameterised
queries only · CSP/HSTS/secure cookies · rate limits and Turnstile on public submit · signed, expiring
draft tokens · virus scan before any download · secrets in a managed store · dependency/secret/SAST
scanning in CI · append-only audit log · documented retention and erasure (doc 11 §13).

---

## 13. ADR cross-reference

| ADR | Decision |
|---|---|
| ADR-01 | Modular monolith + outbox worker |
| ADR-04 | PostgreSQL + JSONB payload + immutable versions |
| ADR-11 | Approved knowledge + pgvector retrieval |
| ADR-12 | Real-AI-or-no-AI launch gate |
| ADR-14 | In-house CRM on the existing schema |
| ADR-15 | Derived commercial pipeline |
| ADR-16 | Soft delete, explicit merge, no cascade |
| **ADR-17** | **TypeScript-first stack with explicit Rust/.NET/Python seams (this document)** |

---

## 14. What "done" looks like for this decision

- [ ] ADR-17 accepted by MD + NineCube.
- [ ] `docs/04` §9 points here; no contradictory stack list remains.
- [ ] Repo scaffold matches §4; import-boundary lint is on.
- [ ] CI runs typecheck, unit, Testcontainers integration, Playwright, axe, `pglast`.
- [ ] Hosting option (A or B) chosen and recorded with data region.
- [ ] Upgrade policy and on-call owner named.
