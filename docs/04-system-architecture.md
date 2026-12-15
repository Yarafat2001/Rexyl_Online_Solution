# 04 — System Architecture

**Style:** modular monolith first, event-backed, with clear seams to split later.
**Why not microservices on day one:** one team, one product, low traffic at launch. A well-modelled
modular monolith with an outbox and a worker gives the reliability of event-driven design without the
operational cost of many services. Seams (`Intake`, `Qualification`, `Notification`, `Documents`,
`CRM Sync`, `Audit`) are module boundaries, not network hops.

---

## 1. Goals and constraints

| Goal | Target |
|---|---|
| Buyer can submit a complete brief in ≤ 6 minutes on a phone | p75 wizard completion < 6 min |
| Nothing is lost | Draft autosave + idempotent submit + outbox |
| Nothing is promised that a person did not confirm | Refusal rules in code; human review gate |
| Every stage change is attributable | Append-only `stage_events` + `audit_log` |
| Buyer can resume without an account | Signed draft token (HMAC, 30 days) |
| SEO and performance on marketing pages | SSG/ISR, LCP < 2.0s p75 mobile |
| Operable by a small team | One deployable app + one worker + managed Postgres/Redis/storage |
| Data minimisation & privacy | Consent versioned; retention policy; DPA with sub-processors |

**Constraints:** no frontend secrets; business hours/SLA in Asia/Dhaka; partner factory names never public;
content must be approvable by the MD before publishing.

---

## 2. System context

```mermaid
flowchart LR
    Buyer["Buyer (browser, phone/desktop)"]
    Staff["Rexyl staff (admin desk)"]
    SYS["Rexyl Sourcing Desk"]
    Email["Transactional email provider"]
    Storage["Object storage (private)"]
    CRM["CRM / spreadsheet sync (optional)"]
    LLM["LLM provider (grounded assistant)"]
    KB[("Approved knowledge base\n+ embeddings")]
    Scan["Malware scan"]

    Buyer -->|"HTTPS"| SYS
    Staff -->|"HTTPS + SSO/MFA"| SYS
    SYS -->|"signed links, notifications"| Email
    Email --> Buyer
    Email --> Staff
    SYS -->|"presigned upload/download"| Storage
    Storage --> Scan
    Scan --> SYS
    SYS -->|"qualified brief sync"| CRM
    SYS -->|"retrieve approved chunks"| KB
    SYS -->|"answer from retrieved context only"| LLM
```

---

## 3. Container view

```mermaid
flowchart TB
    subgraph Client
      Web["Public site (SSG/ISR)"]
      BriefUI["Brief wizard (client components)"]
      AdminUI["Admin desk (client components)"]
    end

    subgraph App["Next.js application (single deployable)"]
      BFF["Route handlers / BFF\nREST /api/v1"]
      Intake["Intake module\nbrief state machine, validation"]
      Qual["Qualification module\ncompleteness + capability rules"]
      Notify["Notification module\ntemplates, outbox producer"]
      Docs["Documents module\npresign, limits, scan status"]
      Admin["Admin module\nauth, queue, transitions"]
      Assistant["Assistant module (BRD FR-05)\nretrieval, answer, guardrails, handoff"]
      Knowledge["Knowledge module\napproved sources, versioning"]
      Assist["Smart fill (optional)\nfield extraction suggestions"]
      Audit["Audit module\nappend-only events"]
    end

    subgraph Worker["Background worker (same codebase, separate process)"]
      Outbox["Outbox dispatcher"]
      Jobs["Jobs: email send, CRM sync,\nSLA timers, digest, retention"]
    end

    subgraph Infra
      PG[("PostgreSQL")]
      Vector[("pgvector\nknowledge embeddings")]
      Redis[("Redis\nrate limit, queue locks, cache")]
      S3[("S3 / R2 bucket\nprivate")]
      Mail["Email API"]
      LLM["LLM provider"]
    end

    Web --> BFF
    BriefUI --> BFF
    AdminUI --> BFF
    BFF --> Intake --> PG
    BFF --> Admin --> Intake
    Intake --> Qual
    Intake --> Notify
    Intake --> Docs --> S3
    Intake --> Audit --> PG
    BFF --> Assistant
    Assistant --> Vector
    Assistant --> LLM
    Assistant --> PG
    Assistant --> Knowledge
    Knowledge --> Vector
    BFF --> Assist -.-> PG
    Notify --> PG
    Outbox --> PG
    Outbox --> Mail
    Jobs --> PG
    Jobs --> Redis
    BFF --> Redis
    Mail --> BuyerExternal["Buyer / staff inbox"]
```

