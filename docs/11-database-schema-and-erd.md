# 11 — Database Schema, ERD and Data Engineering

**Status:** Physical design baseline, aligned to BRD-REXYL-001 and docs 01–10.
**Authority:** this document explains the schema; `db/migrations/*.sql` *is* the schema. If the two
disagree, the SQL wins and this document must be corrected in the same change.
**Scope:** public site content, buyer intake, grounded assistant, CRM desk, platform operations.

---

## 1. Design position

The system has four data domains and one rule that keeps them honest:

| Domain | Tables | Owner module | Write model |
|---|---|---|---|
| **Intake** | `briefs`, `brief_versions`, `stage_events`, `consents`, `attachments`, `messages` | Intake | Transactional, versioned, append-only history |
| **CRM** | `companies`, `contacts`, `campaigns`, `activities`, `tasks`, `tags`, `saved_views` | CRM | Transactional, merge-aware |
| **Knowledge / AI** | `kb_sources`, `kb_chunks`, `assistant_sessions`, `assistant_messages`, `assistant_feedback` | Assistant | Versioned sources, append-only transcripts |
| **Platform** | `outbox`, `idempotency_keys`, `audit_log`, `integrations`, `external_refs`, `sla_policies`, `metric_snapshots` | Platform | Append-only / idempotent |

**The rule:** a brief is the single aggregate for a buyer requirement. The CRM does not keep a second
"deal" record. The pipeline is a *projection* of the brief state machine, not a parallel one. This is
the most important decision in the schema: two mutable state fields is how CRMs and delivery systems
drift apart.

```
buyer action ──▶ briefs.stage ──(trigger)──▶ briefs.commercial_stage ──▶ pipeline views
                     │
                     ├──▶ stage_events     (append-only truth of movement)
                     ├──▶ brief_versions   (append-only truth of requirement)
                     └──▶ outbox           (external effects, same transaction)
```

---

## 2. Conventions (enforced in review)

| Area | Rule |
|---|---|
| Keys | `uuid` primary keys, `gen_random_uuid()`. Human references (`RX-2026-000123`) are separate, immutable and unique. |
| Time | `timestamptz` everywhere, stored in UTC. Business-day arithmetic uses `Asia/Dhaka` and `business_calendars`. |
| Email/domain | `citext`, so `Anna@x.com` and `anna@x.com` are the same value. |
| Money | `numeric(14,2)` + `char(3)` ISO currency. Never `float`, never a formatted string. |
| Flexible data | `jsonb` is allowed for `current_requirements`, `attributes`, `payload`, `metadata`, audit snapshots, saved filters, integration config, metric dimensions. It is **not** used for anything joined, filtered or constrained in the hot path — except `current_requirements`, which has a GIN index for desk search. |
| Enums | Closed domain sets only (`brief_stage`, `record_priority`, …). Business-changeable lists (pipeline stages, decline reasons, tags) are tables. |
| Deletes | Business records are never deleted. `deleted_at` marks soft deletion; `merged_into_id` marks merges; retention anonymises in place. `ON DELETE CASCADE` is used only for derived children (tag links, tasks, activities, assistant messages, delivery events). |
| Naming | `snake_case`, plural tables, singular columns, `ix_` / `uq_` / `trg_` prefixes, `_at` timestamps, `_id` foreign keys. |
| Constraints | Every invariant that can live in the database does. Application validation is a second line, never the only line. |
| Ownership | Each aggregate has exactly one writing module. Cross-module writes go through that module's service, not through a shared repository. |

---

## 3. Conceptual map

```mermaid
flowchart LR
  subgraph Acquisition
    CAMP["Campaigns<br/>(channel, UTM)"]
    WEB["Public site<br/>(standard, finder, assistant)"]
  end

  subgraph Intake["Intake domain"]
    BRIEF["Brief<br/>(requirement + deal)"]
    VER["Brief versions"]
    EVT["Stage events"]
    MSG["Messages"]
    FIL["Attachments"]
    CON["Consents"]
  end

  subgraph CRM["CRM domain"]
    CO["Companies"]
    CT["Contacts"]
    ACT["Activities"]
    TASK["Tasks"]
    TAG["Tags"]
    VIEW["Saved views"]
  end

  subgraph AI["Assistant domain"]
    KB["Approved knowledge"]
    SES["Sessions"]
    TR["Transcripts"]
  end

  subgraph Platform
    OUT["Outbox"]
    AUD["Audit log"]
    SLA["SLA policies"]
    MET["Metric snapshots"]
  end

  CAMP --> BRIEF
  WEB --> SES
  WEB --> BRIEF
  CO --> CT
  CO --> BRIEF
  CT --> BRIEF
  BRIEF --> VER
  BRIEF --> EVT
  BRIEF --> MSG
  BRIEF --> FIL
  BRIEF --> CON
  BRIEF --> ACT
  BRIEF --> TASK
  BRIEF --> TAG
  SES --> TR
  KB --> SES
  BRIEF --> OUT
  EVT --> AUD
  SLA --> EVT
  EVT --> MET
```

---

## 4. ERD A — CRM core and the brief

This is the diagram engineers should keep open. It shows the ownership spine:

```
campaign ─┐
          ├─▶ brief ◀─ contact ◀─ company
staff ────┘     │
                ├─▶ brief_versions
                ├─▶ stage_events
                ├─▶ messages
                ├─▶ attachments
                ├─▶ consents
                ├─▶ ownership_events
                ├─▶ activities
                ├─▶ tasks
                └─▶ brief_tags ─▶ tags
```

