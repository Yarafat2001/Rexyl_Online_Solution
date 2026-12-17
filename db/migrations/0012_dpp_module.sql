-- Digital Product Passport (batch/lot granularity).
-- Facts are supplied and verified by staff; no sample or inferred claims are seeded.

alter type record_type add value if not exists 'DPP_PARTY';
alter type record_type add value if not exists 'DPP_FACILITY';
alter type record_type add value if not exists 'DPP_PRODUCT';
alter type record_type add value if not exists 'DPP_PASSPORT';
alter type record_type add value if not exists 'DPP_MATERIAL';
alter type record_type add value if not exists 'DPP_TRACEABILITY';
alter type record_type add value if not exists 'DPP_CERTIFICATE';
alter type record_type add value if not exists 'DPP_LIFECYCLE_EVENT';

create type dpp_verification_status as enum (
  'unknown',
  'pending_verification',
  'verified',
  'expired',
  'revoked'
);

create type dpp_party_kind as enum ('BRAND', 'SUPPLIER', 'MANUFACTURER', 'OTHER');
create type dpp_publication_status as enum ('DRAFT', 'PUBLISHED', 'REVOKED');
create type dpp_lifecycle_event_type as enum (
  'CREATED',
  'DYED',
  'SEWN',
  'QC_PASSED',
  'SHIPPED',
  'REPAIRED',
  'RECYCLED'
);

create or replace function dpp_gtin14_valid(value text)
returns boolean
language plpgsql
immutable
strict
as $$
declare
  i integer;
  weight integer := 3;
  total integer := 0;
begin
  if value !~ '^[0-9]{14}$' then
    return false;
  end if;
  for i in reverse 13..1 loop
    total := total + substring(value from i for 1)::integer * weight;
    weight := case when weight = 3 then 1 else 3 end;
  end loop;
  return ((10 - (total % 10)) % 10) = substring(value from 14 for 1)::integer;
end;
$$;

create table dpp_parties (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid references companies (id) on delete set null,
  party_kind            dpp_party_kind not null,
  name                  text not null,
  external_reference    text,
  country_code          char(2),
  verification_status   dpp_verification_status not null default 'unknown',
  created_by            uuid references staff_users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint dpp_party_name_len check (char_length(btrim(name)) between 1 and 200),
  constraint dpp_party_external_reference_len check (
    external_reference is null or char_length(btrim(external_reference)) between 1 and 200
  ),
  constraint dpp_party_country_code check (country_code is null or country_code ~ '^[A-Z]{2}$')
);

create index ix_dpp_parties_kind on dpp_parties (party_kind, name);
create index ix_dpp_parties_company on dpp_parties (company_id) where company_id is not null;

create table dpp_facilities (
  id                    uuid primary key default gen_random_uuid(),
  party_id              uuid not null references dpp_parties (id) on delete restrict,
  facility_code         text,
  name                  text not null,
  country_code          char(2),
  external_reference    text,
  verification_status   dpp_verification_status not null default 'unknown',
  created_by            uuid references staff_users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint dpp_facility_name_len check (char_length(btrim(name)) between 1 and 200),
  constraint dpp_facility_code_len check (facility_code is null or char_length(btrim(facility_code)) between 1 and 100),
  constraint dpp_facility_country_code check (country_code is null or country_code ~ '^[A-Z]{2}$')
);

create index ix_dpp_facilities_party on dpp_facilities (party_id, name);

create table dpp_products (
  id                    uuid primary key default gen_random_uuid(),
  gtin                  char(14) not null unique,
  sku                   text,
  style_code            text,
  product_name          text,
  responsible_party_id  uuid not null references dpp_parties (id) on delete restrict,
  created_by            uuid references staff_users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint dpp_product_gtin_format check (dpp_gtin14_valid(gtin)),
  constraint dpp_product_sku_len check (sku is null or char_length(btrim(sku)) between 1 and 100),
  constraint dpp_product_style_len check (style_code is null or char_length(btrim(style_code)) between 1 and 100),
  constraint dpp_product_name_len check (product_name is null or char_length(btrim(product_name)) between 1 and 200)
);

create index ix_dpp_products_responsible_party on dpp_products (responsible_party_id);

