-- 0021_catalogue_audit_and_query_perf.sql
-- Adds catalogue entity types to the audit_log record_type enum so every
-- catalogue governance event retains its exact entity_type in PostgreSQL,
-- and adds targeted read-path indexes for fast admin & public first-response.

alter type record_type add value if not exists 'CATALOGUE_CATEGORY';
alter type record_type add value if not exists 'CATALOGUE_PRODUCT';
alter type record_type add value if not exists 'CATALOGUE_BRAND';
alter type record_type add value if not exists 'CATALOGUE_FILTER';
alter type record_type add value if not exists 'CATALOGUE_REQUEST';
alter type record_type add value if not exists 'CATALOGUE_POLICY';
alter type record_type add value if not exists 'CATALOGUE_MEDIA';

-- Fast case-insensitive directory searches & active queue ordering
create index if not exists ix_companies_name_lower
  on companies (lower(name))
  where deleted_at is null and merged_into_id is null;

create index if not exists ix_contacts_email_lower
  on contacts (lower(email))
  where deleted_at is null and merged_into_id is null;

create index if not exists ix_briefs_stage_activity_active
  on briefs (stage, last_activity_at desc)
  where deleted_at is null;

create index if not exists ix_tasks_active_status_due
  on tasks (status, due_at)
  where status in ('OPEN', 'IN_PROGRESS');

create index if not exists ix_kb_sources_approved_cat_title
  on kb_sources (category, title)
  where status = 'APPROVED';
