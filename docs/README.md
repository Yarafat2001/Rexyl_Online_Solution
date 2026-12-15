# Rexyl Sourcing Desk — System Design Package

**Status:** Design baseline (v1.3 — stack locked, CRM and physical schema added)
**Owner:** Rexyl Textile Limited
**Scope:** Public website + buyer intake (sourcing brief) + grounded assistant + internal CRM/coordination desk
**Sources reviewed:** `Rexyl Textile Limited — Website Prototype (5) (1).html`; `BUSINESS REQUIREMENTS DOCUMENT_REXYL.docx` (v1.0 MVP Baseline, 13 Dec 2026)

---

## 1. What this package is

The prototype answers the question *"what could the website look like?"*
The BRD answers *"what is commercially in scope?"*
This package answers the questions both leave open:

1. What is the system actually **for**?
2. What **conversation standard** does a buyer get when they contact Rexyl?
3. Where does the **AI assistant** (BRD Must-Have) fit without becoming the front door?
4. What happens **after** the form is submitted?
5. What is the **backend**, data model and API contract?
6. How do we build it **in order** without rework?

It replaces "AI chat as the front door" with a **communication-first intake system** in which the
visitor is taught the professional process first, then guided into a structured, persisted, versioned
sourcing brief. The BRD's AI assistant is retained as a **grounded, scoped support utility** — never
the primary call to action, never a source of commercial promises.

> **Why the BRD changed the plan:** BRD FR-05 makes the AI Assistant a Must-Have. Removing AI entirely
> would breach scope. The correct resolution is to keep it, but demote it from the homepage front door
> and replace the prototype's scripted bot with a real, knowledge-grounded assistant. See
> `09-brd-alignment-and-traceability.md` §4.

---

## 2. The one-sentence system definition

> **Rexyl Sourcing Desk** is a communication-first buyer intake and sourcing coordination system that converts an international buyer's first message into a structured, versioned sourcing brief, and carries it through a defined six-stage process with named ownership, response-time commitments and a full audit trail.

It is **not** an AI-first website. The AI assistant is a grounded support utility with a defined scope,
citations, refusal rules and a handoff to the brief (see `04-system-architecture.md` §8).

Nor is it a brochure plus a spreadsheet. The admin desk carries an **embedded CRM** — accounts, people,
activities, tasks and a derived pipeline — so a brief is worked, measured and closed inside one system
rather than copied into another tool (see `10-crm-and-admin-desk.md`).

---

## 3. Document map

| # | Document | Answers |
|---|----------|---------|
| 01 | `01-system-introduction.md` | What the system is, who it serves, what it refuses to do, and the real introduction copy |
| 02 | `02-brd-audit.md` | The 12 core design problems in the prototype, with evidence and decisions |
| 03 | `03-communication-standard.md` | The six-stage buyer communication standard, SLAs, templates, escalation |
| 04 | `04-system-architecture.md` | Context, containers, components, state machine, AI policy, NFRs, security, deployment |
| 05 | `05-backend-data-and-api.md` | Domain model, tables, API surface, idempotency, workers, admin workflow |
| 06 | `06-homepage-and-intake-spec.md` | New homepage order, final copy, brief wizard fields, states, a11y, analytics |
| 07 | `07-prompt-library.md` | The 10-step prompt library rewritten and expanded to 17 gated prompts (P0–P14 plus P8B CRM and P9A grounded assistant) |
| 08 | `08-roadmap-and-decisions.md` | Phased delivery, ADRs, open business questions, launch checklist |
| 09 | `09-brd-alignment-and-traceability.md` | BRD interpretation, conflicts, AI decision, gap register, change requests, FR traceability, UAT |
| 10 | `10-crm-and-admin-desk.md` | CRM object model, pipeline, desk IA, workflows, permissions, reporting, CRM UAT |
| 11 | `11-database-schema-and-erd.md` | Conventions, ER diagrams, relationship contract, table dictionary, retention, migrations |
| 12 | `12-technology-stack.md` | Locked stack (ADR-17), frontend/backend/data/AI choices, seams, practices, upgrade policy |
| — | `../db/` | Runnable PostgreSQL migrations + schema smoke test |
| — | `../spec/` | Zod/TS contracts, state machine, OpenAPI for buyer, assistant and CRM surfaces |
| — | `../README.md` | Implementation runbook: local demo, PostgreSQL, worker, tests, deployment |
| — | `../src/`, `../worker/` | The running application and outbox worker |

