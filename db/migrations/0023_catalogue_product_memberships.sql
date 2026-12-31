-- Multi-category placement for catalogue products: one canonical style can
-- belong to several category branches (for example KNIT + WORKWEAR + WOVEN)
-- while keeping `category_id` as the primary placement.
alter table catalogue_products
  add column if not exists additional_category_ids jsonb not null default '[]'::jsonb;

create index if not exists idx_prod_additional_categories
  on catalogue_products using gin (additional_category_ids);
