# 05 — Backend, Data Model and API

This document is the implementation contract. Reference code lives in `spec/domain/` and the HTTP
surface is described in `spec/openapi.yaml`, `spec/assistant.openapi.yaml` and `spec/crm.openapi.yaml`.

> **Physical schema authority:** `docs/11-database-schema-and-erd.md` and `db/migrations/*.sql` define
> the tables, constraints, indexes and triggers. The ERD in §1 below is the **conceptual** domain model
> used in design conversations; when the two differ, the migration wins. The CRM module (CR-09) is
> specified in `docs/10` and implemented against the same schema.

---

## 1. Domain model

```mermaid
erDiagram
    COMPANIES ||--o{ CONTACTS : employs
    COMPANIES ||--o{ BRIEFS : owns
    CONTACTS ||--o{ BRIEFS : primary_contact
    BRIEFS ||--o{ BRIEF_VERSIONS : has
    BRIEFS ||--o{ ATTACHMENTS : has
    BRIEFS ||--o{ MESSAGES : has
    BRIEFS ||--o{ STAGE_EVENTS : has
    BRIEFS ||--o{ CONSENTS : has
    STAFF_USERS ||--o{ BRIEFS : owns
    STAFF_USERS ||--o{ STAGE_EVENTS : acts
    BRIEFS ||--o{ OUTBOX : emits
    KB_SOURCES ||--o{ KB_CHUNKS : has
    ASSISTANT_SESSIONS ||--o{ ASSISTANT_MESSAGES : has
    ASSISTANT_MESSAGES ||--o{ ASSISTANT_FEEDBACK : has
    ASSISTANT_SESSIONS ||--o| BRIEFS : hands_off_to

    COMPANIES {
      uuid id PK
      text name
      text country_code
      text website
      text size_band
      timestamptz created_at
    }
    CONTACTS {
      uuid id PK
      uuid company_id FK
      text full_name
      citext email
      text role_title
      timestamptz email_verified_at
      timestamptz created_at
    }
    BRIEFS {
      uuid id PK
      text reference UK
      uuid company_id FK
      uuid contact_id FK
      uuid owner_id FK
      brief_stage stage
      int completeness_score
      jsonb current_requirements
      int version
      text source
      timestamptz created_at
      timestamptz submitted_at
      timestamptz sla_due_at
      timestamptz last_activity_at
      timestamptz closed_at
      text decline_reason
    }
    BRIEF_VERSIONS {
      uuid id PK
      uuid brief_id FK
      int version
      jsonb payload
      uuid created_by
      text created_by_type
      timestamptz created_at
    }
    ATTACHMENTS {
      uuid id PK
      uuid brief_id FK
      text storage_key
      text filename
      text mime
      bigint size_bytes
      text scan_status
      timestamptz created_at
    }
    MESSAGES {
      uuid id PK
      uuid brief_id FK
      text direction
      text channel
      text author_type
      uuid author_id
      text subject
      text body
      text template_key
      text delivery_status
      timestamptz sent_at
    }
    STAGE_EVENTS {
      uuid id PK
      uuid brief_id FK
      brief_stage from_stage
      brief_stage to_stage
      text actor_type
      uuid actor_id
      text reason
      timestamptz created_at
    }
    CONSENTS {
      uuid id PK
      uuid brief_id FK
      text consent_type
      text text_version
      timestamptz granted_at
      text ip_hash
    }
    STAFF_USERS {
      uuid id PK
      citext email
      text full_name
      text role
      boolean mfa_enabled
      timestamptz last_login_at
    }
    OUTBOX {
      uuid id PK
      text event_type
      jsonb payload
      text status
      int attempts
      timestamptz run_at
      timestamptz processed_at
    }
    KB_SOURCES {
      uuid id PK
      text title
      text body
      text category
      int version
      text status
      uuid approved_by
      timestamptz approved_on
      timestamptz effective_from
    }
    KB_CHUNKS {
      uuid id PK
      uuid source_id FK
      text content
      vector embedding
      int tokens
      jsonb metadata
    }
    ASSISTANT_SESSIONS {
      uuid id PK
      text anon_id
      text locale
      text source
      uuid brief_id FK
      boolean handed_off
      timestamptz started_at
      timestamptz ended_at
    }
    ASSISTANT_MESSAGES {
      uuid id PK
      uuid session_id FK
      text role
      text content
      uuid_array retrieved_chunk_ids
      text model
      text prompt_version
      jsonb guardrail_flags
      int latency_ms
      int tokens_in
      int tokens_out
      timestamptz created_at
    }
    ASSISTANT_FEEDBACK {
      uuid id PK
      uuid message_id FK
      int rating
      text comment
      timestamptz created_at
    }
```

