-- ============================================================================
-- Rexyl Sourcing Desk — 0004 · Briefs (the deal record) and its satellites
--
-- A brief is simultaneously:
--   • the buyer's structured requirement  (intake aggregate)
--   • the CRM opportunity/deal            (owner, value, pipeline stage)
--   • the audit subject                   (versions, events, messages, consent)
-- There is exactly one brief object. CRM does not duplicate it.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Human-readable reference: RX-<year>-<6 digits>
-- Sequence is global and monotonic; the year reflects creation in Dhaka time.
-- ---------------------------------------------------------------------------
create sequence brief_reference_seq start 1000;

create or replace function next_brief_reference()
returns text
language plpgsql
as $$
begin
  return 'RX-'
      || to_char(now() at time zone 'Asia/Dhaka', 'YYYY')
      || '-'
      || lpad(nextval('brief_reference_seq')::text, 6, '0');
end;
$$;

comment on function next_brief_reference() is
  'Immutable, human-quotable brief reference. Never reused, never recycled.';

-- ---------------------------------------------------------------------------
-- Decline / loss reasons: a managed list, not free text, so reporting works.
-- ---------------------------------------------------------------------------
create table decline_reasons (
  code        text primary key,
  label       text not null,
  category    text not null,
  is_active   boolean not null default true,
  sort_order  smallint not null default 100,

  constraint decline_code_format check (code ~ '^[A-Z][A-Z0-9_]{1,40}$'),
  constraint decline_category_known check (
    category in ('CAPABILITY', 'QUANTITY', 'MARKET', 'TIMING', 'COMPLIANCE', 'COMMERCIAL', 'BUYER', 'OTHER')
  )
);

-- ---------------------------------------------------------------------------
-- Briefs (deal record)
-- ---------------------------------------------------------------------------
create table briefs (
  id                   uuid primary key default gen_random_uuid(),
  reference            text not null unique default next_brief_reference(),
  company_id           uuid references companies (id) on delete restrict,
  contact_id           uuid references contacts (id) on delete restrict,
  owner_id             uuid references staff_users (id) on delete set null,
  campaign_id          uuid references campaigns (id) on delete set null,

  -- Operational truth (state machine in spec/domain/stages.ts)
  stage                brief_stage not null default 'DRAFT',
  -- Derived projection (trigger in 0008). Never written by application code.
  commercial_stage     text not null default 'NEW' references pipeline_stages (code),
  stage_entered_at     timestamptz not null default now(),

  completeness_score   smallint not null default 0,
  current_requirements jsonb not null default '{}'::jsonb,
  version              integer not null default 0,

  source               text,
  priority             record_priority not null default 'NORMAL',

  -- Internal forecast only. Must never be rendered to a buyer or used as a quote.
  estimated_value      numeric(14, 2),
  currency             char(3) not null default 'USD',

  decline_reason       text references decline_reasons (code) on delete restrict,
  lost_note            text,

  first_response_at    timestamptz,
  last_contacted_at    timestamptz,
  next_action_at       timestamptz,
  submitted_at         timestamptz,
  sla_due_at           timestamptz,
  closed_at            timestamptz,
  last_activity_at     timestamptz not null default now(),

  attributes           jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,

  constraint brief_score_range check (completeness_score between 0 and 100),
  constraint brief_version_non_negative check (version >= 0),
  constraint brief_value_non_negative check (estimated_value is null or estimated_value >= 0),
  constraint brief_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint brief_requirements_object check (jsonb_typeof(current_requirements) = 'object'),
  constraint brief_attributes_object check (jsonb_typeof(attributes) = 'object'),
  -- Once a brief leaves DRAFT it must have both parties. Drafts may be partial.
  constraint brief_parties_required check (
    stage = 'DRAFT' or (company_id is not null and contact_id is not null)
  ),
  constraint brief_decline_reason_required check (
    stage not in ('DECLINED') or decline_reason is not null
  ),
  constraint brief_declined_not_qualified check (
    not (stage = 'DECLINED' and commercial_stage in ('QUALIFIED', 'WON'))
  )
);

create index ix_briefs_stage_sla on briefs (stage, sla_due_at)
  where deleted_at is null;
create index ix_briefs_owner_open on briefs (owner_id, priority, next_action_at)
  where deleted_at is null and stage not in ('ARCHIVED', 'COMPLETED', 'DECLINED', 'WITHDRAWN', 'SPAM_REJECTED');
create index ix_briefs_company on briefs (company_id);
create index ix_briefs_contact on briefs (contact_id);
create index ix_briefs_campaign on briefs (campaign_id)
  where campaign_id is not null;
create index ix_briefs_commercial on briefs (commercial_stage)
  where deleted_at is null;
create index ix_briefs_activity on briefs (last_activity_at desc);
create index ix_briefs_reference_trgm on briefs using gin (reference gin_trgm_ops);
-- Desk search across the payload (category, country, quantity band, …).
create index ix_briefs_requirements_gin on briefs using gin (current_requirements jsonb_path_ops);

comment on column briefs.commercial_stage is
  'Derived from stage via brief_stage_map by trigger. Do not write directly; it is a reporting projection of the state machine.';
comment on column briefs.estimated_value is
  'Internal forecast only. Excluded from every buyer-facing surface and from all outbound messages.';