```mermaid
erDiagram
  STAFF_USERS ||--o{ STAFF_SESSIONS : "authenticates"
  STAFF_USERS ||--o{ BRIEFS : "owns"
  STAFF_USERS ||--o{ COMPANIES : "manages"
  STAFF_USERS ||--o{ CONTACTS : "manages"
  STAFF_USERS ||--o{ OWNERSHIP_EVENTS : "performs"

  COMPANIES ||--o{ CONTACTS : "employs"
  COMPANIES ||--o{ BRIEFS : "raises"
  COMPANIES ||--o{ ACTIVITIES : "has"
  COMPANIES ||--o{ TASKS : "has"

  CONTACTS ||--o{ BRIEFS : "initiates"
  CONTACTS ||--o{ ACTIVITIES : "has"
  CONTACTS ||--o{ TASKS : "has"

  CAMPAIGNS ||--o{ BRIEFS : "sources"
  PIPELINE_STAGES ||--o{ BRIEFS : "projects to"
  PIPELINE_STAGES ||--o{ BRIEF_STAGE_MAP : "targets"
  DECLINE_REASONS ||--o{ BRIEFS : "explains loss"

  BRIEFS ||--o{ BRIEF_VERSIONS : "snapshots"
  BRIEFS ||--o{ STAGE_EVENTS : "records"
  BRIEFS ||--o{ MESSAGES : "threads"
  BRIEFS ||--o{ ATTACHMENTS : "stores"
  BRIEFS ||--o{ CONSENTS : "records"
  BRIEFS ||--o{ OWNERSHIP_EVENTS : "reassigns"
  BRIEFS ||--o{ ACTIVITIES : "interactions"
  BRIEFS ||--o{ TASKS : "actions"
  BRIEFS ||--o{ BRIEF_TAGS : "tagged"
  TAGS ||--o{ BRIEF_TAGS : "labels"
  TAGS ||--o{ COMPANY_TAGS : "labels"
  TAGS ||--o{ CONTACT_TAGS : "labels"
  COMPANIES ||--o{ COMPANY_TAGS : "tagged"
  CONTACTS ||--o{ CONTACT_TAGS : "tagged"

  COMPANIES {
    uuid id PK
    text name
    char country_code
    citext domain
    uuid owner_id FK
    uuid merged_into_id FK
  }
  CONTACTS {
    uuid id PK
    uuid company_id FK
    text full_name
    citext email
    boolean is_primary
    uuid merged_into_id FK
  }
  CAMPAIGNS {
    uuid id PK
    text name
    campaign_channel channel
    text utm_campaign
  }
  BRIEFS {
    uuid id PK
    text reference UK
    uuid company_id FK
    uuid contact_id FK
    uuid owner_id FK
    uuid campaign_id FK
    brief_stage stage
    text commercial_stage FK
    smallint completeness_score
    jsonb current_requirements
    integer version
    numeric estimated_value
    timestamptz sla_due_at
    timestamptz next_action_at
  }
  PIPELINE_STAGES {
    text code PK
    text label
    smallint probability
    boolean is_won
    boolean is_lost
  }
  BRIEF_STAGE_MAP {
    brief_stage brief_stage PK
    text commercial_code FK
  }
  BRIEF_VERSIONS {
    uuid id PK
    uuid brief_id FK
    integer version
    jsonb payload
    actor_type created_by_type
  }
  STAGE_EVENTS {
    uuid id PK
    uuid brief_id FK
    brief_stage from_stage
    brief_stage to_stage
    actor_type actor_type
    text reason
  }
  MESSAGES {
    uuid id PK
    uuid brief_id FK
    message_channel channel
    message_author author_type
    text body_text
    delivery_status delivery_status
  }
  ATTACHMENTS {
    uuid id PK
    uuid brief_id FK
    text storage_key UK
    text mime
    bigint size_bytes
    scan_status scan_status
  }
  CONSENTS {
    uuid id PK
    uuid brief_id FK
    consent_type consent_type
    text text_version
    boolean granted
  }
  OWNERSHIP_EVENTS {
    uuid id PK
    uuid brief_id FK
    uuid from_owner_id FK
    uuid to_owner_id FK
    text reason
  }
  DECLINE_REASONS {
    text code PK
    text label
    text category
  }
  TAGS {
    uuid id PK
    text name
  }
```

### 4.1 Why the relationships point this way

- `companies ← contacts`: the account is the durable entity; people change jobs. A contact may exist
  without a company (captured before the buyer names the organisation), which is why `company_id` is
  nullable and the unique rule is per-company.
- `briefs ← company/contact`: a brief requires both parties once it leaves `DRAFT` (database check).
  This prevents orphan deals, the most common CRM data defect.
- `briefs → owner`: one accountable human, nullable only until triage. Ownership changes are recorded
  in `ownership_events`, not overwritten silently.
- `briefs → campaign`: optional, but persisted, because the BRD's acquisition plan (LinkedIn, referrals)
  is unmeasurable without it.
- `briefs → commercial_stage`: a projection. Writers set `stage`; the database derives the rest.

---

## 5. ERD B — Work and communication