---

## 2. Tables and invariants

| Table | Purpose | Key invariants |
|---|---|---|
| `companies` | Buyer organisation | Unique `(lower(name), country_code)` soft-check; duplicates linked, not merged automatically |
| `contacts` | Buyer people | One record per `(company, email)`; company-less contacts unique by email. The same person may exist at two accounts — never auto-merged |
| `briefs` | Aggregate root | `reference` immutable and unique; `version` increments on every autosave/submit; stage transitions only via state machine |
| `brief_versions` | Immutable snapshots | Insert-only; `(brief_id, version)` unique; never updated or deleted |
| `attachments` | Files | `storage_key` unique; `scan_status` gates staff download; max 5 per brief, 15 MB each |
| `messages` | Correspondence | Append-only; external sends require `author_type='staff'` and a template or approved edit |
| `stage_events` | Process trail | Append-only; DB trigger blocks UPDATE/DELETE; every brief change writes one |
| `consents` | Legal basis | `(brief_id, consent_type, text_version)` unique; withdrawal recorded as a new row |
| `staff_users` | Desk users | MFA required before first login; role from a fixed enum |
| `outbox` | Reliable async | `(status, run_at)` index; retries capped; payload is a reference, not a full copy of PII |
| `kb_sources` | Approved assistant knowledge | Only `status='approved'` is embedded/retrievable; version increments on edit; approval actor + date required before it can be embedded |
| `kb_chunks` | Retrieval units + embeddings | Derived from an approved source; re-embedded on source change; retired when source retires |
| `assistant_sessions` | Anonymous chat session | 90-day retention; linked to a brief only on explicit handoff; no PII required to start |
| `assistant_messages` | Transcript + provenance | Stores retrieved chunk ids, prompt/model version, guardrail flags, tokens, latency; append-only |
| `assistant_feedback` | Buyer rating of an answer | Optional, no PII required; feeds the knowledge review queue |

**Referential rules:** deleting a contact/company is prohibited while briefs exist. Archiving is a stage,
not a delete. Retention worker hard-deletes only `ARCHIVED` records past policy and only through a
documented job that writes to the audit log.

**Status enums:** `brief_stage` matches `spec/domain/stages.ts`. `scan_status ∈ {PENDING, CLEAN, INFECTED,
FAILED}`. `delivery_status ∈ {QUEUED, SENT, DELIVERED, BOUNCED, FAILED, SUPPRESSED}`.

---

## 3. HTTP API (v1)

Base: `/api/v1`. JSON only. Errors use `application/problem+json`.

