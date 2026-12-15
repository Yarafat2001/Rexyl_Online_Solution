-- ============================================================================
-- Rexyl Sourcing Desk — 0003 · CRM core (accounts, people, campaigns, pipeline)
--
-- Ownership direction is explicit:
--   companies (account) 1──N contacts
--   companies           1──N briefs
--   contacts            1──N briefs
-- A brief always belongs to one company and one contact; the contact must
-- belong to that company when company_id is set (enforced in the intake module,
-- because contacts may exist before a company is known).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Campaigns: the acquisition channel that produced a relationship.
-- Used for source ROI, not for ad automation.
-- ---------------------------------------------------------------------------
create table campaigns (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  channel       campaign_channel not null default 'OTHER',
  status        campaign_status not null default 'PLANNED',
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  audience      text,
  owner_id      uuid references staff_users (id) on delete set null,
  budget_amount numeric(14, 2) check (budget_amount is null or budget_amount >= 0),
  currency      char(3) default 'USD' check (currency is null or currency ~ '^[A-Z]{3}$'),
  starts_on     date,
  ends_on       date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint campaign_dates check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create unique index uq_campaigns_utm
  on campaigns (utm_source, utm_medium, utm_campaign)
  where utm_campaign is not null;

-- ---------------------------------------------------------------------------
-- Companies (accounts)
-- ---------------------------------------------------------------------------
create table companies (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  legal_name     text,
  country_code   char(2) not null,
  website        text,
  -- Normalised host, e.g. "acme-retail.com". Used for dedupe and enrichment.
  domain         citext,
  industry       text,
  size_band      text,
  source         text,
  owner_id       uuid references staff_users (id) on delete set null,
  -- CRM-only extension fields validated against a versioned JSON Schema.
  attributes     jsonb not null default '{}'::jsonb,
  merged_into_id uuid references companies (id) on delete restrict,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,

  constraint company_name_len check (char_length(btrim(name)) between 2 and 200),
  constraint company_country check (country_code ~ '^[A-Z]{2}$'),
  constraint company_size_band check (
    size_band is null or size_band in ('1-10', '11-50', '51-200', '201-1000', '1000+')
  ),
  constraint company_attributes_object check (jsonb_typeof(attributes) = 'object'),
  constraint company_merge_self check (merged_into_id is null or merged_into_id <> id)
);

create unique index uq_companies_domain
  on companies (domain)
  where domain is not null and deleted_at is null and merged_into_id is null;

create index ix_companies_name_trgm on companies using gin (name gin_trgm_ops);
create index ix_companies_owner on companies (owner_id)
  where deleted_at is null and merged_into_id is null;
create index ix_companies_country on companies (country_code);

comment on column companies.merged_into_id is
  'Set when this record was merged into another. Merged rows stay for referential integrity and audit, and are excluded from all desk views.';

-- ---------------------------------------------------------------------------
-- Contacts (people)
--
-- Uniqueness is per account, not global: the same person can legitimately be a
-- contact at two buyer organisations. Global email uniqueness would force a bad
-- merge. A company-less contact (captured before the company is known) is
-- unique by email.
-- ---------------------------------------------------------------------------
create table contacts (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid references companies (id) on delete restrict,
  full_name         text not null,
  email             citext not null,
  phone             text,
  role_title        text,
  preferred_language char(2),
  timezone          text,
  email_verified_at timestamptz,
  is_primary        boolean not null default false,
  source            text,
  owner_id          uuid references staff_users (id) on delete set null,
  attributes        jsonb not null default '{}'::jsonb,
  merged_into_id    uuid references contacts (id) on delete restrict,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,

  constraint contact_name_len check (char_length(btrim(full_name)) between 2 and 200),
  constraint contact_email_format check (position('@' in email) > 1),
  constraint contact_attributes_object check (jsonb_typeof(attributes) = 'object'),
  constraint contact_merge_self check (merged_into_id is null or merged_into_id <> id),
  constraint contact_primary_requires_company check (not is_primary or company_id is not null)
);

create unique index uq_contacts_company_email
  on contacts (company_id, email)
  where company_id is not null and deleted_at is null and merged_into_id is null;

create unique index uq_contacts_orphan_email
  on contacts (email)
  where company_id is null and deleted_at is null and merged_into_id is null;

create unique index uq_contacts_primary_per_company
  on contacts (company_id)
  where is_primary and deleted_at is null and merged_into_id is null;

create index ix_contacts_email_trgm on contacts using gin (email gin_trgm_ops);
create index ix_contacts_company on contacts (company_id)
  where deleted_at is null;
create index ix_contacts_name_trgm on contacts using gin (full_name gin_trgm_ops);

comment on index uq_contacts_company_email is
  'One record per person per account. Cross-account duplicates are surfaced by v_contact_duplicates for manual review, never auto-merged.';

-- ---------------------------------------------------------------------------
-- Pipeline configuration
--
-- The brief state machine (16 stages) is the single source of operational
-- truth. The commercial pipeline is a *projection* of it: each brief stage maps
-- to exactly one commercial stage. briefs.commercial_stage is maintained by a
-- trigger (0008) and must never be written by hand.
-- ---------------------------------------------------------------------------
create table pipeline_stages (
  code              text primary key,
  label             text not null,
  sort_order        smallint not null,
  probability       smallint not null default 0,
  is_won            boolean not null default false,
  is_lost           boolean not null default false,
  -- Included in the kanban board and weighted forecast.
  is_pipeline_active boolean not null default true,
  description       text,

  constraint pipeline_probability_range check (probability between 0 and 100),
  constraint pipeline_won_lost_exclusive check (not (is_won and is_lost)),
  constraint pipeline_code_format check (code ~ '^[A-Z][A-Z0-9_]{1,31}$')
);

create unique index uq_pipeline_sort on pipeline_stages (sort_order);

create table brief_stage_map (
  brief_stage     brief_stage primary key,
  commercial_code text not null references pipeline_stages (code) on delete restrict,
  notes           text
);

comment on table brief_stage_map is
  'Every brief stage must map to one commercial stage. Seeded in 0009; completeness is asserted by tests.';

-- ---------------------------------------------------------------------------
-- Tags: lightweight segmentation shared across records.
-- ---------------------------------------------------------------------------
create table tags (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  color       text not null default 'slate',
  description text,
  created_by  uuid references staff_users (id) on delete set null,
  created_at  timestamptz not null default now(),

  constraint tag_name_len check (char_length(btrim(name)) between 2 and 40),
  constraint tag_color_format check (color ~ '^[a-z]{3,20}$')
);

create unique index uq_tags_name on tags (lower(name));

-- ---------------------------------------------------------------------------
-- Merges: an explicit, audited operation. No silent de-duplication.
-- Polymorphic by design because companies and contacts share the workflow.
-- ---------------------------------------------------------------------------
create table entity_merges (
  id              uuid primary key default gen_random_uuid(),
  entity          merge_entity not null,
  survivor_id     uuid not null,
  merged_id       uuid not null,
  field_decisions jsonb not null default '{}'::jsonb,
  performed_by    uuid references staff_users (id) on delete set null,
  created_at      timestamptz not null default now(),

  constraint merge_distinct_records check (survivor_id <> merged_id),
  constraint merge_decisions_object check (jsonb_typeof(field_decisions) = 'object')
);

create index ix_entity_merges_survivor on entity_merges (entity, survivor_id);
create index ix_entity_merges_merged on entity_merges (entity, merged_id);

-- ---------------------------------------------------------------------------
-- Saved views: server-persisted filters so the desk behaves the same on any
-- device. Filters are validated against a versioned schema before storage.
-- ---------------------------------------------------------------------------
create table saved_views (
  id            uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references staff_users (id) on delete cascade,
  name          text not null,
  entity        record_type not null default 'BRIEF',
  filters       jsonb not null default '{}'::jsonb,
  sort          jsonb not null default '[]'::jsonb,
  columns       jsonb not null default '[]'::jsonb,
  is_shared     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint saved_view_filters_object check (jsonb_typeof(filters) = 'object'),
  constraint saved_view_sort_array check (jsonb_typeof(sort) = 'array'),
  constraint saved_view_columns_array check (jsonb_typeof(columns) = 'array')
);

create unique index uq_saved_views_user_name
  on saved_views (staff_user_id, lower(name));