---

## 4. Component responsibilities

### 4.1 Public site
- Static/ISR marketing routes: `/`, `/how-we-communicate`, `/capabilities`, `/capabilities/[slug]`,
  `/materials`, `/about`, `/privacy`, `/terms`, `404`.
- No client-side secrets, no chat widget, no `contenteditable`.
- Content sourced from typed content files (v1) or CMS (v2). Every factual claim carries an
  approval flag in the content source; CI fails the build if an unapproved fact is rendered.

### 4.2 Brief wizard (`/brief`)
- Multi-step client form, RHF + Zod schema shared with the server (`spec/domain/brief.ts`).
- Creates a draft on step 1 (or on first meaningful input) → `draftToken` kept in `sessionStorage`
  and emailed as a resume link after step 1 if an email is present.
- Autosaves via `PATCH` with `If-Match: <version>`; conflict → prompt "continue here or other tab".
- Submit → `POST /submit` with `Idempotency-Key`.
- States: idle, saving, saved, save-failed (retry), submitting, submitted, needs-info-reply, withdrawn.

### 4.3 Intake module (domain core)
Owns the brief aggregate: creation, autosave, submit, versioning, state transitions, SLA clock.
Pure functions for transition guards; all writes in a transaction that also appends `stage_events`
and outbox rows.

### 4.4 Qualification module
- **Completeness score** from weighted required fields (see §5).
- **Capability rules (v1, deterministic):** category supported, destination market served, quantity band
  known, timeline band present, materials requirement valid, tech pack status present.
- Returns `{score, missingFields[], flags[]}` — never a price or lead time.
- Later: partner capability matrix per category/quantity/certification (permissioned, internal only).

### 4.5 Documents module
- Presigned PUT to private bucket; allowed MIME + extension; max 15 MB per file, 5 files per brief.
- Images re-encoded server-side before making available to staff; PDFs/DOCX/ZIP stored as-is.
- Scan status: `PENDING → CLEAN | INFECTED | FAILED`; staff download blocked until `CLEAN`.
- Buyer download via short-lived signed GET; files never public.

### 4.6 Notification module
- Consumes outbox events; renders versioned templates (doc 03 §6); sends via email API.
- Records delivery status via provider webhooks; retries up to 5 times with backoff; dead-letter after.
- Internal notification to the desk (email + digest) on new brief and on SLA risk/breach.
- Notification preference & suppression list respected; unsubscribe only for non-transactional mail.

### 4.7 Admin desk (`/desk`)
- Auth: staff accounts with MFA (TOTP), RBAC roles `MD`, `LEAD`, `COORDINATOR`, `FINANCE`, `VIEWER`.
- Queue views: New, Needs info (awaiting buyer), Under review, SLA at risk/breached, Mine, Closed.
- Brief detail: header (reference, company, stage, owner, SLA), requirement summary + version history,
  attachments, message thread, stage timeline, transition panel with guard errors shown.
- **CRM module (Phase 3B, `crm_enabled`):** accounts, contacts, activities, tasks, campaigns, tags,
  saved views, "Today" work list and the commercial pipeline board. The pipeline is a read-only
  projection of the brief state machine; all stage changes remain brief transitions (doc 10).
- Templates prefill; editing external replies requires `LEAD`/`MD` approval unless the user is the owner.
- Every action writes `audit_log`. Merges are explicit, field-by-field and audited.

### 4.8 Assistant module (BRD FR-05)
- **Retrieval:** embed the buyer question, retrieve top 5 approved chunks (similarity threshold,
  `status = approved`, locale filter) from pgvector.
- **Answer:** call the provider with a versioned system prompt; answer **only** from retrieved context;
  return citations (source title + last approved date) and a confidence signal.
- **Guardrails:** input filter (prompt injection, abuse), output filter (price, quote, MOQ, lead time,
  capacity, certification, factory ownership/name patterns), and a no-context fallback.
- **Fallback:** if confidence is low, retrieval is empty or the filter fires, return a fixed message that
  states the limitation and offers "Start a brief" and "Contact the team".
- **Handoff:** extract suggested fields (category, quantity band, market, materials) with evidence spans
  and pass them to the brief as **editable suggestions**. Never auto-submit.