### 3.1 Public / buyer

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/briefs` | Create draft; returns id, reference, draft token | Turnstile |
| GET | `/briefs/{id}` | Read draft/status | Draft token |
| PATCH | `/briefs/{id}` | Autosave; `If-Match: version` | Draft token |
| POST | `/briefs/{id}/submit` | Submit; `Idempotency-Key` | Draft token |
| POST | `/briefs/{id}/attachments/presign` | Get presigned upload URL | Draft token |
| POST | `/briefs/{id}/attachments/complete` | Confirm upload, queue scan | Draft token |
| POST | `/briefs/{id}/messages` | Buyer reply to missing-info request | Draft token, rate limited |
| POST | `/briefs/{id}/withdraw` | Withdraw before commit | Draft token |
| POST | `/capability-match` | Recommendation search (categories + rationale) | Turnstile, rate limited |
| POST | `/assistant/sessions` | Start an anonymous assistant session | Turnstile, rate limited |
| POST | `/assistant/sessions/{id}/messages` | Ask a question; returns answer + citations + fallback flag | Session token, rate limited, budget-gated |
| POST | `/assistant/sessions/{id}/handoff` | Carry suggested fields into a draft brief | Session token |
| POST | `/assistant/sessions/{id}/feedback` | Rate an answer | Session token |
| POST | `/assist/extract` | Optional smart-fill suggestion (separate from assistant) | Draft token, flag-gated |

### 3.2 Admin (all require session + MFA + role)

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/briefs?stage=&owner=&sla=` | Queue with filters and pagination |
| GET | `/admin/briefs/{id}` | Full detail, versions, events, messages, files |
| POST | `/admin/briefs/{id}/assign` | Assign or reassign owner |
| POST | `/admin/briefs/{id}/transition` | Advance stage (guard-checked) |
| POST | `/admin/briefs/{id}/messages` | Send template or edited reply |
| POST | `/admin/briefs/{id}/request-info` | Move to NEEDS_INFO with numbered questions |
| GET | `/admin/briefs/{id}/attachments/{aid}/url` | Short-lived signed download (CLEAN only) |
| GET | `/admin/metrics/sla` | SLA board data |
| POST | `/admin/templates` | Manage versioned reply templates |
| GET | `/admin/knowledge/sources` | List knowledge sources and status |
| POST | `/admin/knowledge/sources` | Create/update a draft source |
| POST | `/admin/knowledge/sources/{id}/approve` | Approve and embed (requires LEAD/MD) |
| POST | `/admin/knowledge/sources/{id}/retire` | Retire from retrieval |
| GET | `/admin/assistant/unanswered` | Unanswered / low-confidence question queue |
| POST | `/admin/assistant/evaluate` | Run the golden-set evaluation for the current knowledge/model version |
| POST | `/admin/assistant/kill-switch` | Disable the assistant immediately |

### 3.3 CRM (admin, all require session + MFA + role)

Full contract: `spec/crm.openapi.yaml` (21 paths, 29 operations).

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/admin/companies` | List / create accounts |
| GET/PATCH | `/admin/companies/{id}` | Account 360 / update |
| POST | `/admin/companies/{id}/merge` | Field-by-field merge (LEAD/MD) |
| GET/POST | `/admin/contacts` | List / create people |
| GET/PATCH | `/admin/contacts/{id}` | Contact detail / update |
| POST | `/admin/contacts/{id}/merge` | Merge (LEAD/MD) |
| GET | `/admin/contacts/duplicates` | Cross-account duplicate review |
| POST | `/admin/briefs/{id}/activities` | Log a call, email, meeting, note, sample |
| GET/POST | `/admin/tasks` | Task list / create |
| PATCH | `/admin/tasks/{id}` | Status, assignee, due date |
| GET/POST | `/admin/campaigns` | Campaign list / create |
| GET | `/admin/pipeline` | Board counts, total and weighted value |
| GET | `/admin/reports/funnel` | Stage conversion and time in stage |
| GET | `/admin/reports/sla` | SLA compliance by owner |
| GET | `/admin/reports/sources` | Qualified briefs and cost by channel |
| GET/POST | `/admin/views` | Saved views |
| DELETE | `/admin/views/{id}` | Delete own view |
| GET | `/admin/notifications` | Unread notifications |
| POST | `/admin/notifications/{id}/read` | Mark read |
| GET | `/admin/audit` | Audit entries (MD/LEAD) |
| GET/POST | `/admin/erasure-requests` | Privacy requests |

**CRM invariants enforced at the API edge:** `commercial_stage`, `stage_entered_at` and `owner`-history
fields are read-only; `estimated_value` is omitted unless the caller has `value.read`; merges require
`LEAD`/`MD`; every mutation writes `audit_log`.

### 3.4 DPP module (current App Router paths)

| Method | Path | Purpose | Authorization |
|---|---|---|---|
| GET/POST | `/api/dpp/parties` | Restricted party listing / create party | `dpp.restricted.read` / `dpp.write` |
| GET/POST | `/api/dpp/facilities` | Restricted facility listing / create facility | `dpp.restricted.read` / `dpp.write` |
| GET/POST | `/api/dpp/products` | Read product identifiers / create product | `dpp.read` / `dpp.write` |
| GET/POST | `/api/dpp/passports` | List batch passports / create draft | `dpp.read` / `dpp.write` |
| GET/PATCH | `/api/dpp/passports/{id}` | Read public-safe projection / update draft | `dpp.read` / `dpp.write` |
| GET | `/api/dpp/passports/{id}/restricted` | Supplier tiers, certificate evidence metadata | `dpp.restricted.read` |
| POST | `/api/dpp/passports/{id}/materials` | Add composition record | `dpp.write` |
| POST | `/api/dpp/passports/{id}/traceability` | Add origin/supplier/facility reference | `dpp.write` |
| PUT | `/api/dpp/passports/{id}/use-guidance` | Add care/repair/end-of-life guidance | `dpp.write` |
| POST | `/api/dpp/passports/{id}/certificates` | Add certificate metadata/evidence reference | `dpp.write` |
| POST | `/api/dpp/passports/{id}/events` | Append lifecycle event | `dpp.write` |
| POST | `/api/dpp/passports/{id}/verification` | Set a section verification state with reason | `dpp.verify` |
| POST | `/api/dpp/passports/{id}/publish` or `/revoke` | Publish or revoke a passport | `dpp.publish` |
| GET | `/api/dpp/01/{gtin}/10/{batchLot}` | Public JSON-LD for a published batch passport | Public |
| GET | `/01/{gtin}/10/{lot}` | Server-rendered public batch passport | Public; noindex/nofollow |

Public output is a whitelisted projection, excludes restricted supplier/evidence details, and returns
`X-Robots-Tag: noindex, nofollow`. The canonical Digital Link URI remains
`https://{resolver-domain}/01/{GTIN}/10/{BatchLot}`. Staff pages are `/desk/dpp`,
`/desk/dpp/new` and `/desk/dpp/{id}`; their navigation and pages require `NEXT_PUBLIC_EXPERIMENT=1`
and the corresponding DPP staff permission. The staff detail page generates a QR preview/download
from the canonical URI locally. Public page rendering uses the same whitelisted projection and does
not send restricted supplier tiers or evidence URLs to the client.