create table dpp_passports (
  id                       uuid primary key default gen_random_uuid(),
  product_id               uuid not null references dpp_products (id) on delete restrict,
  batch_lot                text not null,
  order_id                 uuid references orders (id) on delete restrict,
  brief_id                 uuid references briefs (id) on delete restrict,
  production_date          date,
  fabric_weight_gsm        numeric(8, 2),
  schema_version           text not null default 'eu-espr-textile-draft-v1',
  publication_status       dpp_publication_status not null default 'DRAFT',
  verification_status      dpp_verification_status not null default 'unknown',
  identity_status          dpp_verification_status not null default 'unknown',
  materials_status         dpp_verification_status not null default 'unknown',
  traceability_status      dpp_verification_status not null default 'unknown',
  sustainability_status    dpp_verification_status not null default 'unknown',
  use_circularity_status   dpp_verification_status not null default 'unknown',
  published_at             timestamptz,
  created_by               uuid references staff_users (id) on delete set null,
  updated_by               uuid references staff_users (id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint dpp_batch_lot_len check (char_length(btrim(batch_lot)) between 1 and 100),
  constraint dpp_schema_version_len check (char_length(btrim(schema_version)) between 1 and 100),
  constraint dpp_fabric_weight_positive check (fabric_weight_gsm is null or fabric_weight_gsm > 0),
  constraint dpp_publish_timestamp check (
    (publication_status = 'DRAFT' and published_at is null)
    or (publication_status in ('PUBLISHED', 'REVOKED') and published_at is not null)
  ),
  constraint dpp_product_batch_unique unique (product_id, batch_lot)
);

create index ix_dpp_passports_product on dpp_passports (product_id, created_at desc);
create index ix_dpp_passports_order on dpp_passports (order_id) where order_id is not null;
create index ix_dpp_passports_brief on dpp_passports (brief_id) where brief_id is not null;
create index ix_dpp_passports_public on dpp_passports (publication_status, product_id, batch_lot);

create table dpp_materials (
  id                    uuid primary key default gen_random_uuid(),
  passport_id           uuid not null references dpp_passports (id) on delete restrict,
  material_name         text not null,
  fibre_name            text not null,
  percentage            numeric(5, 2) not null,
  verification_status   dpp_verification_status not null default 'pending_verification',
  source_reference      text,
  created_by            uuid references staff_users (id) on delete set null,
  created_at            timestamptz not null default now(),
  constraint dpp_material_name_len check (char_length(btrim(material_name)) between 1 and 160),
  constraint dpp_fibre_name_len check (char_length(btrim(fibre_name)) between 1 and 160),
  constraint dpp_material_percentage check (percentage > 0 and percentage <= 100)
);

create index ix_dpp_materials_passport on dpp_materials (passport_id, created_at);

create table dpp_traceability (
  id                    uuid primary key default gen_random_uuid(),
  passport_id           uuid not null references dpp_passports (id) on delete restrict,
  tier                  smallint not null,
  stage                 text not null,
  party_id              uuid references dpp_parties (id) on delete restrict,
  facility_id           uuid references dpp_facilities (id) on delete restrict,
  country_code          char(2),
  public_visible        boolean not null default false,
  verification_status   dpp_verification_status not null default 'pending_verification',
  source_reference      text,
  created_by            uuid references staff_users (id) on delete set null,
  created_at            timestamptz not null default now(),
  constraint dpp_traceability_tier check (tier between 1 and 3),
  constraint dpp_traceability_stage check (stage in ('MATERIAL_ORIGIN', 'MANUFACTURING', 'ASSEMBLY', 'OTHER')),
  constraint dpp_traceability_subject check (party_id is not null or facility_id is not null or country_code is not null),
  constraint dpp_traceability_country_code check (country_code is null or country_code ~ '^[A-Z]{2}$')
);

create index ix_dpp_traceability_passport on dpp_traceability (passport_id, tier, created_at);

create table dpp_use_guidance (
  id                       uuid primary key default gen_random_uuid(),
  passport_id              uuid not null unique references dpp_passports (id) on delete restrict,
  care_instructions        text,
  repairability_guidance   text,
  end_of_life_instructions text,
  verification_status      dpp_verification_status not null default 'pending_verification',
  source_reference         text,
  created_by               uuid references staff_users (id) on delete set null,
  updated_by               uuid references staff_users (id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint dpp_use_guidance_has_content check (
    care_instructions is not null
    or repairability_guidance is not null
    or end_of_life_instructions is not null
  )
);

create table dpp_certificates (
  id                    uuid primary key default gen_random_uuid(),
  passport_id           uuid not null references dpp_passports (id) on delete restrict,
  party_id              uuid references dpp_parties (id) on delete restrict,
  certificate_type      text not null,
  issuer                text,
  reference             text,
  scope                 text,
  valid_from             date,
  valid_until            date,
  verification_status   dpp_verification_status not null default 'pending_verification',
  evidence_url          text,
  document_id           uuid references documents (id) on delete set null,
  sha256_hash           char(64),
  public_visible        boolean not null default false,
  created_by            uuid references staff_users (id) on delete set null,
  created_at            timestamptz not null default now(),
  constraint dpp_certificate_type_len check (char_length(btrim(certificate_type)) between 1 and 120),
  constraint dpp_certificate_date_order check (valid_from is null or valid_until is null or valid_until >= valid_from),
  constraint dpp_certificate_evidence_url check (evidence_url is null or evidence_url ~ '^https?://'),
  constraint dpp_certificate_sha256 check (sha256_hash is null or sha256_hash ~ '^[0-9a-fA-F]{64}$')
);

create index ix_dpp_certificates_passport on dpp_certificates (passport_id, created_at);

create table dpp_lifecycle_events (
  id                    uuid primary key default gen_random_uuid(),
  passport_id           uuid not null references dpp_passports (id) on delete restrict,
  event_type            dpp_lifecycle_event_type not null,
  occurred_at           timestamptz not null,
  actor_id              uuid references staff_users (id) on delete set null,
  party_id              uuid references dpp_parties (id) on delete restrict,
  facility_id           uuid references dpp_facilities (id) on delete restrict,
  details               jsonb not null default '{}'::jsonb,
  source_reference      text,
  created_at            timestamptz not null default now()
);

create index ix_dpp_lifecycle_events_passport on dpp_lifecycle_events (passport_id, occurred_at, id);

create or replace function guard_dpp_lifecycle_events_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'dpp_lifecycle_events are append-only; % is not permitted', tg_op
    using errcode = '42501';
end;
$$;

create trigger trg_dpp_lifecycle_events_append_only
  before update or delete on dpp_lifecycle_events
  for each row execute function guard_dpp_lifecycle_events_append_only();

create trigger trg_dpp_parties_updated_at
  before update on dpp_parties
  for each row execute function set_updated_at();
create trigger trg_dpp_facilities_updated_at
  before update on dpp_facilities
  for each row execute function set_updated_at();
create trigger trg_dpp_products_updated_at
  before update on dpp_products
  for each row execute function set_updated_at();
create trigger trg_dpp_passports_updated_at
  before update on dpp_passports
  for each row execute function set_updated_at();
create trigger trg_dpp_use_guidance_updated_at
  before update on dpp_use_guidance
  for each row execute function set_updated_at();