```mermaid
erDiagram
  STAFF_USERS ||--o{ TASKS : "assigned"
  STAFF_USERS ||--o{ ACTIVITIES : "logs"
  STAFF_USERS ||--o{ NOTIFICATIONS : "receives"
  STAFF_USERS ||--o{ NOTIFICATION_PREFERENCES : "configures"
  STAFF_USERS ||--o{ SAVED_VIEWS : "saves"

  BRIEFS ||--o{ ACTIVITIES : "context"
  COMPANIES ||--o{ ACTIVITIES : "context"
  CONTACTS ||--o{ ACTIVITIES : "context"
  BRIEFS ||--o{ TASKS : "context"
  COMPANIES ||--o{ TASKS : "context"
  CONTACTS ||--o{ TASKS : "context"

  MESSAGES ||--o{ DELIVERY_EVENTS : "evidence"
  MESSAGES ||--o{ MESSAGES : "replies to"

  ACTIVITIES {
    uuid id PK
    activity_type type
    activity_direction direction
    uuid brief_id FK
    uuid company_id FK
    uuid contact_id FK
    timestamptz occurred_at
    uuid owner_id FK
  }
  TASKS {
    uuid id PK
    text title
    task_status status
    record_priority priority
    uuid brief_id FK
    uuid assignee_id FK
    timestamptz due_at
    timestamptz completed_at
  }
  NOTIFICATIONS {
    uuid id PK
    uuid staff_user_id FK
    notification_type type
    record_type entity_type
    uuid entity_id
    text dedupe_key
    timestamptz read_at
  }
  SAVED_VIEWS {
    uuid id PK
    uuid staff_user_id FK
    record_type entity
    jsonb filters
  }
  DELIVERY_EVENTS {
    uuid id PK
    uuid message_id FK
    text provider_event_id UK
    delivery_status status
  }
```

**Why activities and tasks are separate.** An activity is evidence that something happened; a task is a
commitment that something must happen. Merging them produces the familiar CRM failure where "logged a
call" and "promised to call back" are the same row, so nothing is ever due. The desk's *Today* view is
built from `tasks` plus briefs that have no `next_action_at` (`v_today_work`).

**Why activities carry three optional FKs instead of a polymorphic pair.** A log entry legitimately
belongs to a brief *and* its account *and* its contact at the same time; three nullable FKs with
`num_nonnulls(...) >= 1` gives real referential integrity and lets the account timeline avoid a join
through briefs. Polymorphism is reserved for genuinely open references (`notifications`,
`external_refs`, `entity_merges`), where no single table can own the FK.

---

## 6. ERD C — Knowledge and assistant

```mermaid
erDiagram
  STAFF_USERS ||--o{ KB_SOURCES : "approves"
  KB_SOURCES ||--o{ KB_CHUNKS : "splits into"
  KB_SOURCES ||--o{ KB_SOURCES : "supersedes"
  ASSISTANT_SESSIONS ||--o{ ASSISTANT_MESSAGES : "contains"
  ASSISTANT_MESSAGES ||--o{ ASSISTANT_FEEDBACK : "rated by"
  BRIEFS ||--o{ ASSISTANT_SESSIONS : "receives handoff"

  KB_SOURCES {
    uuid id PK
    text slug
    text title
    text category
    text body
    integer version
    kb_status status
    uuid approved_by FK
    date approved_on
  }
  KB_CHUNKS {
    uuid id PK
    uuid source_id FK
    integer chunk_index
    text content
    vector embedding
  }
  ASSISTANT_SESSIONS {
    uuid id PK
    text anon_id
    text locale
    text source
    uuid brief_id FK
    boolean handed_off
  }
  ASSISTANT_MESSAGES {
    uuid id PK
    uuid session_id FK
    assistant_role role
    text content
    uuid_array retrieved_chunk_ids
    text fallback_reason
    integer latency_ms
  }
  ASSISTANT_FEEDBACK {
    uuid id PK
    uuid message_id FK
    smallint rating
  }
```

Invariants:

- Only `status = 'APPROVED'` sources are embedded; `uq_kb_sources_active_slug` allows exactly one
  approved version per slug.
- An approved source must have `approved_by` and `approved_on` (check constraint). "Approved content"
  is therefore a database fact, not a promise in a document.
- Transcripts are append-only and retained 90 days. They are linked to a brief only on explicit handoff.
- `retrieved_chunk_ids` is the provenance trail: every answer can be replayed against the knowledge
  version that produced it.

---

## 7. ERD D — Platform

```mermaid
erDiagram
  INTEGRATIONS ||--o{ EXTERNAL_REFS : "maps"
  OUTBOX }o--|| RECORD : "aggregate"
  AUDIT_LOG }o--|| RECORD : "subject"
  BUSINESS_CALENDARS ||--o{ SLA_POLICIES : "defines"
  SLA_POLICIES ||--o{ BRIEFS : "measures"
  MESSAGE_TEMPLATES ||--o{ MESSAGES : "renders"

  INTEGRATIONS {
    uuid id PK
    integration_kind kind
    text provider
    integration_status status
    text secret_ref
  }
  EXTERNAL_REFS {
    uuid id PK
    uuid integration_id FK
    record_type entity_type
    uuid entity_id
    text external_id
  }
  OUTBOX {
    uuid id PK
    text event_type
    record_type aggregate_type
    uuid aggregate_id
    text dedupe_key UK
    outbox_status status
    timestamptz run_at
  }
  AUDIT_LOG {
    bigint id PK
    actor_type actor_type
    uuid actor_id
    text action
    record_type entity_type
    uuid entity_id
    jsonb before
    jsonb after
    timestamptz created_at
  }
  BUSINESS_CALENDARS {
    uuid id PK
    text timezone
    smallint_array workdays
    date_array holidays
  }
  SLA_POLICIES {
    uuid id PK
    brief_stage stage
    numeric target_hours
    smallint warn_at_percent
  }
  MESSAGE_TEMPLATES {
    uuid id PK
    text key
    text locale
    integer version
    template_status status
  }
  METRIC_SNAPSHOTS {
    bigint id PK
    text metric
    jsonb dimension
    date bucket_date
    numeric value
  }
```