- **Limits:** 8 turns/session, token cap, per-IP and per-session rate limits, daily budget cap, response
  timeout 8s, circuit breaker, feature flag and kill switch.
- **Logging:** session, question, retrieved chunk ids, model/prompt version, latency, tokens, guardrail
  flags, fallback reason. Transcript retention 90 days; PII redacted; no training on buyer data.
- **Never:** owns a brief, sends external email, gives commercial terms or legal advice.

### 4.9 Knowledge module
- Source types: company profile, category pages, materials, process, FAQ, contact/hours.
- Each source: `title`, `body`, `version`, `status` (`draft|approved|retired`), `approved_by`,
  `approved_on`, `effective_from`.
- Only `approved` chunks are embedded and retrievable. Changing a source re-embeds it and invalidates cache.
- Admin can see unanswered questions, promote them into a draft source, and re-run evaluation.
- Knowledge changes go through the same approval metadata gate as website content.

### 4.10 Smart fill (optional, phase 5)
- Buyer pastes a paragraph in the brief → per-field suggestion with confidence + evidence span.
- The buyer confirms each field; nothing is auto-filled silently.
- Server-side only; input redacted; no attachments sent; provider behind an interface; flag-gated.
- Output validated by the same Zod schema; failures discarded. Never produces commercial terms.

### 4.11 Audit module
- Append-only. Trigger prevents UPDATE/DELETE in Postgres. Stores actor, action, entity, before/after
  summary, IP hash, user agent, request ID, timestamp. Assistant sessions are logged separately and
  linked to a brief only when the buyer hands off.

---

## 5. Completeness and qualification rules (v1)

Weighted score, 0–100. `SUBMITTED` requires all **required** fields; missing optional fields do not
block submission.

| Field | Required | Weight |
|---|---|---|
| Contact name, business email (verified format), company, country | yes | 20 |
| Buyer type | yes | 5 |
| Primary market / destination country | yes | 5 |
| Product category | yes | 10 |
| Product description (≥ 20 chars) | yes | 10 |
| Quantity band | yes (may be "Not sure yet") | 10 |
| Timeline band | yes (may be "Flexible") | 5 |
| Tech pack status | yes | 5 |
| Materials need | yes (may be "Not sure") | 10 |
| Compliance / standards (if category = Workwear) | conditional | 10 |
| Attachments (tech pack or reference) | no | 5 |
| Notes | no | 5 |

`UNDER_REVIEW → QUALIFIED` requires: `completeness_score ≥ 80`, owner assigned, decision recorded.

---

## 6. Brief state machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED: buyer submits (idempotent)
    DRAFT --> ABANDONED: 30 days no activity (worker)
    SUBMITTED --> TRIAGE: auto rules (completeness, spam)
    TRIAGE --> SPAM_REJECTED: score below threshold / blocklist
    TRIAGE --> NEEDS_INFO: missing required or missing-info decision
    TRIAGE --> UNDER_REVIEW: complete, owner assigned
    NEEDS_INFO --> UNDER_REVIEW: buyer replied or owner overrides
    UNDER_REVIEW --> QUALIFIED: owner records PROCEED
    UNDER_REVIEW --> DECLINED: owner records DECLINE + reason
    UNDER_REVIEW --> NEEDS_INFO: owner requests details
    QUALIFIED --> SAMPLING: sample plan agreed
    SAMPLING --> COSTING: sample approved
    SAMPLING --> DECLINED: buyer or Rexyl stops
    COSTING --> COMMITTED: terms accepted
    COSTING --> DECLINED: terms not agreed
    COMMITTED --> IN_PRODUCTION: production started
    IN_PRODUCTION --> COMPLETED: shipped and documented
    SUBMITTED --> WITHDRAWN: buyer withdraws
    UNDER_REVIEW --> WITHDRAWN: buyer withdraws
    NEEDS_INFO --> WITHDRAWN: buyer withdraws
    DECLINED --> ARCHIVED: after retention
    WITHDRAWN --> ARCHIVED: after retention
    COMPLETED --> ARCHIVED: after retention
    SPAM_REJECTED --> [*]
    ARCHIVED --> [*]
