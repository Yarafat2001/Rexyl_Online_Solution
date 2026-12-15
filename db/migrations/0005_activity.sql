-- ============================================================================
-- Rexyl Sourcing Desk — 0005 · Activities, tasks and in-app notifications
--
-- Activities = things that happened (call, email, meeting, note).
-- Tasks      = things that must happen (due date, assignee, status).
-- Keeping them separate prevents the classic CRM failure where "logged a call"
-- and "promised to call back" are the same record and nothing is ever due.
-- ============================================================================

create table activities (
  id             uuid primary key default gen_random_uuid(),
  type           activity_type not null,
  direction      activity_direction not null default 'INTERNAL',
  visibility     activity_visibility not null default 'TEAM',
  subject        text,
  body           text,

  -- At least one subject is required; a brief may additionally carry the
  -- company/contact so account timelines do not need a join through briefs.
  brief_id       uuid references briefs (id) on delete cascade,
  company_id     uuid references companies (id) on delete cascade,
  contact_id     uuid references contacts (id) on delete cascade,

  occurred_at    timestamptz not null default now(),
  duration_minutes integer,
  owner_id       uuid references staff_users (id) on delete set null,
  created_by     uuid references staff_users (id) on delete set null,
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),

  constraint activity_has_subject check (
    num_nonnulls(brief_id, company_id, contact_id) >= 1
  ),
  constraint activity_body_len check (body is null or char_length(body) <= 20000),
  constraint activity_duration_range check (
    duration_minutes is null or (duration_minutes >= 0 and duration_minutes <= 1440)
  ),
  constraint activity_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create index ix_activities_brief on activities (brief_id, occurred_at desc)
  where brief_id is not null;
create index ix_activities_company on activities (company_id, occurred_at desc)
  where company_id is not null;
create index ix_activities_contact on activities (contact_id, occurred_at desc)
  where contact_id is not null;
create index ix_activities_owner on activities (owner_id, occurred_at desc);

comment on table activities is
  'Append-mostly interaction log. Buyer-visible messages live in messages; activities may include internal notes that must never be sent.';

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table tasks (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  description   text,
  status        task_status not null default 'OPEN',
  priority      record_priority not null default 'NORMAL',

  brief_id      uuid references briefs (id) on delete cascade,
  company_id    uuid references companies (id) on delete cascade,
  contact_id    uuid references contacts (id) on delete cascade,

  assignee_id   uuid references staff_users (id) on delete set null,
  created_by    uuid references staff_users (id) on delete set null,
  due_at        timestamptz,
  reminder_at   timestamptz,
  completed_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint task_has_subject check (
    num_nonnulls(brief_id, company_id, contact_id) >= 1
  ),
  constraint task_title_len check (char_length(btrim(title)) between 3 and 200),
  constraint task_done_consistency check (
    (status = 'DONE' and completed_at is not null)
    or (status <> 'DONE' and completed_at is null)
  )
);

create index ix_tasks_assignee_open on tasks (assignee_id, due_at)
  where status in ('OPEN', 'IN_PROGRESS');
create index ix_tasks_brief on tasks (brief_id)
  where brief_id is not null;
create index ix_tasks_due on tasks (due_at)
  where status in ('OPEN', 'IN_PROGRESS') and due_at is not null;
create index ix_tasks_overdue_scan on tasks (assignee_id, due_at, priority)
  where status in ('OPEN', 'IN_PROGRESS');

comment on constraint task_done_consistency on tasks is
  'A task cannot be DONE without a completion timestamp, and cannot carry one while open.';

-- ---------------------------------------------------------------------------
-- In-app notifications (the desk bell). Email is a separate delivery path.
-- dedupe_key makes notification generation idempotent per user.
-- ---------------------------------------------------------------------------
create table notifications (
  id            uuid primary key default gen_random_uuid(),
  staff_user_id uuid not null references staff_users (id) on delete cascade,
  type          notification_type not null,
  title         text not null,
  body          text,
  entity_type   record_type,
  entity_id     uuid,
  action_url    text,
  dedupe_key    text not null,
  read_at       timestamptz,
  created_at    timestamptz not null default now(),

  constraint notification_title_len check (char_length(title) between 1 and 200),
  constraint notification_entity_pair check (
    (entity_type is null and entity_id is null)
    or (entity_type is not null and entity_id is not null)
  )
);

create unique index uq_notifications_dedupe
  on notifications (staff_user_id, dedupe_key);
create index ix_notifications_unread
  on notifications (staff_user_id, created_at desc)
  where read_at is null;
create index ix_notifications_entity
  on notifications (entity_type, entity_id);

create table notification_preferences (
  staff_user_id     uuid not null references staff_users (id) on delete cascade,
  notification_type notification_type not null,
  in_app            boolean not null default true,
  email             boolean not null default true,
  updated_at        timestamptz not null default now(),
  primary key (staff_user_id, notification_type)
);

comment on table notification_preferences is
  'Missing row = defaults (in-app on, email on). Only explicit opt-outs are stored.';
