-- ============================================================================
-- Rexyl Sourcing Desk — 0001 · Extensions, domains and enums
-- Target: PostgreSQL 15+ (Neon / Supabase / RDS compatible)
-- Run order: 0001 → 0002 → … → 0009. Forward-only.
-- ============================================================================

-- pgcrypto  : gen_random_uuid()
-- citext    : case-insensitive email/domain storage
-- pg_trgm   : fuzzy company/contact search in the desk
-- btree_gin : composite GIN indexes on enum + jsonb filters
create extension if not exists pgcrypto;
create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists btree_gin;

-- ---------------------------------------------------------------------------
-- Enumerations
--
-- Rule: enums are used only for closed sets that are part of the domain model
-- and change with a deploy. Mutable business lists (pipeline stages, tags,
-- decline reasons, campaigns) are lookup tables, not enums.
-- ---------------------------------------------------------------------------

-- Desk identity
create type staff_role as enum ('MD', 'LEAD', 'COORDINATOR', 'FINANCE', 'VIEWER');

-- Brief lifecycle. Must stay in sync with spec/domain/stages.ts (16 values).
create type brief_stage as enum (
  'DRAFT', 'SUBMITTED', 'TRIAGE', 'NEEDS_INFO', 'UNDER_REVIEW',
  'QUALIFIED', 'SAMPLING', 'COSTING', 'COMMITTED', 'IN_PRODUCTION',
  'COMPLETED', 'DECLINED', 'WITHDRAWN', 'ABANDONED', 'SPAM_REJECTED', 'ARCHIVED'
);

-- Who performed an action. Buyer actions never carry a staff id.
create type actor_type as enum ('BUYER', 'STAFF', 'SYSTEM');

-- CRM interaction channels
create type activity_type as enum (
  'CALL', 'EMAIL', 'MEETING', 'NOTE', 'WHATSAPP', 'LINKEDIN', 'SAMPLE', 'SYSTEM'
);
create type activity_direction as enum ('INBOUND', 'OUTBOUND', 'INTERNAL');
create type activity_visibility as enum ('TEAM', 'PRIVATE');

-- Work management
create type task_status as enum ('OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED');
create type record_priority as enum ('LOW', 'NORMAL', 'HIGH', 'URGENT');

-- Acquisition
create type campaign_channel as enum (
  'LINKEDIN', 'EMAIL', 'REFERRAL', 'ORGANIC_SEARCH', 'PAID_SEARCH',
  'EVENT', 'OUTBOUND', 'OTHER'
);
create type campaign_status as enum ('PLANNED', 'ACTIVE', 'PAUSED', 'COMPLETED');

-- Notifications
create type notification_type as enum (
  'BRIEF_NEW', 'BRIEF_ASSIGNED', 'BRIEF_NEEDS_INFO', 'BRIEF_REPLIED',
  'SLA_AT_RISK', 'SLA_BREACHED', 'TASK_DUE', 'MENTION', 'SYSTEM'
);

-- Legal / documents / messaging
create type consent_type as enum ('PRIVACY', 'MARKETING', 'DATA_TRANSFER');
create type scan_status as enum ('PENDING', 'CLEAN', 'INFECTED', 'FAILED');
create type delivery_status as enum ('QUEUED', 'SENT', 'DELIVERED', 'BOUNCED', 'FAILED', 'SUPPRESSED');
create type message_channel as enum ('EMAIL', 'PORTAL', 'PHONE', 'WHATSAPP');
create type message_author as enum ('BUYER', 'STAFF', 'SYSTEM');

-- Generic record references (tags, notifications, merges, external refs)
create type record_type as enum (
  'COMPANY', 'CONTACT', 'BRIEF', 'ACTIVITY', 'TASK', 'CAMPAIGN', 'KB_SOURCE'
);

create type merge_entity as enum ('COMPANY', 'CONTACT');

-- Knowledge / assistant
create type kb_status as enum ('DRAFT', 'APPROVED', 'RETIRED');
create type assistant_role as enum ('USER', 'ASSISTANT', 'SYSTEM');

-- Platform
create type outbox_status as enum ('PENDING', 'PROCESSING', 'DONE', 'FAILED', 'DEAD');
create type integration_kind as enum ('EMAIL', 'CRM', 'AI', 'STORAGE', 'ANALYTICS');
create type integration_status as enum ('ACTIVE', 'DISABLED', 'ERROR');
create type erasure_status as enum ('RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');
create type template_status as enum ('DRAFT', 'APPROVED', 'RETIRED');

-- ---------------------------------------------------------------------------
-- Shared helper: updated_at touch function
-- Attached per table in 0008 so the function exists before the triggers.
-- ---------------------------------------------------------------------------
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function set_updated_at() is
  'BEFORE UPDATE trigger: keeps updated_at monotonic without trusting the client.';
