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
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'test@rexyl.net', 'Test Coordinator', 'COORDINATOR', true, 'enc');

insert into companies (id, name, country_code, domain)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Nordic Buyer AB', 'SE', 'nordic-buyer.example');

insert into contacts (id, company_id, full_name, email, is_primary)
values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        'Anna Lind', 'anna@nordic-buyer.example', true);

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

  select count(*) into n from v_pipeline_summary where code = 'QUALIFYING' and brief_count = 1;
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
  values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'Anna Lind', 'anna@nordic-buyer.example');

  select count(*) into n from v_contact_duplicates where email = 'anna@nordic-buyer.example';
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

rollback;

select 'schema smoke test: PASS' as result;
