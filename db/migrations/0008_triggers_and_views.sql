-- ============================================================================
-- Rexyl Sourcing Desk — 0008 · Triggers, guards and reporting views
-- Database-enforced invariants. Application code may not bypass them.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  targets text[] := array[
    'staff_users', 'companies', 'contacts', 'campaigns', 'briefs', 'tasks',
    'kb_sources', 'integrations', 'message_templates'
  ];
begin
  foreach t in array targets loop
    execute format(
      'create trigger trg_%1$s_updated_at before update on %1$I
       for each row execute function set_updated_at()', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Commercial stage is derived from the operational stage. Any client-supplied
-- value is overwritten; the mapping table is the only source of truth.
-- ---------------------------------------------------------------------------
create or replace function apply_commercial_stage()
returns trigger
language plpgsql
as $$
declare
  mapped text;
begin
  select m.commercial_code
    into mapped
    from brief_stage_map m
   where m.brief_stage = new.stage;

  if mapped is null then
    raise exception 'No commercial stage mapping for brief stage %', new.stage
      using errcode = '23514';
  end if;

  new.commercial_stage := mapped;

  if tg_op = 'INSERT' then
    new.stage_entered_at := now();
  elsif new.stage is distinct from old.stage then
    new.stage_entered_at := now();
  else
    new.stage_entered_at := old.stage_entered_at;
  end if;

  return new;
end;
$$;

-- Two triggers rather than "INSERT OR UPDATE OF stage": Postgres does not allow
-- a column list to be combined with other events on one trigger.
create trigger trg_briefs_commercial_stage_insert
  before insert on briefs
  for each row execute function apply_commercial_stage();

-- Fires on every UPDATE, not only UPDATE OF stage, so a direct write to
-- commercial_stage is overwritten instead of silently accepted.
create trigger trg_briefs_commercial_stage_update
  before update on briefs
  for each row execute function apply_commercial_stage();

comment on function apply_commercial_stage() is
  'Keeps briefs.commercial_stage and stage_entered_at consistent with briefs.stage. Clients cannot set either.';

-- ---------------------------------------------------------------------------
-- Append-only guards
-- ---------------------------------------------------------------------------
create or replace function reject_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception '% is append-only: % is not permitted', tg_table_name, tg_op
    using errcode = '42501';
end;
$$;

create trigger trg_stage_events_append_only
  before update or delete on stage_events
  for each row execute function reject_mutation();

create trigger trg_audit_log_append_only
  before update or delete on audit_log
  for each row execute function reject_mutation();

create trigger trg_brief_versions_append_only
  before update or delete on brief_versions
  for each row execute function reject_mutation();

create or replace function reject_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception '% rows are not deleted; use retention/anonymisation instead', tg_table_name
    using errcode = '42501';
end;
$$;

create trigger trg_messages_no_delete
  before delete on messages
  for each row execute function reject_delete();

create trigger trg_consents_append_only
  before update or delete on consents
  for each row execute function reject_mutation();

-- ownership_events and delivery_events are delete-only guards rather than full
-- append-only guards: a hard-deleted staff user is allowed to null the actor FKs
-- (ON DELETE SET NULL), and a delivery provider may append status evidence.
-- Their *business* columns are never edited by application code; that rule lives
-- in the module boundary, not in a trigger that would block FK maintenance.
create trigger trg_ownership_events_no_delete
  before delete on ownership_events
  for each row execute function reject_delete();

create trigger trg_delivery_events_no_delete
  before delete on delivery_events
  for each row execute function reject_delete();

-- ---------------------------------------------------------------------------
-- Message content is immutable. Delivery metadata (provider id, status, sent
-- time) may change; the words may not.
-- ---------------------------------------------------------------------------
create or replace function guard_message_mutation()
returns trigger
language plpgsql
as $$
begin
  if new.brief_id     is distinct from old.brief_id
     or new.direction  is distinct from old.direction
     or new.channel    is distinct from old.channel
     or new.author_type is distinct from old.author_type
     or new.author_id  is distinct from old.author_id
     or new.subject    is distinct from old.subject
     or new.body_text  is distinct from old.body_text
     or new.body_html  is distinct from old.body_html
     or new.created_at is distinct from old.created_at then
    raise exception 'message content is immutable; only delivery metadata may change'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_messages_immutable
  before update on messages
  for each row execute function guard_message_mutation();

-- ---------------------------------------------------------------------------
-- Merge targets: no self-merge, no merge into an already-merged record, no cycle.
-- Applies to companies and contacts, which share the merged_into_id pattern.
-- ---------------------------------------------------------------------------
create or replace function guard_merge_target()
returns trigger
language plpgsql
as $$
declare
  cursor_id uuid;
  depth     int := 0;
begin
  if new.merged_into_id is null then
    return new;
  end if;

  if new.merged_into_id = new.id then
    raise exception 'a record cannot be merged into itself' using errcode = '23514';
  end if;

  cursor_id := new.merged_into_id;
  while cursor_id is not null loop
    depth := depth + 1;
    if depth > 10 then
      raise exception 'merge chain is deeper than 10 records' using errcode = '23514';
    end if;
    if cursor_id = new.id then
      raise exception 'merge cycle detected' using errcode = '23514';
    end if;
    execute format('select merged_into_id from %I where id = $1', tg_table_name)
      into cursor_id using cursor_id;
  end loop;

  return new;
end;
$$;

create trigger trg_companies_merge_guard
  before insert or update of merged_into_id on companies
  for each row execute function guard_merge_target();

create trigger trg_contacts_merge_guard
  before insert or update of merged_into_id on contacts
  for each row execute function guard_merge_target();

-- ---------------------------------------------------------------------------
-- Logging an activity touches the parent brief so list views stay accurate.
-- ---------------------------------------------------------------------------
create or replace function touch_brief_activity()
returns trigger
language plpgsql
as $$
begin
  if new.brief_id is not null then
    update briefs
       set last_activity_at = greatest(last_activity_at, new.occurred_at)
     where id = new.brief_id;
  end if;
  return new;
end;
$$;

create trigger trg_activities_touch_brief
  after insert on activities
  for each row execute function touch_brief_activity();

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

-- SLA state for every open brief.
create or replace view v_brief_sla
with (security_invoker = true) as
select
  b.id as brief_id,
  b.reference,
  b.stage,
  b.commercial_stage,
  b.owner_id,
  b.submitted_at,
  b.sla_due_at,
  case
    when b.sla_due_at is null then 'NONE'
    when now() >= b.sla_due_at then 'BREACHED'
    when b.submitted_at is not null
      and now() >= b.submitted_at + (b.sla_due_at - b.submitted_at) * 0.8::double precision then 'AT_RISK'
    else 'ON_TRACK'
  end as sla_state,
  round(
    greatest(0, extract(epoch from (b.sla_due_at - now())) / 3600.0)::numeric,
    1
  ) as hours_remaining
from briefs b
where b.deleted_at is null
  and b.sla_due_at is not null
  and b.stage not in ('COMPLETED', 'DECLINED', 'WITHDRAWN', 'ARCHIVED', 'SPAM_REJECTED');

-- The desk queue: one row per open brief, SLA first.
create or replace view v_desk_queue
with (security_invoker = true) as
select
  b.id as brief_id,
  b.reference,
  b.stage,
  b.commercial_stage,
  co.name as company_name,
  ct.full_name as contact_name,
  co.country_code,
  su.full_name as owner_name,
  b.owner_id,
  b.priority,
  b.completeness_score,
  b.submitted_at,
  b.sla_due_at,
  s.sla_state,
  s.hours_remaining,
  b.next_action_at,
  b.last_activity_at,
  b.estimated_value,
  b.currency
from briefs b
left join companies co on co.id = b.company_id
left join contacts ct on ct.id = b.contact_id
left join staff_users su on su.id = b.owner_id
left join v_brief_sla s on s.brief_id = b.id
where b.deleted_at is null
  and b.stage not in ('ARCHIVED', 'COMPLETED', 'DECLINED', 'WITHDRAWN', 'SPAM_REJECTED');

-- Account 360 summary used by the company record header.
create or replace view v_company_360
with (security_invoker = true) as
select
  c.id as company_id,
  c.name,
  c.country_code,
  c.domain,
  c.owner_id,
  su.full_name as owner_name,
  (
    select count(*) from contacts x
     where x.company_id = c.id and x.deleted_at is null and x.merged_into_id is null
  ) as contact_count,
  (
    select count(*) from briefs b
     where b.company_id = c.id and b.deleted_at is null
  ) as brief_count,
  (
    select count(*) from briefs b
     where b.company_id = c.id and b.deleted_at is null
       and b.stage in ('QUALIFIED', 'SAMPLING', 'COSTING', 'COMMITTED', 'IN_PRODUCTION', 'COMPLETED')
  ) as qualified_count,
  (
    select coalesce(sum(b.estimated_value), 0) from briefs b
     where b.company_id = c.id and b.deleted_at is null
       and b.commercial_stage not in ('WON', 'LOST', 'DORMANT')
  ) as open_pipeline_value,
  (
    select max(a.occurred_at) from activities a where a.company_id = c.id
  ) as last_activity_at,
  (
    select max(b.last_activity_at) from briefs b
     where b.company_id = c.id and b.deleted_at is null
  ) as last_brief_activity_at
from companies c
left join staff_users su on su.id = c.owner_id
where c.deleted_at is null and c.merged_into_id is null;

-- Pipeline board and weighted forecast.
create or replace view v_pipeline_summary
with (security_invoker = true) as
select
  p.code,
  p.label,
  p.sort_order,
  p.probability,
  p.is_won,
  p.is_lost,
  p.is_pipeline_active,
  count(b.id) as brief_count,
  coalesce(sum(b.estimated_value), 0) as total_value,
  coalesce(sum(b.estimated_value * p.probability / 100.0), 0) as weighted_value
from pipeline_stages p
left join briefs b
  on b.commercial_stage = p.code
 and b.deleted_at is null
 and b.stage <> 'ARCHIVED'
group by p.code, p.label, p.sort_order, p.probability, p.is_won, p.is_lost, p.is_pipeline_active;

-- Cross-account duplicate detection. Never merges automatically.
create or replace view v_contact_duplicates
with (security_invoker = true) as
select
  lower(ct.email::text) as email,
  count(*) as occurrences,
  array_agg(ct.id order by ct.created_at) as contact_ids,
  array_agg(distinct ct.company_id) filter (where ct.company_id is not null) as company_ids
from contacts ct
where ct.deleted_at is null and ct.merged_into_id is null
group by lower(ct.email::text)
having count(*) > 1;

-- Assistant quality: fallback rate is the knowledge-coverage signal.
create or replace view v_assistant_quality
with (security_invoker = true) as
select
  date_trunc('day', m.created_at)::date as day,
  count(*) filter (where m.role = 'ASSISTANT') as answers,
  count(*) filter (where m.fallback_reason is not null) as fallbacks,
  round(
    100.0 * count(*) filter (where m.fallback_reason is not null)
      / nullif(count(*) filter (where m.role = 'ASSISTANT'), 0),
    1
  ) as fallback_rate_pct,
  count(*) filter (where m.guardrail_flags <> '{}'::jsonb) as guardrail_hits,
  round(avg(m.latency_ms) filter (where m.role = 'ASSISTANT')::numeric, 0) as avg_latency_ms
from assistant_messages m
group by 1
order by 1 desc;

-- The "Today" work list: open tasks plus briefs with no next action.
create or replace view v_today_work
with (security_invoker = true) as
select
  t.assignee_id as staff_user_id,
  'TASK'::text as item_type,
  t.id as item_id,
  t.title as title,
  t.due_at as due_at,
  t.priority::text as priority,
  t.brief_id
from tasks t
where t.status in ('OPEN', 'IN_PROGRESS')
union all
select
  b.owner_id as staff_user_id,
  'BRIEF_NO_NEXT_ACTION'::text as item_type,
  b.id as item_id,
  'No next action scheduled: ' || b.reference as title,
  b.sla_due_at as due_at,
  b.priority::text as priority,
  b.id as brief_id
from briefs b
where b.deleted_at is null
  and b.owner_id is not null
  and b.next_action_at is null
  and b.stage in ('UNDER_REVIEW', 'QUALIFIED', 'SAMPLING', 'COSTING');

comment on view v_today_work is
  'Drives the desk landing page. A brief in an active stage without a next action is itself a task.';
