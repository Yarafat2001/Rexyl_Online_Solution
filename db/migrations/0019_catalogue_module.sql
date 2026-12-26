-- ============================================================================
-- Rexyl Sourcing Desk - 0019 Role-Based Catalogue Management Module
-- Aligned with the Båstadgruppen 3-level taxonomy (Main -> Subcategory ->
-- Product Type), separate Brand entity, Category Filters/Facets, Products
-- with dedicated Product Images & SKU Variants, and Category Request Workflow.
-- ============================================================================

create table if not exists catalogue_categories (
  id                  text primary key,
  parent_id           text references catalogue_categories(id) on delete restrict,
  name                text not null,
  source_label        text not null,
  slug                text not null,
  depth               smallint not null check (depth in (1, 2, 3)),
  node_type           text not null check (node_type in ('root', 'subcategory', 'product_type')),
  description         text,
  sort_order          integer not null default 10,
  is_visible          boolean not null default true,
  image_url           text,
  image_alt           text,
  banner_url          text,
  source_url          text,
  image_search_query  text,
  deleted_at          timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_cat_parent on catalogue_categories(parent_id) where deleted_at is null;
create index if not exists idx_cat_depth_sort on catalogue_categories(depth, sort_order) where deleted_at is null;
create unique index if not exists idx_cat_parent_slug_active
  on catalogue_categories(coalesce(parent_id, '__root__'), slug)
  where deleted_at is null;

create table if not exists catalogue_brands (
  id          text primary key,
  name        text not null,
  slug        text not null,
  logo_url    text,
  website     text,
  description text,
  is_active   boolean not null default true,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists idx_brand_slug_active on catalogue_brands(slug) where deleted_at is null;

create table if not exists catalogue_filters (
  id          text primary key,
  code        text not null,
  label       text not null,
  category_id text references catalogue_categories(id) on delete set null,
  input_type  text not null check (input_type in ('select', 'multi_select', 'boolean', 'range')),
  options     jsonb not null default '[]'::jsonb,
  sort_order  integer not null default 10,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists idx_cat_filter_category on catalogue_filters(category_id);

create table if not exists catalogue_products (
  id              text primary key,
  sku             text not null,
  name            text not null,
  slug            text not null,
  category_id     text not null references catalogue_categories(id) on delete restrict,
  brand_id        text references catalogue_brands(id) on delete set null,
  description     text not null default '',
  technical_specs jsonb not null default '{}'::jsonb,
  attributes      jsonb not null default '{}'::jsonb,
  status          text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  is_visible      boolean not null default true,
  stock_status    text not null default 'IN_STOCK' check (stock_status in ('IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'MADE_TO_ORDER')),
  stock_quantity  integer not null default 0 check (stock_quantity >= 0),
  created_by      uuid references staff_users(id) on delete set null,
  updated_by      uuid references staff_users(id) on delete set null,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create unique index if not exists idx_prod_sku_active on catalogue_products(lower(sku)) where deleted_at is null;
create index if not exists idx_prod_category on catalogue_products(category_id) where deleted_at is null;
create index if not exists idx_prod_brand on catalogue_products(brand_id) where deleted_at is null;
create index if not exists idx_prod_status on catalogue_products(status, stock_status) where deleted_at is null;

create table if not exists catalogue_product_images (
  id               text primary key,
  product_id       text not null references catalogue_products(id) on delete cascade,
  image_url        text not null,
  image_alt        text not null,
  image_source_url text,
  sort_order       integer not null default 0,
  is_primary       boolean not null default false,
  updated_at       timestamptz not null default now()
);

create index if not exists idx_prod_img_product on catalogue_product_images(product_id, sort_order);

create table if not exists catalogue_product_variants (
  id             text primary key,
  product_id     text not null references catalogue_products(id) on delete cascade,
  sku            text not null,
  color          text,
  size           text,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  stock_status   text not null default 'IN_STOCK' check (stock_status in ('IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'MADE_TO_ORDER')),
  attributes     jsonb not null default '{}'::jsonb
);

create index if not exists idx_prod_var_product on catalogue_product_variants(product_id);

create table if not exists catalogue_category_requests (
  id                     text primary key,
  request_type           text not null default 'NEW_CATEGORY' check (request_type in ('NEW_CATEGORY', 'CATEGORY_IMAGE_CHANGE')),
  target_category_id     text references catalogue_categories(id) on delete set null,
  requested_name         text not null,
  parent_category_id     text references catalogue_categories(id) on delete set null,
  description            text,
  suggested_image_url    text,
  business_justification text not null,
  status                 text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  requested_by           text not null,
  requested_by_name      text not null,
  reviewed_by            text,
  reviewed_by_name       text,
  review_comment         text,
  created_category_id    text references catalogue_categories(id) on delete set null,
  created_at             timestamptz not null default now(),
  reviewed_at            timestamptz
);

create index if not exists idx_cat_req_status on catalogue_category_requests(status, created_at desc);
