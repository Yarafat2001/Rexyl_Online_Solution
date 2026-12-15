-- ============================================================================
-- Rexyl Sourcing Desk — 0007 · Platform tables
-- Outbox, idempotency, audit, integrations, calendars/SLAs, templates,
-- delivery evidence, erasure requests and reporting snapshots.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Transactional outbox. Every external effect (email, scan, sync) is queued in
-- the same transaction as the state change, then processed by one worker.
-- ---------------------------------------------------------------------------
create table outbox (
  id             uuid primary key default gen_random_uuid(),
  event_type     text not null,
  aggregate_type record_type,
  aggregate_id   uuid,
  payload        jsonb not null default '{}'::jsonb,
  dedupe_key     text not null,
  status         outbox_status not null default 'PENDING',
  attempts       smallint not null default 0,
  max_attempts   smallint not null default 5,
  run_at         timestamptz not null default now(),
  locked_at      timestamptz,
  locked_by      text,
  last_error     text,
  processed_at   timestamptz,
  created_at     timestamptz not null default now(),

  constraint outbox_attempts_range check (attempts >= 0 and max_attempts between 1 and 20),
  constraint outbox_payload_object check (jsonb_typeof(payload) = 'object')
);

create unique index uq_outbox_dedupe on outbox (dedupe_key);
create index ix_outbox_ready on outbox (run_at)
  where status in ('PENDING', 'FAILED');
create index ix_outbox_dead on outbox (created_at)
  where status = 'DEAD';

comment on table outbox is
  'At-least-once delivery with a dedupe_key per logical effect. Consumers must be idempotent.';

-- ---------------------------------------------------------------------------
-- Idempotency keys for unsafe buyer/admin requests (submit, messages, merge).
-- ---------------------------------------------------------------------------
create table idempotency_keys (
  scope           text not null,
  key             text not null,
  request_hash    text not null,
  response_status smallint,
  response_body   jsonb,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default (now() + interval '24 hours'),

  primary key (scope, key),
  constraint idempotency_expiry check (expires_at > created_at)
);

create index ix_idempotency_expiry on idempotency_keys (expires_at);

-- ---------------------------------------------------------------------------
-- Audit log. Append-only, enforced by trigger in 0008.
-- bigint identity because audit volume exceeds uuid comfort for scans.
-- ---------------------------------------------------------------------------
create table audit_log (
  id          bigint generated always as identity primary key,
  actor_type  actor_type not null,
  actor_id    uuid,
  action      text not null,
  entity_type record_type not null,
  entity_id   uuid,
  before      jsonb,
  after       jsonb,
  request_id  text,
  ip_hash     text,
  user_agent  text,
  created_at  timestamptz not null default now(),

  constraint audit_action_format check (action ~ '^[a-z][a-z0-9_.]{2,60}$')
);

create index ix_audit_entity on audit_log (entity_type, entity_id, created_at desc);
create index ix_audit_actor on audit_log (actor_id, created_at desc);
create index ix_audit_created on audit_log (created_at desc);

comment on table audit_log is
  'Who did what, to which record, before and after. Never stores full message bodies or file contents.';

-- ---------------------------------------------------------------------------
-- Integrations and external references.
-- One row per provider connection; secrets live in the secret manager, only a
-- reference is stored here. external_refs makes a future two-way CRM sync safe.
-- ---------------------------------------------------------------------------
create table integrations (
  id            uuid primary key default gen_random_uuid(),
  kind          integration_kind not null,
  provider      text not null,
  display_name  text,
  config        jsonb not null default '{}'::jsonb,
  secret_ref    text,
  status        integration_status not null default 'DISABLED',
  last_sync_at  timestamptz,
  last_error    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint integration_config_object check (jsonb_typeof(config) = 'object'),
  constraint integration_provider_format check (provider ~ '^[a-z0-9][a-z0-9_-]{1,40}$')
);

create unique index uq_integrations_kind_provider
  on integrations (kind, provider);

create table external_refs (
  id          uuid primary key default gen_random_uuid(),
  integration_id uuid not null references integrations (id) on delete cascade,
  entity_type record_type not null,
  entity_id   uuid not null,
  external_id text not null,
  synced_at   timestamptz not null default now(),

  constraint external_ref_unique_entity unique (integration_id, entity_type, entity_id),
  constraint external_ref_unique_external unique (integration_id, external_id)
);

