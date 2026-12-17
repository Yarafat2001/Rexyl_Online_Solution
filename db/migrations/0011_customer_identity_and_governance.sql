-- ============================================================================
-- Rexyl Sourcing Desk — 0011 · Customer identity, staff governance and
-- commercial records (quotations, orders, invoices, documents)
--
-- NOTE: PostgreSQL will not allow enum values added by ALTER TYPE to be used
-- in the same transaction. This migration therefore only adds the labels and
-- creates tables; application code starts using the new labels after commit.
-- ============================================================================

alter type record_type add value if not exists 'STAFF';
alter type record_type add value if not exists 'CUSTOMER';
alter type record_type add value if not exists 'INVITATION';
alter type record_type add value if not exists 'QUOTATION';
alter type record_type add value if not exists 'ORDER';
alter type record_type add value if not exists 'INVOICE';
alter type record_type add value if not exists 'PAYMENT';
alter type record_type add value if not exists 'DOCUMENT';
alter type record_type add value if not exists 'BOOTSTRAP';

-- ---------------------------------------------------------------------------
-- One-time first Super Admin bootstrap marker.
-- ---------------------------------------------------------------------------
create table platform_bootstrap (
  id                 text primary key default 'first_super_admin',
  completed_at       timestamptz,
  completed_by_email citext,
  super_admin_id     uuid references staff_users (id) on delete set null,
  metadata           jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now(),

  constraint bootstrap_singleton check (id = 'first_super_admin'),
  constraint bootstrap_metadata_object check (jsonb_typeof(metadata) = 'object')
);

insert into platform_bootstrap (id) values ('first_super_admin') on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Invitation-only staff onboarding. The raw token is never stored.
-- ---------------------------------------------------------------------------
create table staff_invitations (
  id            uuid primary key default gen_random_uuid(),
  email         citext not null,
  full_name     text not null,
  role          staff_role not null,
  invited_by    uuid references staff_users (id) on delete set null,
  token_hash    text not null,
  expires_at    timestamptz not null,
  accepted_at   timestamptz,
  accepted_by   uuid references staff_users (id) on delete set null,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now(),

  constraint staff_invite_email_format check (position('@' in email) > 1),
  constraint staff_invite_name_len check (char_length(btrim(full_name)) between 2 and 120),
  constraint staff_invite_expiry check (expires_at > created_at)
);

create unique index uq_staff_invitations_token on staff_invitations (token_hash);
create index ix_staff_invitations_email on staff_invitations (email, created_at desc);

-- ---------------------------------------------------------------------------
-- Customer identity, company membership, magic-link tokens and sessions.
-- Deliberately separate from staff tables and cookie audience.
-- ---------------------------------------------------------------------------
create type customer_role as enum ('COMPANY_ADMIN', 'MEMBER');

create table customer_users (
  id                uuid primary key default gen_random_uuid(),
  email             citext not null,
  full_name         text not null,
  phone             text,
  password_hash     text,
  is_active         boolean not null default true,
  email_verified_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint customer_email_format check (position('@' in email) > 1),
  constraint customer_name_len check (char_length(btrim(full_name)) between 2 and 200),
  constraint customer_password_hash_format check (
    password_hash is null
    or (
      password_hash ~ '^scrypt\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$'
      and char_length(password_hash) between 40 and 400
    )
  )
);

create unique index uq_customer_users_email on customer_users (email);

create table customer_company_memberships (
  id               uuid primary key default gen_random_uuid(),
  customer_user_id uuid not null references customer_users (id) on delete cascade,
  company_id       uuid not null references companies (id) on delete restrict,
  role             customer_role not null default 'MEMBER',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint customer_membership_unique unique (customer_user_id, company_id)
);

create index ix_customer_memberships_company on customer_company_memberships (company_id)
  where is_active;
create index ix_customer_memberships_user on customer_company_memberships (customer_user_id)
  where is_active;

create table customer_login_tokens (
  id               uuid primary key default gen_random_uuid(),
  customer_user_id uuid not null references customer_users (id) on delete cascade,
  token_hash       text not null,
  purpose          text not null,
  expires_at       timestamptz not null,
  used_at          timestamptz,
  ip_hash          text,
  created_at       timestamptz not null default now(),

  constraint customer_token_purpose check (purpose in ('LOGIN', 'VERIFY_EMAIL')),
  constraint customer_token_expiry check (expires_at > created_at)
);

