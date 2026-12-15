-- ============================================================================
-- Rexyl Sourcing Desk — 0002 · Desk identity and sessions
-- The CRM is internal-only. Buyers never get an account (ADR-02).
-- ============================================================================

create table staff_users (
  id                    uuid primary key default gen_random_uuid(),
  email                 citext not null,
  full_name             text not null,
  role                  staff_role not null default 'COORDINATOR',
  is_active             boolean not null default true,
  mfa_enabled           boolean not null default false,
  -- TOTP secret, encrypted by the application (KMS/envelope), never plaintext.
  mfa_secret_encrypted  text,
  last_login_at         timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,

  constraint staff_email_format check (position('@' in email) > 1),
  constraint staff_full_name_len check (char_length(btrim(full_name)) between 2 and 120),
  constraint staff_mfa_secret_required check (not mfa_enabled or mfa_secret_encrypted is not null)
);

create unique index uq_staff_users_email
  on staff_users (email)
  where deleted_at is null;

create index ix_staff_users_active_role
  on staff_users (is_active, role)
  where deleted_at is null;

comment on table staff_users is
  'Internal desk users only. Role is a closed enum; permissions are resolved in code and documented in docs/10 §8.';

-- ---------------------------------------------------------------------------
-- Sessions: opaque bearer cookie + server-side revocation.
-- token_hash stores SHA-256 of the session token, never the token itself.
-- ---------------------------------------------------------------------------
create table staff_sessions (
  id            uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references staff_users (id) on delete cascade,
  token_hash    text not null,
  ip_hash       text,
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null,
  revoked_at    timestamptz,

  constraint staff_session_expiry check (expires_at > created_at)
);

create unique index uq_staff_sessions_token on staff_sessions (token_hash);
create index ix_staff_sessions_user_live
  on staff_sessions (staff_user_id, expires_at desc)
  where revoked_at is null;

-- ---------------------------------------------------------------------------
-- MFA recovery codes: one row per unused code, hashed at rest.
-- ---------------------------------------------------------------------------
create table staff_recovery_codes (
  id            uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references staff_users (id) on delete cascade,
  code_hash     text not null,
  created_at    timestamptz not null default now(),
  used_at       timestamptz
);

create unique index uq_staff_recovery_hash on staff_recovery_codes (code_hash);
create index ix_staff_recovery_user on staff_recovery_codes (staff_user_id)
  where used_at is null;

comment on table staff_recovery_codes is
  'Single-use MFA recovery codes. Consuming a code sets used_at; rows are never deleted.';