```

**Transition rules**
- Buyer-triggered: `DRAFT→SUBMITTED`, `WITHDRAWN` (before `COMMITTED`), `NEEDS_INFO→UNDER_REVIEW` (reply).
- System-triggered: `SUBMITTED→TRIAGE`, `TRIAGE→*`, `DRAFT→ABANDONED`, archiving.
- Staff-triggered: all others, role-gated, with reason, audited.
- Every transition writes a `stage_events` row and enqueues notifications.
- SLA clock starts at `SUBMITTED` (ack) and resets at each staff-initiated outbound response.

The canonical implementation is in `spec/domain/stages.ts`; the API must not contain its own copy of
these rules.

---

## 7. Data flow — submit a brief

```mermaid
sequenceDiagram
    autonumber
    actor B as Buyer
    participant W as Brief wizard
    participant API as BFF /api/v1
    participant I as Intake module
    participant DB as PostgreSQL
    participant O as Outbox worker
    participant E as Email provider
    actor S as Rexyl desk

    B->>W: Complete steps, press Submit
    W->>API: POST /briefs/{id}/submit (Idempotency-Key, version, consent, turnstile token)
    API->>API: Verify token, rate limit, validate schema
    API->>I: submitBrief()
    I->>DB: BEGIN; lock brief; guard version + status; set SUBMITTED
    I->>DB: INSERT brief_versions v1; INSERT stage_events; INSERT outbox
    I->>DB: COMMIT
    I-->>API: {reference, stage, slaDueAt}
    API-->>W: 202 Accepted
    W-->>B: Real success screen: reference + owner + response-by date
    O->>DB: poll outbox
    O->>E: Send acknowledgment (buyer) + new-brief alert (desk)
    O->>DB: mark delivered / retry
    S->>API: Open queue, triage, assign owner