create unique index uq_customer_login_tokens_hash on customer_login_tokens (token_hash);
create index ix_customer_login_tokens_user on customer_login_tokens (customer_user_id, purpose, created_at desc);

create table customer_sessions (
  id               uuid primary key default gen_random_uuid(),
  customer_user_id uuid not null references customer_users (id) on delete cascade,
  token_hash       text not null,
  ip_hash          text,
  user_agent       text,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null,
  revoked_at       timestamptz,

  constraint customer_session_expiry check (expires_at > created_at)
);

create unique index uq_customer_sessions_token on customer_sessions (token_hash);
create index ix_customer_sessions_user_live
  on customer_sessions (customer_user_id, expires_at desc)
  where revoked_at is null;

-- ---------------------------------------------------------------------------
-- Customer-facing quotations. Approved revisions are append-only/immutable.
-- Internal costs and supplier quotations are intentionally NOT stored here.
-- ---------------------------------------------------------------------------
create table quotations (
  id               uuid primary key default gen_random_uuid(),
  quotation_number text not null,
  brief_id         uuid not null references briefs (id) on delete restrict,
  company_id       uuid not null references companies (id) on delete restrict,
  currency         char(3) not null default 'USD',
  current_revision integer not null default 1,
  status           text not null default 'ISSUED',
  created_by       uuid references staff_users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint quotation_number_unique unique (quotation_number),
  constraint quotation_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint quotation_revision_positive check (current_revision >= 1),
  constraint quotation_status_known check (status in ('DRAFT', 'ISSUED', 'APPROVED', 'REJECTED', 'SUPERSEDED'))
);

create index ix_quotations_company on quotations (company_id, created_at desc);
create index ix_quotations_brief on quotations (brief_id, created_at desc);

create table quotation_revisions (
  id                          uuid primary key default gen_random_uuid(),
  quotation_id                uuid not null references quotations (id) on delete restrict,
  revision                    integer not null,
  status                      text not null default 'ISSUED',
  currency                    char(3) not null default 'USD',
  content                     jsonb not null,
  created_by                  uuid references staff_users (id) on delete set null,
  created_at                  timestamptz not null default now(),
  approved_by_customer_user_id uuid references customer_users (id) on delete set null,
  approved_at                 timestamptz,
  approval_terms_ref          text,
  rejection_reason            text,

  constraint quotation_revision_unique unique (quotation_id, revision),
  constraint quotation_revision_positive check (revision >= 1),
  constraint quotation_revision_currency check (currency ~ '^[A-Z]{3}$'),
  constraint quotation_revision_content_object check (jsonb_typeof(content) = 'object'),
  constraint quotation_revision_status_known check (status in ('DRAFT', 'ISSUED', 'APPROVED', 'REJECTED', 'SUPERSEDED')),
  constraint quotation_approval_consistency check (
    (status <> 'APPROVED') or (approved_by_customer_user_id is not null and approved_at is not null)
  )
);

create index ix_quotation_revisions_quote on quotation_revisions (quotation_id, revision desc);

create or replace function guard_quotation_revision()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'quotation revisions are never deleted' using errcode = '42501';
  end if;
  if old.status = 'APPROVED' then
    raise exception 'an approved quotation revision is immutable; create a new revision' using errcode = '42501';
  end if;
  if new.quotation_id is distinct from old.quotation_id
     or new.revision is distinct from old.revision
     or new.currency is distinct from old.currency
     or new.content is distinct from old.content
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'quotation revision commercial content is immutable; create a new revision' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_quotation_revisions_guard
  before update or delete on quotation_revisions
  for each row execute function guard_quotation_revision();

-- ---------------------------------------------------------------------------
-- Orders, invoices, append-only payment records.
-- ---------------------------------------------------------------------------
create table orders (
  id                     uuid primary key default gen_random_uuid(),
  order_number           text not null,
  company_id             uuid not null references companies (id) on delete restrict,
  brief_id               uuid references briefs (id) on delete restrict,
  quotation_id           uuid references quotations (id) on delete restrict,
  quotation_revision_id  uuid references quotation_revisions (id) on delete restrict,
  status                 text not null default 'CONFIRMED',
  production_stage       text not null default 'Not started',
  sample_status          text not null default 'Pending',
  inspection_status      text not null default 'Not scheduled',
  shipment_status        text not null default 'Not shipped',
  carrier                text,
  tracking_number        text,
  estimated_delivery     date,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint order_number_unique unique (order_number),
  constraint order_status_known check (status in ('CONFIRMED', 'IN_PRODUCTION', 'INSPECTION', 'SHIPPED', 'DELIVERED', 'CANCELLED'))
);

