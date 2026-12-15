-- ============================================================================
-- Rexyl Sourcing Desk — 0010 · Staff credentials
--
-- 0002 modelled identity and MFA but deliberately left the password out of the
-- first draft. Authentication needs a verifier, so this migration adds one.
--
-- The application stores a scrypt hash (`scrypt$N$salt$hash`), never a password.
-- The column is nullable because:
--   • the schema smoke test creates a fixture user that never logs in;
--   • an invited user may exist before accepting an invitation;
--   • SSO-only users may never have a password.
-- The application refuses to authenticate a staff user with a null hash.
-- ============================================================================

alter table staff_users
  add column if not exists password_hash text;

alter table staff_users
  add column if not exists password_updated_at timestamptz;

comment on column staff_users.password_hash is
  'Application-managed scrypt verifier (scrypt$N$salt$hash). Never a plaintext password; never logged.';
comment on column staff_users.password_updated_at is
  'When the verifier last changed. Used to invalidate sessions after a reset.';

-- A hash, when present, must look like a verifier rather than a raw password.
alter table staff_users
  add constraint staff_password_hash_format
  check (
    password_hash is null
    or (
      password_hash ~ '^scrypt\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$'
      and char_length(password_hash) between 40 and 400
    )
  );
