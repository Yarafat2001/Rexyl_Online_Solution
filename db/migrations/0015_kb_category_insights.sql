-- Seed knowledge includes the DPP insight briefing under the "insights" category.
alter table kb_sources
  drop constraint kb_category_known;

alter table kb_sources
  add constraint kb_category_known check (
    category in ('company', 'categories', 'materials', 'markets', 'process', 'contact', 'faq', 'insights')
  );