create index ix_orders_company on orders (company_id, created_at desc);

create table invoices (
  id                 uuid primary key default gen_random_uuid(),
  invoice_number     text not null,
  company_id         uuid not null references companies (id) on delete restrict,
  order_id           uuid references orders (id) on delete restrict,
  brief_id           uuid references briefs (id) on delete restrict,
  currency           char(3) not null default 'USD',
  amount             numeric(14, 2) not null,
  status             text not null default 'ISSUED',
  due_date           date,
  issued_at          timestamptz not null default now(),
  paid_at            timestamptz,
  payment_reference  text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint invoice_number_unique unique (invoice_number),
  constraint invoice_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint invoice_amount_positive check (amount > 0),
  constraint invoice_status_known check (status in ('ISSUED', 'PAID', 'VOID'))
);

create index ix_invoices_company on invoices (company_id, issued_at desc);

create table payments (
  id                     uuid primary key default gen_random_uuid(),
  invoice_id             uuid not null references invoices (id) on delete restrict,
  amount                 numeric(14, 2) not null,
  currency               char(3) not null default 'USD',
  method                 text not null,
  reference              text not null,
  recorded_by_staff_id   uuid references staff_users (id) on delete set null,
  recorded_at            timestamptz not null default now(),
  note                   text,

  constraint payment_amount_positive check (amount > 0),
  constraint payment_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint payment_method_len check (char_length(btrim(method)) between 2 and 60),
  constraint payment_reference_len check (char_length(btrim(reference)) between 2 and 160)
);

create index ix_payments_invoice on payments (invoice_id, recorded_at desc);

create or replace function guard_payment_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'payments are append-only; % is not permitted', tg_op
    using errcode = '42501';
end;
$$;

create trigger trg_payments_append_only
  before update or delete on payments
  for each row execute function guard_payment_append_only();

create trigger trg_invoices_no_delete
  before delete on invoices
  for each row execute function reject_delete();

-- ---------------------------------------------------------------------------
-- Documents. Storage keys are private; access is always authorized via the
-- related business record and company membership.
-- ---------------------------------------------------------------------------
create table documents (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references companies (id) on delete restrict,
  brief_id              uuid references briefs (id) on delete restrict,
  order_id              uuid references orders (id) on delete restrict,
  quotation_revision_id uuid references quotation_revisions (id) on delete restrict,
  invoice_id            uuid references invoices (id) on delete restrict,
  title                 text not null,
  filename              text not null,
  mime                  text not null,
  size_bytes            bigint not null,
  storage_key           text not null,
  content_text          text,
  customer_visible      boolean not null default false,
  uploaded_by_type      text not null default 'STAFF',
  uploaded_by_id        uuid,
  created_at            timestamptz not null default now(),

  constraint document_title_len check (char_length(btrim(title)) between 1 and 200),
  constraint document_filename_len check (char_length(filename) between 1 and 255),
  constraint document_size_positive check (size_bytes > 0 and size_bytes <= 15728640),
  constraint document_uploader_type check (uploaded_by_type in ('STAFF', 'CUSTOMER', 'SYSTEM')),
  constraint document_business_link check (
    brief_id is not null or order_id is not null or quotation_revision_id is not null or invoice_id is not null
  )
);

create unique index uq_documents_storage_key on documents (storage_key);
create index ix_documents_company on documents (company_id, created_at desc);
create index ix_documents_brief on documents (brief_id) where brief_id is not null;

create trigger trg_customer_users_updated_at
  before update on customer_users
  for each row execute function set_updated_at();
create trigger trg_customer_memberships_updated_at
  before update on customer_company_memberships
  for each row execute function set_updated_at();
create trigger trg_quotations_updated_at
  before update on quotations
  for each row execute function set_updated_at();
create trigger trg_orders_updated_at
  before update on orders
  for each row execute function set_updated_at();
create trigger trg_invoices_updated_at
  before update on invoices
  for each row execute function set_updated_at();