`RECORD` is not a table; it stands for the polymorphic target constrained by `record_type`.

`MESSAGE_TEMPLATES → MESSAGES` is drawn as a relationship but is **not** a foreign key: a message stores
`template_key` + `template_version` as text so that retiring or editing a template can never block history
or change what the buyer actually received (see §8 row 31).

---

## 8. Relationship contract (the "channel" table)

Every relationship declares its channel: the FK column, cardinality, nullability, delete behaviour,
supporting index and the rule that keeps it valid. This table is the review checklist for any new
migration.

| # | Parent → Child | FK | Card. | Null | On delete | Index | Rule / why |
|---|---|---|---|---|---|---|---|
| 1 | companies → contacts | `contacts.company_id` | 1:N | yes | restrict | `ix_contacts_company` | A person can be captured before the account exists. |
| 2 | companies → briefs | `briefs.company_id` | 1:N | yes (DRAFT only) | restrict | `ix_briefs_company` | Required once the brief leaves DRAFT (check). |
| 3 | contacts → briefs | `briefs.contact_id` | 1:N | yes (DRAFT only) | restrict | `ix_briefs_contact` | Same rule; the buyer is a person, not an inbox. |
| 4 | staff_users → briefs | `briefs.owner_id` | 1:N | yes | set null | `ix_briefs_owner_open` | One accountable owner; history in `ownership_events`. |
| 5 | campaigns → briefs | `briefs.campaign_id` | 1:N | yes | set null | `ix_briefs_campaign` | Attribution survives campaign deletion as null, not lost silently. |
| 6 | pipeline_stages → briefs | `briefs.commercial_stage` | 1:N | no | restrict | `ix_briefs_commercial` | Derived by trigger; deleting a stage in use is blocked. |
| 7 | pipeline_stages → brief_stage_map | `brief_stage_map.commercial_code` | 1:N | no | restrict | PK | Every brief stage maps to exactly one commercial stage. |
| 8 | decline_reasons → briefs | `briefs.decline_reason` | 1:N | yes | restrict | — | A declined brief must have a reason (check). |
| 9 | briefs → brief_versions | `brief_versions.brief_id` | 1:N | no | restrict | `(brief_id, version desc)` | Immutable snapshots; unique version per brief. |
| 10 | briefs → stage_events | `stage_events.brief_id` | 1:N | no | restrict | `(brief_id, created_at desc)` | Append-only; trigger blocks UPDATE/DELETE. |
| 11 | briefs → messages | `messages.brief_id` | 1:N | no | restrict | `(brief_id, created_at desc)` | Delete blocked; delivery state is mutable. |
| 12 | messages → messages | `messages.in_reply_to_id` | 1:N | yes | set null | — | Thread reconstruction without a separate thread table. |
| 13 | messages → delivery_events | `delivery_events.message_id` | 1:N | no | cascade | `(message_id, occurred_at)` | Provider evidence is derived; safe to cascade. |
| 14 | briefs → attachments | `attachments.brief_id` | 1:N | no | restrict | `(brief_id, created_at desc)` | ≤ 5 per brief, ≤ 15 MiB each (application + check). |
| 15 | briefs → consents | `consents.brief_id` | 1:N | no | restrict | unique `(brief, type, version)` | Consent is versioned; withdrawal is a new row. |
| 16 | briefs → ownership_events | `ownership_events.brief_id` | 1:N | no | restrict | `(brief_id, created_at desc)` | Assignment history is permanent. |
| 17 | staff_users → ownership_events | `from_owner_id`, `to_owner_id`, `actor_id` | 1:N | yes | set null | `(brief, created_at)` | Deleting a user must not erase the history of who owned what. |
| 18 | briefs/companies/contacts → activities | three FKs | 1:N each | yes | cascade | one per FK + `(occurred_at)` | At least one subject (check); timeline survives at the other subjects. |
| 19 | briefs/companies/contacts → tasks | three FKs | 1:N each | yes | cascade | `(assignee, due_at)` partial | At least one subject; open-task index is partial. |
| 20 | staff_users → tasks | `tasks.assignee_id` | 1:N | yes | set null | `ix_tasks_assignee_open` | Unassigned tasks appear in the lead's queue, not in limbo. |
| 21 | briefs/companies/contacts → tags | junction tables | N:M | no | cascade | PK + `(tag_id)` | Tag links are the only cascading business relation; safe and reversible. |
| 22 | staff_users → notifications | `notifications.staff_user_id` | 1:N | no | cascade | `(user, created_at) where unread` | Dedupe per user via unique `dedupe_key`. |
| 23 | staff_users → saved_views | `saved_views.staff_user_id` | 1:N | no | cascade | unique `(user, lower(name))` | Personal views; shared views are a flag. |
| 24 | staff_users → kb_sources | `kb_sources.approved_by` | 1:N | yes | set null | — | Approval is only valid with a named approver and date (check). |
| 25 | kb_sources → kb_chunks | `kb_chunks.source_id` | 1:N | no | cascade | `(source_id)` | Chunks are derived; replacing them is safe. |
| 26 | briefs → assistant_sessions | `assistant_sessions.brief_id` | 1:N | yes | set null | `(brief_id)` | Link only on handoff; erasing a brief must not erase AI stats. |
| 27 | assistant_sessions → assistant_messages | `assistant_messages.session_id` | 1:N | no | cascade | `(session_id, created_at)` | Transcript belongs to its session. |
| 28 | assistant_messages → assistant_feedback | `assistant_feedback.message_id` | 1:N | no | cascade | `(message_id)` | Feedback is worthless without its answer. |
| 29 | integrations → external_refs | `external_refs.integration_id` | 1:N | no | cascade | unique pairs | One external id per record per provider; prevents sync loops. |
| 30 | business_calendars → sla_policies | `sla_policies.calendar_id` | 1:N | no | restrict | unique active per stage | Only one active policy per stage. |
| 31 | message_templates → messages | `messages.template_key/version` | 1:N | — | — | — | Stored as text + version, not FK: a retired template must not break history. |
| 32 | outbox / audit_log → any record | `aggregate_id` / `entity_id` | N:1 | yes | — | `(entity_type, entity_id)` | Polymorphic by design; constrained by `record_type`. |