create index ix_external_refs_entity on external_refs (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- Business calendars and SLA policies.
-- Response commitments are configuration, not hard-coded constants.
-- ---------------------------------------------------------------------------
create table business_calendars (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  timezone   text not null default 'Asia/Dhaka',
  -- 0 = Sunday … 6 = Saturday. Bangladesh operating week is Sunday–Thursday.
  workdays   smallint[] not null default '{0,1,2,3,4}',
  day_start  time not null default '09:00',
  day_end    time not null default '18:00',
  holidays   date[] not null default '{}',
  created_at timestamptz not null default now(),

  constraint calendar_workdays_valid check (workdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  constraint calendar_hours_valid check (day_end > day_start)
);

create table sla_policies (
  id               uuid primary key default gen_random_uuid(),
  stage            brief_stage not null,
  calendar_id      uuid not null references business_calendars (id) on delete restrict,
  target_hours     numeric(6, 2) not null,
  warn_at_percent  smallint not null default 80,
  version          integer not null default 1,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),

  constraint sla_target_positive check (target_hours > 0 and target_hours <= 720),
  constraint sla_warn_range check (warn_at_percent between 10 and 99)
);

create unique index uq_sla_active_stage
  on sla_policies (stage)
  where is_active;

-- ---------------------------------------------------------------------------
-- Versioned outbound templates (doc 03 §6). Editing creates a new version.
-- ---------------------------------------------------------------------------
create table message_templates (
  id           uuid primary key default gen_random_uuid(),
  key          text not null,
  locale       text not null default 'en',
  version      integer not null default 1,
  channel      message_channel not null default 'EMAIL',
  subject      text,
  body_md      text not null,
  status       template_status not null default 'DRAFT',
  approved_by  uuid references staff_users (id) on delete set null,
  approved_on  date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint template_key_format check (key ~ '^[a-z][a-z0-9_-]{1,40}$'),
  constraint template_body_len check (char_length(body_md) between 10 and 20000),
  constraint template_approved_requires_approver check (
    status <> 'APPROVED' or (approved_by is not null and approved_on is not null)
  )
);

create unique index uq_templates_key_locale_version
  on message_templates (key, locale, version);
create unique index uq_templates_active
  on message_templates (key, locale)
  where status = 'APPROVED';

-- ---------------------------------------------------------------------------
-- Delivery evidence from the email provider webhook.
-- ---------------------------------------------------------------------------
create table delivery_events (
  id                uuid primary key default gen_random_uuid(),
  message_id        uuid not null references messages (id) on delete cascade,
  provider_event_id text not null,
  status            delivery_status not null,
  detail            jsonb not null default '{}'::jsonb,
  occurred_at       timestamptz not null default now(),

  constraint delivery_detail_object check (jsonb_typeof(detail) = 'object')
);

create unique index uq_delivery_provider_event on delivery_events (provider_event_id);
create index ix_delivery_message on delivery_events (message_id, occurred_at desc);

-- ---------------------------------------------------------------------------
-- GDPR/erasure requests. A request is a workflow, not a DELETE statement.
-- ---------------------------------------------------------------------------
create table erasure_requests (
  id             uuid primary key default gen_random_uuid(),
  subject_email  citext not null,
  contact_id     uuid references contacts (id) on delete set null,
  status         erasure_status not null default 'RECEIVED',
  reason         text,
  requested_at   timestamptz not null default now(),
  due_at         timestamptz not null default (now() + interval '30 days'),
  completed_at   timestamptz,
  handled_by     uuid references staff_users (id) on delete set null,
  notes          text,

  constraint erasure_completion_consistency check (
    (status = 'COMPLETED' and completed_at is not null)
    or (status <> 'COMPLETED' and completed_at is null)
  )
);

create index ix_erasure_open on erasure_requests (status, due_at)
  where status in ('RECEIVED', 'IN_PROGRESS');

-- ---------------------------------------------------------------------------
-- Daily reporting snapshots so dashboards never run full-table scans.
-- ---------------------------------------------------------------------------
create table metric_snapshots (
  id          bigint generated always as identity primary key,
  metric      text not null,
  dimension   jsonb not null default '{}'::jsonb,
  bucket_date date not null,
  value       numeric(16, 4) not null,
  created_at  timestamptz not null default now(),

  constraint metric_dimension_object check (jsonb_typeof(dimension) = 'object'),
  constraint metric_unique unique (metric, dimension, bucket_date)
);

create index ix_metric_snapshots_lookup on metric_snapshots (metric, bucket_date desc);
