-- 0022_catalogue_state_persistence.sql
-- Durable PostgreSQL snapshot storage for CatalogueStore so categories,
-- products, brands, filters, and approval requests persist permanently across
-- cloud container redeploys whenever DATABASE_URL is configured.

create table if not exists catalogue_state_snapshots (
  id         text primary key default 'singleton',
  payload    jsonb not null,
  version    integer not null default 1,
  updated_at timestamptz not null default now()
);