### 8.1 Delete policy summary

| Behaviour | Tables | Why |
|---|---|---|
| `RESTRICT` | briefs and all its children, companies, contacts, stages, reasons, calendars | Business records are never cascade-deleted. |
| `SET NULL` | owner FKs, campaign, merge survivor on soft-deleted rows, assistant→brief | Losing a user must not lose the history. |
| `CASCADE` | tag junctions, activities, tasks, notifications, sessions/messages/feedback, delivery events, external refs | Derived or dependent rows with no independent meaning. |
| No UPDATE or DELETE (trigger) | `stage_events`, `brief_versions`, `audit_log`, `consents` | Evidence. Consent withdrawal is a new row, never an edit. |
| No DELETE (trigger) | `messages`, `ownership_events`, `delivery_events` | Evidence. These keep `ON DELETE SET NULL` on actor FKs, so only deletion is blocked; business columns are never edited by application code. |

---

## 9. Table dictionary

### 9.1 Identity

**`staff_users`** — internal desk users.
`id uuid pk`, `email citext not null`, `full_name text`, `role staff_role`, `is_active bool`,
`mfa_enabled bool`, `mfa_secret_encrypted text`, `last_login_at timestamptz`, `created_at`, `updated_at`,
`deleted_at`.
Constraints: email format, name length 2–120, MFA implies a secret. Unique email where not deleted.

**`staff_sessions`** — `staff_user_id fk cascade`, `token_hash unique`, `ip_hash`, `user_agent`,
`created_at`, `last_seen_at`, `expires_at`, `revoked_at`. Expiry must be after creation.

**`staff_recovery_codes`** — hashed single-use codes; `used_at` marks consumption; never deleted.

### 9.2 CRM

**`companies`** — `id`, `name`, `legal_name`, `country_code char(2)`, `website`, `domain citext`,
`industry`, `size_band`, `source`, `owner_id`, `attributes jsonb`, `merged_into_id`, timestamps,
`deleted_at`.
Constraints: name 2–200, ISO country, known size bands, attributes object, no self-merge.
Indexes: unique domain (live), trigram name, owner, country.

**`contacts`** — `id`, `company_id`, `full_name`, `email citext`, `phone`, `role_title`,
`preferred_language`, `timezone`, `email_verified_at`, `is_primary`, `source`, `owner_id`,
`attributes`, `merged_into_id`, timestamps, `deleted_at`.
Constraints: name 2–200, email shape, primary requires a company, no self-merge.
Unique: `(company_id, email)` live; email for company-less contacts; one primary per company.

**`campaigns`** — `name`, `channel`, `status`, `utm_*`, `audience`, `owner_id`, `budget_amount`,
`currency`, `starts_on`, `ends_on`. Unique UTM triple when a campaign name is present.

**`pipeline_stages`** — `code pk`, `label`, `sort_order unique`, `probability 0–100`, `is_won`,
`is_lost`, `is_pipeline_active`, `description`. Won and lost are mutually exclusive.

**`brief_stage_map`** — `brief_stage pk`, `commercial_code fk`. The projection table.

**`tags`** — `name` unique case-insensitively, `color`, `description`, `created_by`.

**`saved_views`** — per-user filters/sort/columns as JSON, optional shared flag.

**`entity_merges`** — `entity merge_entity`, `survivor_id`, `merged_id`, `field_decisions jsonb`,
`performed_by`, `created_at`. Records every merge; distinct records required.

### 9.3 Briefs

**`briefs`** — the aggregate.
`id`, `reference unique`, `company_id`, `contact_id`, `owner_id`, `campaign_id`, `stage brief_stage`,
`commercial_stage` (derived), `stage_entered_at`, `completeness_score 0–100`, `current_requirements jsonb`,
`version int`, `source`, `priority`, `estimated_value numeric(14,2)`, `currency`,
`decline_reason fk`, `lost_note`, `first_response_at`, `last_contacted_at`, `next_action_at`,
`submitted_at`, `sla_due_at`, `closed_at`, `last_activity_at`, `attributes jsonb`, timestamps,
`deleted_at`.
Checks: parties required after DRAFT, decline reason required when DECLINED, value non-negative,
requirements/attributes are objects.
Indexes: `(stage, sla_due_at)`, owner-open partial, company, contact, campaign, commercial stage,
`last_activity_at desc`, trigram reference, GIN on requirements.