### 3.5 System

| Method | Path | Purpose |
|---|---|---|
| POST | `/webhooks/email` | Delivery/bounce events (signature verified) |
| GET | `/health` | Liveness/readiness with dependency checks |
| GET | `/status/{token}` | Public read-only brief status (signed token) |

---

## 4. Examples

### 4.1 Create draft

```http
POST /api/v1/briefs
Content-Type: application/json

{ "source": "homepage_cta", "locale": "en", "turnstileToken": "..." }
```

```json
201 Created
{
  "id": "6f1c0d3e-7f0e-4a7e-9b4e-3f7d2f0b1a11",
  "reference": "RX-2026-000123",
  "draftToken": "eyJ...",
  "version": 0,
  "stage": "DRAFT",
  "expiresAt": "2027-01-14T00:00:00Z"
}
```

### 4.2 Autosave (optimistic concurrency)

```http
PATCH /api/v1/briefs/6f1c...a11
Authorization: Bearer <draftToken>
If-Match: "3"

{ "requirements": { "category": "Knits", "quantityBand": "1000-5000" } }
```

```json
200 OK
{ "version": 4, "completenessScore": 62, "missing": ["techPackStatus", "timelineBand"] }
```

`409 Conflict` returns the current version and a merge prompt. The client never overwrites silently.

### 4.3 Submit

```http
POST /api/v1/briefs/6f1c...a11/submit
Authorization: Bearer <draftToken>
Idempotency-Key: 8b1d0f2c-...
If-Match: "4"

{ "consent": { "type": "privacy", "textVersion": "2026-01" },
  "turnstileToken": "..." }
```

```json
202 Accepted
{
  "reference": "RX-2026-000123",
  "stage": "SUBMITTED",
  "owner": { "name": "Sourcing Desk", "role": "Coordinator" },
  "slaDueAt": "2026-12-16T11:00:00Z",
  "statusUrl": "https://rexyl.net/status/<token>"
}
```

Repeat with the same `Idempotency-Key` returns the identical body and does not create a second version.

### 4.4 Transition (admin)

```http
POST /api/v1/admin/briefs/6f1c...a11/transition
{ "to": "QUALIFIED", "reason": "Complete brief; knits capability confirmed", "decision": "PROCEED" }
```

```json
200 OK
{ "stage": "QUALIFIED", "eventId": "…", "notificationsQueued": ["T3"] }
```

Guard failure:

```json
422 Unprocessable Entity
{
  "type": "https://rexyl.net/errors/transition-guard",
  "title": "Transition not allowed",
  "detail": "Brief cannot move to QUALIFIED: completeness score 55 is below 80.",
  "code": "COMPLETENESS_BELOW_THRESHOLD"
}
```