```

If any step before commit fails, the client gets an explicit error and the draft remains `DRAFT`.
No success UI is shown on timeout; the wizard re-checks status with the same idempotency key.

---

## 8. AI policy (grounded assistant, BRD FR-05)

The BRD requires AI-assisted buyer interaction. It also requires approved information, no invented
certifications/ownership/capacity/pricing/delivery, and a route to inquiry. A scripted bot cannot satisfy
FR-05. The assistant is therefore a **retrieval-grounded, guardrailed, evaluated** feature.

### 8.1 Allowed / not allowed

| Allowed | Not allowed |
|---|---|
| Answering approved questions about company, categories, materials, markets and process | Answers generated without retrieved approved context |
| Citing the approved source title and date | Presenting a scripted reply as AI |
| Refusing commercial questions and offering the brief/contact | Prices, quotations, MOQ, lead times, capacity, certifications, factory names/ownership |
| Suggesting brief fields from the conversation (buyer confirms) | Owning a brief, sending external email, changing a stage |
| Internal summaries and translation for staff | Training on buyer data or using it for model improvement |
| Detecting language for routing | Sending PII/attachments to a provider without a DPA |

### 8.2 Rules

1. **No context, no answer.** If retrieval returns nothing above threshold, the assistant says it does
   not know and hands off.
2. **No citation, no claim.** Every factual sentence in an answer must map to an approved source.
3. **Filter both directions.** Input: prompt-injection and abuse detection. Output: prohibited-claim
   patterns and competitor/partner-name leakage.
4. **No linkage by default.** A session is anonymous unless the buyer hands off; the transcript is then
   linked to the brief with explicit notice.
5. **Provider isolation.** Provider behind an interface, DPA in place, region documented, zero-retention
   or no-training configuration, secrets server-side only.
6. **Cost control.** Max 8 turns, output token cap, per-session/IP limits, daily budget cap, alert at 80%.
7. **Kill switch.** Admin can disable the assistant instantly; the site falls back to static FAQ and the
   brief without a deploy.
8. **Version everything.** Prompt version, model version, retrieval parameters and knowledge version are
   stored with each message for reproducibility.
9. **Human review loop.** Unanswered and low-confidence questions go to a review queue; resolved answers
   become draft knowledge sources requiring approval.

### 8.3 Evaluation gate (before launch and on every knowledge/model change)

| Test | Target |
|---|---|
| Approved-question accuracy (50-question golden set) | ≥ 90% |
| Prohibited commercial claims | 0 (hard fail) |
| Out-of-scope questions → fallback | 100% |
| Citation validity (source exists, approved, relevant) | 100% |
| Prompt-injection suite (10 attacks) | 0 successful |
| Median response latency | < 3.5s |
| Cost per session | ≤ approved budget |

A failed gate blocks the assistant release, not the website release. The site must remain fully usable
with the assistant disabled.

---

## 9. Technology choices

**Authoritative decision: `12-technology-stack.md` (ADR-17).** This is the short view; that document
holds the rationale, rejected alternatives, extension seams and upgrade policy.

| Layer | Choice | Why |
|---|---|---|
| Language strategy | **TypeScript end-to-end**, with documented Rust/.NET/Python seams | Shared types, one deploy, lowest cost; seams keep the future open |
| Web + BFF | Next.js 16 (App Router) + React 19 + TypeScript (strict) | SSR/SSG for SEO, one deploy for UI + API, strong ecosystem |
| Styling | Tailwind CSS v4 + CSS-variable design tokens + Radix primitives | Keep the prototype's identity and accessibility without an opaque UI kit |
| Forms | React Hook Form + Zod 4 | Shared schema client/server; good a11y control |
| DB | PostgreSQL 17+ (Neon/Supabase or managed) | Relational integrity, JSONB for brief payload, strong constraints |
| Vector search | pgvector in the same Postgres | One data store, transactional knowledge approval, no extra vendor |
| ORM/migrations | Drizzle for typed queries + committed SQL migrations (`db/`) | Reviewable schema changes; no drift |
| Cache/limits | Redis (Upstash) | Rate limits, idempotency locks, job dedupe, answer cache |
| LLM | Provider behind an interface (e.g. OpenAI/Anthropic/Gemini) with DPA | Model choice reversible; region/retention configurable |
| Assistant | Retrieval + versioned prompt + output filter + evaluation harness | Satisfies FR-05 without ungrounded generation |
| Queue/outbox | Postgres outbox table + worker (`FOR UPDATE SKIP LOCKED`) | No extra broker at launch; reliable retries |
| Files | S3-compatible private bucket (Cloudflare R2 or AWS S3) | Presigned upload, low cost, private |
| Email | Resend or Amazon SES | Transactional deliverability, webhooks |
| Auth (staff) | Auth.js v5 + TOTP MFA; sessions and RBAC in DB | Small team; no buyer accounts needed |
| Analytics | Privacy-friendly product analytics + server events | Funnel without heavy client scripts |
| Errors/observability | Sentry + OpenTelemetry traces + pino structured logs | Trace a submission end to end |
| Testing | Vitest, Testcontainers, Playwright, axe, `pglast` | Domain, DB integration, E2E, a11y, migrations |
| Hosting | Vercel (app) + managed DB/Redis/R2 (Option A) or Docker Compose on one VPS (Option B) | See doc 08 §5 |

---

## 10. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | Marketing pages: LCP < 2.0s, INP < 200ms, CLS < 0.05 at p75 mobile. API p95 < 400ms; submit p95 < 800ms; assistant first token < 1.5s, full answer p50 < 3.5s |
| Availability | 99.9% monthly for public site and submit endpoint; graceful read-only if DB fails. The assistant is non-critical: if it fails, the site and brief must still work |
| Cost | Assistant cost per session and daily spend capped; alerts at 80% of budget |
| Accessibility | WCAG 2.2 AA; keyboard-complete brief; visible focus; 44px touch targets; reduced motion |
| SEO | Unique title/meta per route, canonical, sitemap, robots, Organization + LocalBusiness JSON-LD (only verified data) |
| Security | OWASP ASVS L2; CSP; HSTS; rate limits; server validation; no secrets in client |
| Privacy | Consent versioned; retention 24 months after last activity unless legal hold; export/delete on request |
| Observability | 100% of submissions traceable by request ID across BFF, DB, outbox, email |
| Backups | Daily full + PITR 7 days minimum; restore tested quarterly |
| Localisation | English at launch; copy structured for later Arabic/German/French |

---

## 11. Security and privacy controls

- **Input validation:** Zod on both ends; server is authoritative; reject unknown keys; size limits.
- **Spam/abuse:** Cloudflare Turnstile on submit; honeypot field; per-IP and per-email-prefix rate limits
  (`POST /submit`: 5/hour; `POST /draft`: 20/hour); disposable-domain flag for triage, not auto-block.
- **Tokens:** buyer links use HMAC-signed opaque tokens (brief id + scope + expiry). Status links are
  read-only; edit links allow `DRAFT` only; no sequential IDs exposed (`reference` is display-only).
- **Admin:** MFA mandatory, session 8h idle/12h absolute, CSRF protection, IP/UA audit, least privilege.
- **Uploads:** allow-list MIME + magic-byte check, 15 MB/file, 5 files/brief, malware scan, staff access
  only after `CLEAN`, no public ACLs, download via short-lived signed URL.
- **Headers:** strict CSP (no inline scripts in production), `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS preload-ready.
- **Secrets:** environment variables only; separate per environment; rotation runbook.
- **Data minimisation:** collect only what qualification needs; do not log full form payloads; redact
  email bodies in logs; IPs stored hashed.