**`brief_versions`** — `brief_id`, `version`, `payload jsonb`, `completeness`, `created_by`,
`created_by_type`, `change_reason`, `created_at`. Unique `(brief_id, version)`, version ≥ 1, immutable.

**`stage_events`** — `brief_id`, `from_stage`, `to_stage`, `actor_type`, `actor_id`, `reason`,
`metadata jsonb`, `created_at`. From ≠ to, append-only.

**`messages`** — `brief_id`, `direction`, `channel`, `author_type`, `author_id`, `subject`,
`body_text`, `body_html`, `template_key`, `template_version`, `provider_message_id`,
`in_reply_to_id`, `delivery_status`, `sent_at`, `created_at`. Body 1–20k chars; delete blocked.

**`attachments`** — `brief_id`, `storage_key unique`, `filename`, `mime`, `size_bytes`,
`checksum`, `scan_status`, `scanned_at`, `uploaded_by`, `created_at`. Size ≤ 15 MiB.

**`consents`** — `brief_id`, `consent_type`, `text_version`, `granted`, `granted_at`, `ip_hash`,
`user_agent`. Unique per brief/type/version; no delete.

**`ownership_events`** — `brief_id`, `from_owner_id`, `to_owner_id`, `actor_id`, `reason`, `created_at`.

### 9.4 Work

**`activities`** — `type`, `direction`, `visibility`, `subject`, `body`, three optional FKs,
`occurred_at`, `duration_minutes`, `owner_id`, `created_by`, `metadata`. At least one subject.

**`tasks`** — `title`, `description`, `status`, `priority`, three optional FKs, `assignee_id`,
`created_by`, `due_at`, `reminder_at`, `completed_at`. DONE implies `completed_at`; open implies null.

**`notifications`** — `staff_user_id`, `type`, `title`, `body`, `entity_type/entity_id`,
`action_url`, `dedupe_key`, `read_at`, `created_at`. Unique `(user, dedupe_key)`.

**`notification_preferences`** — `(staff_user_id, notification_type)` PK, `in_app`, `email`.

### 9.5 Knowledge / assistant

**`kb_sources`** — `slug`, `title`, `category`, `body`, `version`, `status`, `locale`, `approved_by`,
`approved_on`, `effective_from`, `supersedes_id`. One approved version per slug; approval requires
approver and date.

**`kb_chunks`** — `source_id`, `chunk_index`, `content`, `tokens`, `embedding vector(1536)`,
`metadata`. Unique `(source_id, chunk_index)`; IVFFlat index for cosine search.

**`assistant_sessions`** — `anon_id`, `locale`, `source`, `brief_id`, `handed_off`, `ip_hash`,
`started_at`, `ended_at`.

**`assistant_messages`** — `session_id`, `role`, `content`, `retrieved_chunk_ids uuid[]`, `model`,
`prompt_version`, `guardrail_flags jsonb`, `fallback_reason`, `latency_ms`, `tokens_in/out`,
`created_at`.

**`assistant_feedback`** — `message_id`, `rating -1..1`, `comment`.

### 9.6 Platform

**`outbox`** — `event_type`, `aggregate_type/id`, `payload`, `dedupe_key unique`, `status`,
`attempts`, `max_attempts`, `run_at`, `locked_at/by`, `last_error`, `processed_at`.
**`idempotency_keys`** — `(scope, key)` PK, `request_hash`, `response_status`, `response_body`,
`expires_at`.
**`audit_log`** — identity id, actor, action, entity, before/after, request id, IP hash, UA, timestamp.
**`integrations`** — kind, provider, config, secret ref, status, last sync.
**`external_refs`** — integration, entity, external id; unique both ways.
**`business_calendars`** — timezone, workdays `smallint[]`, hours, holidays `date[]`.
**`sla_policies`** — stage, calendar, target hours, warn percent, version, active.
**`message_templates`** — key, locale, version, channel, subject, body, status, approver.
**`delivery_events`** — message, provider event id unique, status, detail.
**`erasure_requests`** — subject email, contact, status, due date, completion, handler.
**`metric_snapshots`** — metric, dimension JSON, date, value; unique triple.

### 9.7 Digital Product Passport (migration 0012)

The DPP module is additive and uses batch/lot granularity. `dpp_products` stores normalized GTIN-14,
SKU/style and a responsible-party reference. `dpp_passports` stores one unique product/batch pair
with optional `order_id` and `brief_id`; these links do not imply an order-to-style 1:1 relationship.
`dpp_parties` and `dpp_facilities` are separate from CRM supplier data, with an optional company link
only for internal brand association.

`dpp_materials`, `dpp_traceability`, `dpp_use_guidance`, and `dpp_certificates` store supplied facts
with explicit verification states. Certificates store metadata plus optional evidence URL, document
reference and SHA-256 hash; they do not change the existing document download/storage behavior.
`dpp_lifecycle_events` records lifecycle changes and rejects update/delete operations. Unsupplied
passport sections default to `unknown`; no records or sustainability claims are seeded.

Public JSON-LD uses the versioned `eu-espr-textile-draft-v1` projection. The production resolver
hostname is configured with `NEXT_PUBLIC_DPP_RESOLVER_DOMAIN`; only development may derive it from
the request host. Item-level serial tables/routes are deferred.

---

## 10. Enumerations