### 4.5 Assistant answer

```http
POST /api/v1/assistant/sessions/7d2.../messages
Authorization: Bearer <sessionToken>

{ "message": "Do you work with imported fabrics?" }
```

```json
200 OK
{
  "answer": "Yes. Rexyl coordinates imported clothing fabrics and imported raw materials alongside the manufacturing partner when your requirement needs them. Availability and cost depend on your specification and are confirmed after the brief is reviewed.",
  "citations": [
    { "title": "Materials", "sourceId": "…", "approvedOn": "2026-12-10" }
  ],
  "fallback": false,
  "handoff": {
    "available": true,
    "suggested": { "materialsNeed": "imported_fabrics" }
  },
  "usage": { "turnsRemaining": 6 }
}
```

Prohibited question:

```json
200 OK
{
  "answer": "I can't confirm prices, minimum quantities, lead times or certifications. Those depend on the confirmed brief and the manufacturing partner. Start a sourcing brief and a named Rexyl contact will answer in writing.",
  "citations": [],
  "fallback": true,
  "fallbackReason": "COMMERCIAL_TERMS",
  "handoff": { "available": true, "suggested": {} }
}
```

---

## 5. Error model

```json
{
  "type": "https://rexyl.net/errors/validation",
  "title": "Request validation failed",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "requestId": "req_01H...",
  "errors": [{ "path": "requirements.quantityBand", "message": "Required" }]
}
```

| Status | Use |
|---|---|
| 400 | Malformed body |
| 401 | Missing/expired token |
| 403 | Wrong scope or role |
| 404 | Not found or token scope mismatch (do not leak existence) |
| 409 | Version conflict or duplicate company ambiguity |
| 413 | Upload too large |
| 422 | Validation or transition guard failure |
| 429 | Rate limited (`Retry-After`) |
| 503 | Dependency unavailable; safe to retry |

---

## 6. Idempotency, concurrency, transactions

- `Idempotency-Key` required on `POST /submit` and `POST /messages`; stored with response hash for 24h.
- Optimistic concurrency via `briefs.version`; `If-Match` required on PATCH and submit.
- Submit transaction: lock brief row (`SELECT … FOR UPDATE`), re-check stage = `DRAFT`, re-validate payload,
  insert version, update brief, insert stage event, insert outbox rows, commit.
- Autosave transaction: update `current_requirements`, increment version, recompute completeness.
- No external call inside a DB transaction. Email, CRM sync and scan happen via outbox/worker.

### 6.1 Identity resolution (brief → account → contact)

Runs inside the submit transaction, before the version insert:

1. **Company** — normalise the buyer domain (`www.` stripped, lowercased) and match `companies.domain`;
   else match exact `legal_name` + `country_code`; else create a company with
   `attributes.provisional = true`. Provisional accounts are excluded from outreach until a human
   confirms them (doc 10 §5.1).
2. **Contact** — match `(company_id, lower(email))`; else create. A contact that exists at another
   company is a legitimate second record, not an error; cross-account duplicates surface in
   `v_contact_duplicates` for review.
3. **Campaign** — match the persisted `utm_*` triple; else leave null and keep the raw source string.
4. **Never auto-merge.** Merging is an explicit, field-by-field, audited operation (doc 10 §5.5). A
   wrong automatic merge is unrecoverable without a DBA; a duplicate is merely untidy.

Resolution writes `audit_log` entries with actor `SYSTEM` and the matched/created ids.

---

## 7. Outbox events

| Event | Emitted when | Consumer effect |
|---|---|---|
| `brief.submitted` | Submit committed | Send T1 to buyer; notify desk; start SLA timer |
| `brief.needs_info` | Staff requests info | Send T2 with numbered questions |
| `brief.qualified` | Stage → QUALIFIED | Send T3 |
| `brief.declined` | Stage → DECLINED | Send T4 (lead-reviewed) |
| `brief.reassigned` | Owner change | Notify old and new owner; buyer notified only if contact name changes |
| `brief.sla_at_risk` | 80% of SLA elapsed | Internal reminder |
| `brief.sla_breached` | SLA elapsed | Internal escalation + buyer revised-date task |
| `brief.withdrawn` | Buyer withdraws | Confirmation email; stop timers |
| `attachment.scanned` | Scan completes | Unblock or quarantine |
| `crm.external_sync` | QUALIFIED (only if a third-party CRM integration is enabled) | Idempotent upsert via `external_refs`; the desk remains the source of truth |
| `digest.daily` | 09:00 Dhaka | Internal digest email |