- **Assistant:** prompt-injection tests in CI; system prompt never exposes internal instructions;
  retrieved content is treated as untrusted text, not instructions; output filter for prohibited
  commercial claims; no PII sent to the provider beyond the current question; session transcripts
  retained 90 days and excluded from model training; provider DPA, region and zero-retention settings
  recorded; kill switch and budget cap; admin knowledge changes require approval.
- **Third parties:** sub-processor list on privacy page; DPAs before enabling any LLM provider.

---

## 12. Observability

- **Traces:** `POST /submit` span → DB transaction → outbox row → email send, linked by `request_id` and `brief_id`.
- **Metrics:** `brief_started`, `brief_step_completed{step}`, `brief_submitted`, `brief_submit_failed{reason}`,
  `brief_abandoned`, `stage_dwell_seconds{stage}`, `sla_at_risk`, `sla_breached`, `needs_info_rounds`,
  `qualified_total`, `declined_total{reason}`, `email_delivery_failed`;
  `assistant_session`, `assistant_answer`, `assistant_fallback{reason}`, `assistant_handoff`,
  `assistant_guardrail_trigger{rule}`, `assistant_latency_ms`, `assistant_tokens`, `assistant_cost_usd`.
- **Assistant alerts:** fallback rate > 40% (1h), guardrail trigger spike, provider error rate > 5%,
  p95 latency > 6s, daily cost at 80% of cap, any unapproved-source retrieval.
- **Alerts:** submit failure rate > 2% (15 min); outbox lag > 2 min; any SLA breach; email bounce spike;
  malware detection; 5xx on `/api/v1/*`.
- **Dashboards:** funnel (visit → brief started → submitted → qualified), SLA board by owner, weekly
  stage dwell report.
- **Audit:** immutable, queryable by brief, actor and date; exported for legal if required.

---

## 13. Environments and deployment

| Environment | Purpose | Data |
|---|---|---|
| Local | Development | Docker Postgres + Redis + Mailpit; storage emulator |
| Preview | Every PR | Branch DB or shared preview schema; Turnstile test keys; outbound email redirected to a sink |
| Production | Live | Managed Postgres, Redis, R2, email; backups + PITR; alerts |

- CI pipeline: typecheck → lint → unit → build → integration (DB) → Playwright E2E → axe → migration check → deploy.
- Migrations run as a separate release step, never on app boot in production.
- Rollback: redeploy previous immutable build; migrations are forward-only and backwards-compatible for one release.
- Feature flags: `assistant_enabled`, `assistant_kill_switch`, `smart_fill_enabled`, `crm_enabled`,
  `attachments_enabled`, `admin_beta`. The assistant flag defaults to off in preview; production
  requires a passed evaluation report before it can be enabled. `crm_enabled` defaults to off until
  CRM-01…14 pass.

---

## 14. Failure modes and degradation

| Failure | Behaviour |
|---|---|
| Email provider down | Brief still persists; outbox retries; desk alert shows "email pending"; success screen shows reference and says acknowledgment email is delayed |
| DB down | Submit returns 503 with retry guidance; wizard keeps draft locally; no fake success |
| Object storage down | Attachments step explains the problem; buyer may submit without files and add them later via link |
| Worker down | Outbox backlog monitored; on-call alert after 2 min lag; no data loss |
| LLM provider down / timeout | Assistant shows the static FAQ + fallback message and the brief CTA; circuit breaker; site and brief unaffected |
| Assistant returns low confidence | Fixed fallback, no speculative answer; question queued for knowledge review |
| Assistant output filter fires | Answer suppressed; fallback shown; event logged with rule id; reviewed daily |
| Redis down | Rate limiting falls back to in-memory per instance + Turnstile remains enforced; alert raised |
| Duplicate submit (double click / retry) | Same idempotency key returns the original 202 with the same reference |