| Enum | Values |
|---|---|
| `staff_role` | MD, LEAD, COORDINATOR, FINANCE, VIEWER |
| `brief_stage` | DRAFT, SUBMITTED, TRIAGE, NEEDS_INFO, UNDER_REVIEW, QUALIFIED, SAMPLING, COSTING, COMMITTED, IN_PRODUCTION, COMPLETED, DECLINED, WITHDRAWN, ABANDONED, SPAM_REJECTED, ARCHIVED |
| `actor_type` | BUYER, STAFF, SYSTEM |
| `activity_type` | CALL, EMAIL, MEETING, NOTE, WHATSAPP, LINKEDIN, SAMPLE, SYSTEM |
| `activity_direction` | INBOUND, OUTBOUND, INTERNAL |
| `activity_visibility` | TEAM, PRIVATE |
| `task_status` | OPEN, IN_PROGRESS, DONE, CANCELLED |
| `record_priority` | LOW, NORMAL, HIGH, URGENT |
| `campaign_channel` | LINKEDIN, EMAIL, REFERRAL, ORGANIC_SEARCH, PAID_SEARCH, EVENT, OUTBOUND, OTHER |
| `campaign_status` | PLANNED, ACTIVE, PAUSED, COMPLETED |
| `notification_type` | BRIEF_NEW, BRIEF_ASSIGNED, BRIEF_NEEDS_INFO, BRIEF_REPLIED, SLA_AT_RISK, SLA_BREACHED, TASK_DUE, MENTION, SYSTEM |
| `consent_type` | PRIVACY, MARKETING, DATA_TRANSFER |
| `scan_status` | PENDING, CLEAN, INFECTED, FAILED |
| `delivery_status` | QUEUED, SENT, DELIVERED, BOUNCED, FAILED, SUPPRESSED |
| `message_channel` | EMAIL, PORTAL, PHONE, WHATSAPP |
| `message_author` | BUYER, STAFF, SYSTEM |
| `record_type` | COMPANY, CONTACT, BRIEF, ACTIVITY, TASK, CAMPAIGN, KB_SOURCE |
| `merge_entity` | COMPANY, CONTACT |
| `kb_status` | DRAFT, APPROVED, RETIRED |
| `assistant_role` | USER, ASSISTANT, SYSTEM |
| `outbox_status` | PENDING, PROCESSING, DONE, FAILED, DEAD |
| `integration_kind` | EMAIL, CRM, AI, STORAGE, ANALYTICS |
| `integration_status` | ACTIVE, DISABLED, ERROR |
| `erasure_status` | RECEIVED, IN_PROGRESS, COMPLETED, REJECTED |
| `template_status` | DRAFT, APPROVED, RETIRED |

---

## 11. Derived state, triggers and guards

| Object | Type | Behaviour |
|---|---|---|
| `set_updated_at()` | trigger fn | Sets `updated_at = now()` on every mutable table. |
| `apply_commercial_stage()` | trigger fn | On every `briefs` INSERT and UPDATE: reads `brief_stage_map`, overwrites `commercial_stage`, advances `stage_entered_at` only when the stage actually changes. A direct write to `commercial_stage` is overwritten, not trusted. |
| `guard_message_mutation()` | trigger fn | Rejects changes to message content, author, channel or thread; only delivery metadata may change. |
| `guard_merge_target()` | trigger fn | Blocks self-merge, merge into an already-merged record, and merge cycles deeper than 10. |
| `reject_mutation()` | trigger fn | Raises `42501` on UPDATE/DELETE of `stage_events`, `brief_versions`, `audit_log`, `consents`. |
| `reject_delete()` | trigger fn | Raises `42501` on DELETE of `messages`, `ownership_events`, `delivery_events`. |
| `touch_brief_activity()` | trigger fn | After INSERT on `activities`, advances `briefs.last_activity_at`. |
| `next_brief_reference()` | function | `RX-YYYY-NNNNNN`, monotonic, year in Dhaka time. |

**Deliberately not in the database:** state-machine transition legality. It lives in
`spec/domain/stages.ts` and runs inside the submit/transition transaction. Encoding 16 stages × guards ×
actors as triggers would duplicate the rules and make the error messages unusable in the UI. The
database still guards the *outcomes*: valid enum, parties present, decline reason present, commercial
stage derived.

---

## 12. Views

| View | Purpose | Key columns |
|---|---|---|
| `v_brief_sla` | SLA state per open brief | `sla_state` (NONE/ON_TRACK/AT_RISK/BREACHED), `hours_remaining` |
| `v_desk_queue` | Default desk list | reference, company, contact, country, owner, priority, completeness, SLA, next action |
| `v_company_360` | Account header | contact count, brief count, qualified count, open pipeline value, last activity |
| `v_pipeline_summary` | Board + forecast | count, total value, weighted value (`value × probability`) |
| `v_contact_duplicates` | Data-quality review | email, occurrences, contact ids, company ids |
| `v_assistant_quality` | Knowledge coverage | answers, fallbacks, fallback rate, guardrail hits, latency |
| `v_today_work` | "Today" list | open tasks + active briefs with no next action |

All views use `security_invoker = true`. They are read models; nothing writes to them.

---

## 13. Data lifecycle, retention and erasure