-- ---------------------------------------------------------------------------
-- Immutable requirement snapshots. Insert-only.
-- ---------------------------------------------------------------------------
create table brief_versions (
  id             uuid primary key default gen_random_uuid(),
  brief_id       uuid not null references briefs (id) on delete restrict,
  version        integer not null,
  payload        jsonb not null,
  completeness   smallint not null default 0,
  created_by     uuid,
  created_by_type actor_type not null default 'STAFF',
  change_reason  text,
  created_at     timestamptz not null default now(),

  constraint brief_version_unique unique (brief_id, version),
  constraint brief_version_positive check (version >= 1),
  constraint brief_version_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint brief_version_completeness check (completeness between 0 and 100)
);

create index ix_brief_versions_brief on brief_versions (brief_id, version desc);

-- ---------------------------------------------------------------------------
-- Stage transitions. Append-only.
-- ---------------------------------------------------------------------------
create table stage_events (
  id            uuid primary key default gen_random_uuid(),
  brief_id      uuid not null references briefs (id) on delete restrict,
  from_stage    brief_stage,
  to_stage      brief_stage not null,
  actor_type    actor_type not null,
  actor_id      uuid,
  reason        text,
  metadata      jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),

  constraint stage_event_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint stage_event_moves check (from_stage is null or from_stage <> to_stage)
);

create index ix_stage_events_brief on stage_events (brief_id, created_at desc);
create index ix_stage_events_stage on stage_events (to_stage, created_at desc);

-- ---------------------------------------------------------------------------
-- Correspondence on a brief (email / portal / phone note).
-- Delivery state is mutable; content is not deleted.
-- ---------------------------------------------------------------------------
create table messages (
  id                  uuid primary key default gen_random_uuid(),
  brief_id            uuid not null references briefs (id) on delete restrict,
  direction           activity_direction not null,
  channel             message_channel not null default 'EMAIL',
  author_type         message_author not null,
  author_id           uuid,
  subject             text,
  body_text           text not null,
  body_html           text,
  template_key        text,
  template_version    integer,
  provider_message_id text,
  in_reply_to_id      uuid references messages (id) on delete set null,
  delivery_status     delivery_status not null default 'QUEUED',
  sent_at             timestamptz,
  created_at          timestamptz not null default now(),

  constraint message_body_len check (char_length(body_text) between 1 and 20000)
);

create index ix_messages_brief on messages (brief_id, created_at desc);
create index ix_messages_provider on messages (provider_message_id)
  where provider_message_id is not null;
create index ix_messages_undelivered on messages (delivery_status)
  where delivery_status in ('QUEUED', 'FAILED');

-- ---------------------------------------------------------------------------
-- Attachments (private object storage; the DB stores metadata only).
-- ---------------------------------------------------------------------------
create table attachments (
  id           uuid primary key default gen_random_uuid(),
  brief_id     uuid not null references briefs (id) on delete restrict,
  storage_key  text not null,
  filename     text not null,
  mime         text not null,
  size_bytes   bigint not null,
  checksum     text,
  scan_status  scan_status not null default 'PENDING',
  scanned_at   timestamptz,
  uploaded_by  uuid,
  created_at   timestamptz not null default now(),

  constraint attachment_size_positive check (size_bytes > 0 and size_bytes <= 15728640),
  constraint attachment_filename_len check (char_length(filename) between 1 and 255)
);

create unique index uq_attachments_storage_key on attachments (storage_key);
create index ix_attachments_brief on attachments (brief_id, created_at desc);
create index ix_attachments_scan on attachments (scan_status)
  where scan_status = 'PENDING';

-- ---------------------------------------------------------------------------
-- Consent: versioned text, never overwritten. Withdrawal is a new row.
-- ---------------------------------------------------------------------------
create table consents (
  id           uuid primary key default gen_random_uuid(),
  brief_id     uuid not null references briefs (id) on delete restrict,
  consent_type consent_type not null,
  text_version text not null,
  granted      boolean not null,
  granted_at   timestamptz not null default now(),
  ip_hash      text,
  user_agent   text,

  constraint consent_version_len check (char_length(text_version) between 1 and 40)
);

create unique index uq_consents_brief_type_version
  on consents (brief_id, consent_type, text_version);

-- ---------------------------------------------------------------------------
-- Ownership history: who owned the brief, when, and why it changed.
-- ---------------------------------------------------------------------------
create table ownership_events (
  id            uuid primary key default gen_random_uuid(),
  brief_id      uuid not null references briefs (id) on delete restrict,
  from_owner_id uuid references staff_users (id) on delete set null,
  to_owner_id   uuid references staff_users (id) on delete set null,
  actor_id      uuid references staff_users (id) on delete set null,
  reason        text,
  created_at    timestamptz not null default now(),

  constraint ownership_reason_len check (reason is null or char_length(reason) <= 500)
);

create index ix_ownership_brief on ownership_events (brief_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Tag junctions. Cascade only here: removing a tag link is safe and reversible.
-- ---------------------------------------------------------------------------
create table brief_tags (
  brief_id   uuid not null references briefs (id) on delete cascade,
  tag_id     uuid not null references tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (brief_id, tag_id)
);

create table company_tags (
  company_id uuid not null references companies (id) on delete cascade,
  tag_id     uuid not null references tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (company_id, tag_id)
);

create table contact_tags (
  contact_id uuid not null references contacts (id) on delete cascade,
  tag_id     uuid not null references tags (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (contact_id, tag_id)
);

create index ix_brief_tags_tag on brief_tags (tag_id);
create index ix_company_tags_tag on company_tags (tag_id);
create index ix_contact_tags_tag on contact_tags (tag_id);
