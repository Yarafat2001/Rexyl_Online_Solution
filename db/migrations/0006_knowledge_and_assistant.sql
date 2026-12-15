-- ============================================================================
-- Rexyl Sourcing Desk — 0006 · Knowledge base and grounded assistant
-- Requires the pgvector extension (available on Neon, Supabase and RDS).
-- ============================================================================

create extension if not exists vector;

-- ---------------------------------------------------------------------------
-- Approved knowledge sources. Only APPROVED rows are embedded and retrievable.
-- Editing a source increments version and retires the previous version.
-- ---------------------------------------------------------------------------
create table kb_sources (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null,
  title         text not null,
  category      text not null,
  body          text not null,
  version       integer not null default 1,
  status        kb_status not null default 'DRAFT',
  locale        text not null default 'en',
  approved_by   uuid references staff_users (id) on delete set null,
  approved_on   date,
  effective_from date,
  supersedes_id uuid references kb_sources (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint kb_category_known check (
    category in ('company', 'categories', 'materials', 'markets', 'process', 'contact', 'faq')
  ),
  constraint kb_body_len check (char_length(body) between 10 and 20000),
  constraint kb_approved_requires_approver check (
    status <> 'APPROVED' or (approved_by is not null and approved_on is not null)
  ),
  constraint kb_version_positive check (version >= 1)
);

create unique index uq_kb_sources_slug_version on kb_sources (slug, version);
create unique index uq_kb_sources_active_slug
  on kb_sources (slug)
  where status = 'APPROVED';
create index ix_kb_sources_category on kb_sources (category, status);

-- ---------------------------------------------------------------------------
-- Retrieval units. Chunks are derived, so they are replaced on re-embedding.
-- ---------------------------------------------------------------------------
create table kb_chunks (
  id          uuid primary key default gen_random_uuid(),
  source_id   uuid not null references kb_sources (id) on delete cascade,
  chunk_index integer not null,
  content     text not null,
  tokens      integer,
  embedding   vector(1536),
  metadata    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),

  constraint kb_chunk_index_non_negative check (chunk_index >= 0),
  constraint kb_chunk_content_len check (char_length(content) between 1 and 8000),
  constraint kb_chunk_unique unique (source_id, chunk_index),
  constraint kb_chunk_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create index ix_kb_chunks_source on kb_chunks (source_id);
-- Approximate nearest neighbour. Corpus is small; retune lists after 100k chunks.
create index ix_kb_chunks_embedding on kb_chunks
  using ivfflat (embedding vector_cosine_ops) with (lists = 100);

-- ---------------------------------------------------------------------------
-- Assistant sessions and transcripts.
-- An anonymous session becomes linked to a brief only on explicit handoff.
-- ---------------------------------------------------------------------------
create table assistant_sessions (
  id          uuid primary key default gen_random_uuid(),
  anon_id     text,
  locale      text not null default 'en',
  source      text not null default 'homepage_section',
  brief_id    uuid references briefs (id) on delete set null,
  handed_off  boolean not null default false,
  ip_hash     text,
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,

  constraint assistant_source_known check (
    source in ('homepage_section', 'header_link', 'footer_link', 'brief_help')
  )
);

create index ix_assistant_sessions_brief on assistant_sessions (brief_id)
  where brief_id is not null;
create index ix_assistant_sessions_started on assistant_sessions (started_at desc);

create table assistant_messages (
  id                  uuid primary key default gen_random_uuid(),
  session_id          uuid not null references assistant_sessions (id) on delete cascade,
  role                assistant_role not null,
  content             text not null,
  retrieved_chunk_ids uuid[] not null default '{}',
  model               text,
  prompt_version      text,
  guardrail_flags     jsonb not null default '{}'::jsonb,
  fallback_reason     text,
  latency_ms          integer,
  tokens_in           integer,
  tokens_out          integer,
  created_at          timestamptz not null default now(),

  constraint assistant_message_content_len check (char_length(content) between 1 and 8000),
  constraint assistant_message_tokens check (
    (tokens_in is null or tokens_in >= 0) and (tokens_out is null or tokens_out >= 0)
  ),
  constraint assistant_message_latency check (latency_ms is null or latency_ms >= 0)
);

create index ix_assistant_messages_session on assistant_messages (session_id, created_at);
create index ix_assistant_messages_fallback on assistant_messages (fallback_reason)
  where fallback_reason is not null;

create table assistant_feedback (
  id         uuid primary key default gen_random_uuid(),
  message_id uuid not null references assistant_messages (id) on delete cascade,
  rating     smallint not null,
  comment    text,
  created_at timestamptz not null default now(),

  constraint assistant_rating_range check (rating between -1 and 1),
  constraint assistant_comment_len check (comment is null or char_length(comment) <= 500)
);

create index ix_assistant_feedback_message on assistant_feedback (message_id);