| Data | Retention | Mechanism |
|---|---|---|
| Brief + versions + events | 24 months after last activity | `ARCHIVED`, then anonymise |
| Attachments | 12 months after brief archive | Object delete + metadata tombstone |
| Messages | 24 months | Body redaction; envelope retained for audit |
| Assistant transcripts | 90 days | Hard delete by session |
| `audit_log` | 5 years | Archive to cold storage, then delete |
| `outbox` (DONE) | 30 days | Purge job |
| `idempotency_keys` | 24 hours | TTL purge |
| `notifications` | 180 days | Purge read rows |
| `delivery_events` | 12 months | Purge |
| `metric_snapshots` | Permanent | Aggregate only, no PII |

**Erasure flow (`erasure_requests`).** Request → verify identity → locate contacts by email
(case-insensitive) → anonymise contact (`full_name = 'Erased contact'`, email replaced with a hashed
pseudonym, phone/attributes cleared) → redact message bodies and attachment files → keep the brief
aggregate with no direct identifiers → record the action in `audit_log` → mark COMPLETED within 30 days.
Contractual retention (e.g. an active order) can lawfully delay erasure; the request records why.

**Never:** delete a `briefs` row to satisfy an erasure. It destroys the audit trail and the commercial
history. Anonymise instead.

---

## 14. Concurrency, idempotency and transactions

- **Optimistic concurrency:** `briefs.version` + `If-Match`. Autosave updates only when the version
  matches; a conflict returns the current version, never overwrites.
- **Submit:** `SELECT … FOR UPDATE` on the brief row, re-check `stage = 'DRAFT'`, validate, insert the
  version, update the brief, insert the stage event and outbox row, commit.
- **Idempotency:** `idempotency_keys(scope, key)` stores the request hash and response. A repeat returns
  the stored response. A different body with the same key is a 409.
- **Outbox:** unique `dedupe_key` per logical effect; workers use `FOR UPDATE SKIP LOCKED`, exponential
  backoff and a `DEAD` state with an alert.
- **No network calls inside a transaction.** Email, storage, scan and sync are outbox consumers.
- **Merge:** one transaction updates the survivor, repoints FKs, sets `merged_into_id`, writes
  `entity_merges` and `audit_log`. It never mutates the merged row's history.

---

## 15. Migration policy

1. Forward-only, numbered, reviewed. Never edit an applied migration.
2. **Expand → migrate → contract.** Add nullable columns and new tables first; backfill in batches;
   enforce `NOT NULL` and drop old columns in a later release.
3. Every migration is parsed in CI (`pglast`) and applied to a scratch database before staging.
4. Destructive statements (`DROP`, type changes) require an explicit `-- destructive` header and a
   verified backup timestamp.
5. Lock-sensitive operations use `SET lock_timeout = '5s'` and `CREATE INDEX CONCURRENTLY` outside
   transactions.
6. Seed data is idempotent (`ON CONFLICT DO NOTHING`) and versioned with the schema.

---

## 16. Capacity and performance

| Table | Expected rows/year | Growth control |
|---|---|---|
| `briefs` | ~2,400 (200/month) | none needed |
| `brief_versions` | ~10k | none needed |
| `stage_events` | ~30k | partition by year after 5 years |
| `activities` | ~30k | partition by month after 10M rows |
| `audit_log` | ~200k | partition by month; archive after 12 months |
| `assistant_messages` | ~50k | 90-day retention keeps it flat |
| `delivery_events` | ~20k | 12-month retention |
| `kb_chunks` | < 2k | re-embedded on change |

Hot-path indexes: desk queue `(stage, sla_due_at)`, owner-open partial, `last_activity_at desc`,
company/contact lookups, trigram search on reference/name/email. Everything else is a sequential scan
on a small table, which is correct at this scale — no premature indexing.

---

## 17. Traceability

| Requirement | Tables |
|---|---|
| FR-01 corporate site | Content files/CMS; no DB table required in v1 |
| FR-02 approved content | `kb_sources` approval metadata; content approval gate in CI |
| FR-03 categories | Category configuration + `briefs.current_requirements.category` |
| FR-04 inquiry/RFQ | `briefs`, `brief_versions`, `consents`, `messages`, `outbox` |
| FR-05 assistant | `kb_sources`, `kb_chunks`, `assistant_*` |
| FR-06 notification + review | `outbox`, `messages`, `delivery_events`, `v_desk_queue` |
| FR-07 domain/HTTPS | Deployment config, not schema |
| FR-08 SEO/analytics | `campaigns`, `metric_snapshots`, client events |
| Privacy/consent | `consents`, `erasure_requests`, retention jobs |
| CRM (CR-09) | `companies`, `contacts`, `activities`, `tasks`, `campaigns`, `pipeline_stages` |
| Audit | `audit_log`, `stage_events`, `ownership_events` |

---

## 18. Verification checklist

- [ ] `pglast` parses all migrations (CI).
- [ ] `db/tests/smoke.sql` passes on a scratch database.
- [ ] Every `brief_stage` has exactly one `brief_stage_map` row.
- [ ] Direct write to `briefs.commercial_stage` is overwritten by the trigger.
- [ ] `stage_events`, `brief_versions`, `audit_log` reject UPDATE and DELETE.
- [ ] `messages`, `ownership_events`, `delivery_events` reject DELETE; `consents` rejects UPDATE and DELETE.
- [ ] Message body edits are rejected; delivery-status updates are still allowed.
- [ ] A merge cycle (A→B, B→A) is rejected.
- [ ] Deleting a company with briefs is blocked.
- [ ] `v_desk_queue`, `v_company_360`, `v_pipeline_summary` return correct aggregates.
- [ ] Erasure rehearsal anonymises a contact without deleting the brief.
- [ ] Restore from backup into a scratch database succeeds and the smoke test passes.