---

## 4. The seven decisions that drive everything

| # | Decision | Consequence |
|---|----------|-------------|
| D1 | **Communication before recommendation.** The homepage teaches the process before it sells categories. | New "Communication Standard" section is the first content block after the hero. |
| D2 | **One intake, one record.** Assistant handoff, category cards, material links and the form all feed the same versioned brief — never parallel paths. | Brief state machine + `brief_versions` table. |
| D3 | **No promise without a person.** The site and assistant never quote price, MOQ, lead time, capacity or certification. | Server-side refusal rules + output filters + review stage before any external reply. |
| D4 | **Success means persisted.** No success screen unless the server returned 2xx and the record exists. | Real API, idempotency keys, acknowledgment email with reference ID. |
| D5 | **AI is a scoped assistant, not the front door.** BRD FR-05 is retained: approved-knowledge answers, citations, refusals, fallback, handoff. | One assistant section after the standard/finder; no floating chat; RAG + evaluation. |
| D6 | **The CRM is a module on the brief, not a second system.** Accounts, contacts, activities, tasks and the pipeline live in the same database; the pipeline is derived from the brief state machine. | One schema, one owner, no sync drift; `commercial_stage` is trigger-derived, never hand-edited. |
| D7 | **One typed stack with explicit seams.** TypeScript end-to-end (Next.js + worker), PostgreSQL as the only stateful core, AI behind a provider port; Rust/.NET/FastAPI are documented extensions, not day-one complexity. | One deployable, shared types, no contract drift; a future Python AI service, .NET enterprise backend or Rust hot path can be adopted behind an interface (ADR-17). |

> **Scope note:** the BRD excludes a third-party CRM in the MVP. D6 adds an **in-house** CRM module to
> the admin desk (CR-09, Phase 3B, behind `crm_enabled`). It does not add a vendor, a second database or
> a second state machine, and it does not change the buyer-facing MVP.

> **Stack note:** the locked stack and its rationale live in `12-technology-stack.md`. The short version:
> Next.js 16 + React 19 + TypeScript, Node 24 LTS worker, PostgreSQL 17+ with `pgvector`, Drizzle + the
> committed SQL migrations, Redis, R2/S3, Resend/SES, Sentry/OpenTelemetry.

---

## 5. Vocabulary (use these words consistently)

| Term | Meaning |
|------|---------|
| **Brief** | The structured record of a buyer requirement. Versioned, owned, auditable. |
| **Stage** | One of six process states from Introduce to Follow-through. |
| **SLA** | The promised response time for a stage, measured in Dhaka business hours. |
| **Owner** | The single Rexyl staff member accountable for a brief. |
| **Qualification** | Rexyl's written decision: proceed, needs information, or decline. |
| **Communication Standard** | The published contract describing what the buyer provides, what Rexyl returns, and when. |
| **Account** | The buyer organisation (`companies`). One account has many people and many briefs. |
| **Commercial stage** | The pipeline projection of the operational brief stage. Derived, never edited. |
| **Activity / Task** | What happened (call, email, note) versus what must happen (due date, assignee). |

---

## 6. How to use this package

- **Business / MD:** read 01, 03, 08 (open questions first), 10 §0–3.
- **Design / content:** read 01, 02, 03, 06.
- **Engineering:** read 12 (stack), 03, 04, 05, 10, 11, then `db/` and `spec/`; 07 for build order.
- **Data / DBA:** read 11 and `db/README.md`; run `db/tests/smoke.sql`.
- **Everyone:** the non-negotiables in §4 are not optional; they are the product.
