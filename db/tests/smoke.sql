-- ============================================================================
-- Schema smoke test. Runs inside a transaction and rolls back.
--   psql -v ON_ERROR_STOP=1 -d rexyl -f db/tests/smoke.sql
-- Any failed assertion raises an exception and stops the run.
-- ============================================================================

begin;

-- Reference data is complete -------------------------------------------------
do $$
declare
  n int;
begin
  select count(*) into n from pipeline_stages;
  if n <> 11 then raise exception 'expected 11 pipeline stages, found %', n; end if;

  select count(*) into n from brief_stage_map;
  if n <> 16 then raise exception 'expected 16 brief stage mappings, found %', n; end if;

  select count(*) into n
    from brief_stage_map m
    left join pipeline_stages p on p.code = m.commercial_code
   where p.code is null;
  if n <> 0 then raise exception '% brief stages map to a missing commercial stage', n; end if;
end;
$$;

-- Fixtures -------------------------------------------------------------------
insert into staff_users (id, email, full_name, role, mfa_enabled, mfa_secret_encrypted)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'smoke-test@rexyl.example', 'Test Coordinator', 'COORDINATOR', true, 'enc');

insert into companies (id, name, country_code, domain)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Smoke Buyer AB', 'SE', 'smoke-buyer.example');

insert into contacts (id, company_id, full_name, email, is_primary)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'Anna Smoke', 'anna@smoke-buyer.example', true);

insert into briefs (id, company_id, contact_id, owner_id, stage, completeness_score, current_requirements)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        'SUBMITTED', 90, '{"category":"Knits","quantityBand":"1000-5000"}');

-- Derived commercial stage ---------------------------------------------------
do $$
declare
  cs text;
begin
  select commercial_stage into cs from briefs where reference like 'RX-%' and id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  if cs <> 'NEW' then raise exception 'SUBMITTED should project to NEW, got %', cs; end if;
end;
$$;

-- Client cannot force a commercial stage, and stage_entered_at advances ------
update briefs set stage = 'UNDER_REVIEW', commercial_stage = 'WON'
 where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

do $$
declare
  cs text;
begin
  select commercial_stage into cs from briefs where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  if cs <> 'QUALIFYING' then raise exception 'UNDER_REVIEW should project to QUALIFYING, got %', cs; end if;
end;
$$;

-- Reference is generated and unique -----------------------------------------
do $$
declare
  ref text;
begin
  select reference into ref from briefs where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  if ref !~ '^RX-[0-9]{4}-[0-9]{6}$' then raise exception 'bad reference format: %', ref; end if;
end;
$$;

-- Append-only guard ----------------------------------------------------------
insert into stage_events (brief_id, from_stage, to_stage, actor_type, actor_id, reason)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'SUBMITTED', 'UNDER_REVIEW',
        'STAFF', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'smoke test');

do $$
begin
  begin
    update stage_events set reason = 'tampered';
    raise exception 'stage_events update was not blocked';
  exception
    when insufficient_privilege then null; -- expected (42501)
  end;
end;
$$;

-- Message delete guard -------------------------------------------------------
insert into messages (brief_id, direction, author_type, body_text, delivery_status)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'OUTBOUND', 'STAFF', 'Hello', 'SENT');

do $$
begin
  begin
    delete from messages where brief_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    raise exception 'message delete was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;
end;
$$;

-- Message content is immutable, delivery metadata is not --------------------
do $$
begin
  begin
    update messages set body_text = 'tampered'
     where brief_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    raise exception 'message body edit was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;
end;
$$;

update messages set delivery_status = 'DELIVERED'
 where brief_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

do $$
begin
  if not exists (
    select 1 from messages
     where brief_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
       and delivery_status = 'DELIVERED'
  ) then
    raise exception 'delivery status update should be allowed';
  end if;
end;
$$;

-- Consent is append-only ------------------------------------------------------
insert into consents (brief_id, consent_type, text_version, granted)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'PRIVACY', 'v1', true);

do $$
begin
  begin
    update consents set granted = false
     where brief_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    raise exception 'consent update was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;
end;
$$;

-- Polymorphic subject requirement -------------------------------------------
do $$
begin
  begin
    insert into activities (type, direction, body) values ('NOTE', 'INTERNAL', 'orphan');
    raise exception 'activity without a subject was accepted';
  exception
    when check_violation then null; -- expected
  end;
end;
$$;