Worker uses `FOR UPDATE SKIP LOCKED`, exponential backoff (1m, 5m, 30m, 2h, 6h), dead-letter table and
an alert when dead-letter count > 0.

---

## 8. Rate limits and abuse controls

| Endpoint | Limit |
|---|---|
| `POST /briefs` | 20/hour per IP, 5/hour per email prefix |
| `PATCH /briefs/{id}` | 120/hour per token |
| `POST /submit` | 5/hour per token, 10/hour per IP |
| `POST /messages` | 10/hour per brief |
| `POST /capability-match` | 60/hour per IP |
| `POST /assistant/sessions` | 20/hour per IP |
| `POST /assistant/sessions/{id}/messages` | 8 turns per session, 20/hour per IP, global daily budget cap |
| `POST /assistant/sessions/{id}/handoff` | 10/hour per IP |
| `POST /assist/extract` | 30/hour per token, global daily budget |
| Admin login | 10 attempts/15 min per IP + account lockout |

Turnstile is required on draft creation, submit and capability match. Honeypot field is validated
server-side. Disposable email domains are flagged for triage, not silently rejected.

---

## 9. Email triggers (mapped to doc 03 templates)

| Trigger | Template | Recipient | Timing |
|---|---|---|---|
| Submit | T1 | Buyer | Immediate (outbox) |
| Submit | Internal new-brief alert | Desk | Immediate |
| Request info | T2 | Buyer | Immediate on action |
| Qualified | T3 | Buyer | Immediate on action |
| Declined | T4 | Buyer | After lead review |
| SLA 80% | Internal reminder | Owner | Timer |
| SLA breach | Internal escalation | Lead + MD | Timer |
| Daily | Digest | Desk | 09:00 Dhaka |

Every outbound email stores: template key, version, rendered body, actor, delivery status, provider message id.

---

## 10. Admin desk workflow (screen-level)

1. **Queue** — default `TRIAGE` + `NEEDS_INFO` + `UNDER_REVIEW`, sorted by SLA due. Row shows reference,
   company, country, category, quantity band, completeness, owner, time to SLA.
2. **Brief detail** — sticky header with stage stepper, owner, SLA countdown and actions
   (`Assign`, `Request info`, `Qualify`, `Decline`, `Withdraw`, `Archive`).
3. **Requirement panel** — grouped fields, inline "edit with reason" (creates a new version), version diff view.
4. **Files** — scan status, download (signed URL), preview for images.
5. **Thread** — all messages, template picker, approval indicator, send.
6. **Timeline** — every stage event with actor, reason, timestamp; audit export.
7. **Guard feedback** — blocked transitions explain exactly which rule failed and how to resolve it.
8. **CRM views** (Phase 3B, `crm_enabled`): Today, Accounts, Contacts, Activities, Campaigns, Pipeline
   board and Reports. The board is a projection of the queue; stage changes still happen on the brief.
9. **Admin settings** — users/roles, SLA policies, templates, knowledge sources, saved views.

Keyboard-first, no drag-only interactions, every destructive action requires a typed reason.

---

## 11. Test contract

- **Unit:** every transition guard, completeness calculation, reference generation, template rendering.
- **Integration:** submit transaction (including double-submit with same key), version conflict, scan gating,
  outbox retry, rate limiting.
- **E2E (Playwright):** happy path on mobile viewport; validation; resume after refresh; attachment upload;
  missing-info reply; admin triage → qualify → buyer email recorded; assistant question → cited answer →
  handoff → prefilled brief; assistant kill switch hides it; 404; keyboard-only completion.
- **Accessibility:** axe on `/`, `/how-we-communicate`, `/brief` (each step), `/status`, `/desk` list and
  detail, and the assistant panel (open, message, citation, error, fallback).
- **Security:** authz matrix for admin routes; token scope tests; upload MIME spoofing; CSP check;
  prompt-injection suite; unapproved-source retrieval test; output-filter tests for price, MOQ, lead
  time, certification, factory ownership and partner names.
- **Assistant evaluation:** 50-question golden set run in CI on every prompt/model/knowledge change;
  hard-fail on any prohibited claim or invalid citation.
