-- Category detail pages can open an assistant session with their own source.
alter table assistant_sessions
  drop constraint assistant_source_known;

alter table assistant_sessions
  add constraint assistant_source_known check (
    source in ('homepage_section', 'header_link', 'footer_link', 'brief_help', 'category_page')
  );