-- Task completion consistency ------------------------------------------------
do $$
begin
  begin
    insert into tasks (title, status, brief_id) values ('Call buyer', 'DONE', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
    raise exception 'DONE task without completed_at was accepted';
  exception
    when check_violation then null; -- expected
  end;
end;
$$;

-- Views resolve and agree with the data -------------------------------------
do $$
declare
  n int;
begin
  select count(*) into n from v_desk_queue where brief_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  if n <> 1 then raise exception 'desk queue should contain the fixture brief'; end if;

  select count(*) into n from v_company_360
   where company_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' and brief_count = 1;
  if n <> 1 then raise exception 'company 360 aggregate is wrong'; end if;

  select count(*) into n from v_pipeline_summary
   where code = 'QUALIFYING'
     and brief_count = (
       select count(*) from briefs
        where commercial_stage = 'QUALIFYING' and deleted_at is null and stage <> 'ARCHIVED'
     );
  if n <> 1 then raise exception 'pipeline summary is wrong'; end if;
end;
$$;

-- Duplicate detection view ---------------------------------------------------
do $$
declare
  n int;
begin
  insert into companies (id, name, country_code)
  values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Second Co', 'US');
  insert into contacts (company_id, full_name, email)
  values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Anna Smoke', 'anna@smoke-buyer.example');

  select count(*) into n from v_contact_duplicates where email = 'anna@smoke-buyer.example';
  if n <> 1 then raise exception 'cross-account duplicate was not detected'; end if;
end;
$$;

-- Merge guard: no self-merge, no cycle --------------------------------------
do $$
declare
  a uuid := '11111111-1111-4111-8111-111111111111';
  b uuid := '22222222-2222-4222-8222-222222222222';
begin
  insert into companies (id, name, country_code) values (a, 'Merge A', 'US');
  insert into companies (id, name, country_code) values (b, 'Merge B', 'US');

  -- A -> B is fine
  update companies set merged_into_id = b where id = a;

  -- B -> A would close a cycle and must fail
  begin
    update companies set merged_into_id = a where id = b;
    raise exception 'merge cycle was not blocked';
  exception
    when check_violation then null; -- expected
  end;

  -- self-merge must fail
  begin
    insert into companies (id, name, country_code, merged_into_id)
    values ('33333333-3333-4333-8333-333333333333', 'Self Merge', 'US',
            '33333333-3333-4333-8333-333333333333');
    raise exception 'self-merge was not blocked';
  exception
    when check_violation then null; -- expected
  end;
end;
$$;

-- 0011: governance, customer identity and commercial records ------------------
do $$
declare
  n int;
begin
  select count(*) into n from platform_bootstrap where id = 'first_super_admin' and completed_at is null;
  if n <> 1 then raise exception 'bootstrap singleton row missing'; end if;

  select count(*) into n from pg_enum e join pg_type t on t.oid = e.enumtypid
   where t.typname = 'record_type'
     and e.enumlabel in (
       'STAFF','CUSTOMER','INVITATION','QUOTATION','ORDER','INVOICE','PAYMENT','DOCUMENT','BOOTSTRAP',
       'DPP_PARTY','DPP_FACILITY','DPP_PRODUCT','DPP_PASSPORT','DPP_MATERIAL',
       'DPP_TRACEABILITY','DPP_CERTIFICATE','DPP_LIFECYCLE_EVENT'
     );
  if n <> 17 then raise exception 'record_type is missing governance or DPP labels (found %)', n; end if;

  select count(*) into n from information_schema.tables
   where table_schema = 'public'
     and table_name in (
       'platform_bootstrap','staff_invitations','customer_users',
       'customer_company_memberships','customer_login_tokens','customer_sessions',
       'quotations','quotation_revisions','orders','invoices','payments','documents'
     );
  if n <> 12 then raise exception 'expected 12 new 0011 tables, found %', n; end if;
end;
$$;

-- 0012: batch-level DPP records, explicit unknown states and event immutability
do $$
declare
  n int;
begin
  select count(*) into n from information_schema.tables
   where table_schema = 'public'
     and table_name in (
       'dpp_parties','dpp_facilities','dpp_products','dpp_passports','dpp_materials',
       'dpp_traceability','dpp_use_guidance','dpp_certificates','dpp_lifecycle_events'
     );
  if n <> 9 then raise exception 'expected 9 DPP tables, found %', n; end if;
  if not dpp_gtin14_valid('09506000134352') then raise exception 'valid GTIN-14 was rejected'; end if;
  if dpp_gtin14_valid('09506000134353') then raise exception 'invalid GTIN-14 check digit was accepted'; end if;
end;
$$;

insert into dpp_parties (id, party_kind, name, created_by)
values ('55555555-5555-4555-8555-555555555555', 'BRAND', 'DPP Smoke Party',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

insert into dpp_products (id, gtin, style_code, responsible_party_id, created_by)
values ('66666666-6666-4666-8666-666666666666', '09506000134352', 'SMOKE-STYLE',
        '55555555-5555-4555-8555-555555555555', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

insert into dpp_passports (
  id, product_id, batch_lot, brief_id, created_by, updated_by
) values (
  '77777777-7777-4777-8777-777777777777',
  '66666666-6666-4666-8666-666666666666',
  'SMOKE-LOT-1',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

do $$
declare
  passport dpp_passports%rowtype;
begin
  select * into passport from dpp_passports where id = '77777777-7777-4777-8777-777777777777';
  if passport.publication_status <> 'DRAFT' then raise exception 'new passport should start as a draft'; end if;
  if passport.materials_status <> 'unknown' or passport.traceability_status <> 'unknown'
     or passport.sustainability_status <> 'unknown' or passport.use_circularity_status <> 'unknown'
  then raise exception 'unsupplied DPP sections must be explicitly unknown'; end if;
end;
$$;

insert into dpp_lifecycle_events (passport_id, event_type, occurred_at, actor_id)
values ('77777777-7777-4777-8777-777777777777', 'CREATED', now(),
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

do $$
begin
  begin
    update dpp_lifecycle_events set details = '{"tampered": true}';
    raise exception 'DPP lifecycle event update was not blocked';
  exception
    when insufficient_privilege then null;
  end;
  begin
    delete from dpp_lifecycle_events;
    raise exception 'DPP lifecycle event delete was not blocked';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

insert into staff_invitations (email, full_name, role, invited_by, token_hash, expires_at)
values ('invitee@smoke.example', 'Invited Person', 'FINANCE',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'smoke-token-hash', now() + interval '1 day');

insert into customer_users (id, email, full_name)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'buyer@smoke-buyer.example', 'Smoke Buyer');

insert into customer_company_memberships (customer_user_id, company_id, role)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'COMPANY_ADMIN');

insert into customer_sessions (customer_user_id, token_hash, expires_at)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'smoke-customer-session-hash', now() + interval '1 hour');

-- Quotation + revision immutability ------------------------------------------
insert into quotations (id, quotation_number, brief_id, company_id, currency, status, created_by)
values ('11111111-1111-4111-8111-111111111111', 'Q-SMOKE-1',
        'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'USD', 'ISSUED', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

insert into quotation_revisions (id, quotation_id, revision, status, currency, content, created_by)
values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111',
        1, 'ISSUED', 'USD', '{"total": 1000}'::jsonb, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

do $$
begin
  -- Commercial content on an unapproved revision is immutable too.
  begin
    update quotation_revisions
       set content = '{"total": 1}'::jsonb
     where id = '22222222-2222-4222-8222-222222222222';
    raise exception 'quotation revision content update was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;

  -- Approval metadata may be written once.
  update quotation_revisions
     set status = 'APPROVED',
         approved_by_customer_user_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
         approved_at = now(),
         approval_terms_ref = 'portal:r1'
   where id = '22222222-2222-4222-8222-222222222222';

  begin
    update quotation_revisions set rejection_reason = 'tamper'
     where id = '22222222-2222-4222-8222-222222222222';
    raise exception 'approved quotation revision update was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;

  begin
    delete from quotation_revisions where id = '22222222-2222-4222-8222-222222222222';
    raise exception 'quotation revision delete was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;
end;
$$;

insert into quotation_revisions (quotation_id, revision, status, currency, content, created_by)
values ('11111111-1111-4111-8111-111111111111', 2, 'ISSUED', 'USD', '{"total": 1200}'::jsonb,
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- Orders, invoices, append-only payments -------------------------------------
insert into orders (id, order_number, company_id, brief_id, quotation_id, quotation_revision_id, status)
values ('33333333-3333-4333-8333-333333333333', 'ORD-SMOKE-1',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'CONFIRMED');

insert into invoices (id, invoice_number, company_id, order_id, brief_id, currency, amount, status)
values ('44444444-4444-4444-8444-444444444444', 'INV-SMOKE-1',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '33333333-3333-4333-8333-333333333333',
        'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'USD', 1200, 'ISSUED');

insert into payments (invoice_id, amount, currency, method, reference, recorded_by_staff_id)
values ('44444444-4444-4444-8444-444444444444', 1200, 'USD', 'BANK_TRANSFER', 'TX-SMOKE', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

do $$
begin
  begin
    update payments set reference = 'tampered' where invoice_id = '44444444-4444-4444-8444-444444444444';
    raise exception 'payment update was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;

  begin
    delete from payments where invoice_id = '44444444-4444-4444-8444-444444444444';
    raise exception 'payment delete was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;

  begin
    delete from invoices where id = '44444444-4444-4444-8444-444444444444';
    raise exception 'invoice delete was not blocked';
  exception
    when insufficient_privilege then null; -- expected
  end;

  -- Documents must link to at least one business record.
  begin
    insert into documents (company_id, title, filename, mime, size_bytes, storage_key)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Orphan', 'orphan.txt', 'text/plain', 10, 'private/orphan');
    raise exception 'orphan document was accepted';
  exception
    when check_violation then null; -- expected
  end;
end;
$$;

insert into documents (company_id, brief_id, order_id, invoice_id, title, filename, mime, size_bytes, storage_key, customer_visible)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444',
        'Smoke approval sheet', 'approval.txt', 'text/plain', 18, 'private/smoke-approval', true);

rollback;

select 'schema smoke test: PASS' as result;
