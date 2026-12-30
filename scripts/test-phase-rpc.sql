-- Integration tests for sales.move_phase — run against an ISOLATED database.
--   npm run test:rpc    (see scripts/test-phase-rpc.mjs for the harness)
-- Every case here is an authorization or qualification rule the browser
-- cannot be trusted to enforce.
\set ON_ERROR_STOP off
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.t(name text, cond boolean) returns void
  language plpgsql as $$ begin
  raise notice '%  %', case when cond then 'PASS' else 'FAIL' end, name;
end $$;

create or replace function pg_temp.fails(name text, sql text, want text) returns void
  language plpgsql as $$ declare msg text; begin
  begin execute sql; msg := '(no error)';
  exception when others then msg := SQLERRM; end;
  raise notice '%  %   [%]',
    case when msg ilike '%' || want || '%' then 'PASS' else 'FAIL' end, name, msg;
end $$;

-- ── identity ──────────────────────────────────────────────────────────────
select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000002',false);  -- the agent
select pg_temp.t('an agent resolves to a sales identity',
  sales.auth_person_id() = '22222222-2222-2222-2222-222222222222');
select pg_temp.t('an agent is not a sales admin', sales.is_sales_admin() = false);
select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000001',false);  -- the admin
select pg_temp.t('an admin IS a sales admin', sales.is_sales_admin() = true);
select set_config('test.uid','00000000-0000-0000-0000-0000000000ff',false);  -- a stranger
select pg_temp.t('an unknown login resolves to nothing', sales.auth_person_id() is null);

-- ── AUTHORIZATION ─────────────────────────────────────────────────────────
select pg_temp.fails('an unknown login cannot move a phase',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','warm','conversion','the client replied on 3 Dec')$$,
  'no sales identity');

select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000002',false);
select pg_temp.fails('an AGENT cannot correct a phase',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','hot','correction','this was always hot, filed wrong at creation')$$,
  'only an admin may correct');
select pg_temp.fails('...not even a dept_head-shaped excuse: wrong kind is rejected',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','hot','fiddle','whatever')$$,
  'unknown move kind');

select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000003',false);  -- dept_head
select pg_temp.fails('a DEPT_HEAD cannot correct either, though is_sales_admin() says yes',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','hot','correction','reclassifying this one after review')$$,
  'only an admin may correct');

-- ── JUSTIFICATION ─────────────────────────────────────────────────────────
select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000001',false);  -- admin
select pg_temp.fails('a correction with a thin justification is refused',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','hot','correction','wrong')$$,
  'justification');
select pg_temp.fails('every move needs some reason',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','warm','conversion','x')$$,
  'needs a reason');

-- ── PHASE LEGALITY ────────────────────────────────────────────────────────
select pg_temp.fails('an invented phase is refused',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','luminous','conversion','they liked the colour')$$,
  'unknown phase');
select pg_temp.fails('a missing deal is refused',
  $$select sales.move_phase('00000000-0000-0000-0000-0000000000aa','warm','conversion','the client replied on 3 Dec')$$,
  'no such deal');

-- ── QUALIFICATION, RE-CHECKED SERVER-SIDE ─────────────────────────────────
select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000002',false);  -- agent
select pg_temp.t('the record proves nothing on a bare deal',
  cardinality(sales.phase_criteria_met('dddd0000-0000-0000-0000-00000000000d')) = 0);
select pg_temp.fails('a claim the record does not support is REFUSED',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','warm','conversion',
      'the client replied on 3 Dec', false, 'ai_confirmed',
      '{"server_checked":["warm.client_response"]}'::jsonb)$$,
  'does not support');

-- now make it true, and the same call must succeed
insert into sales.org_activities (org_id, direction, kind, body)
  values ('aaaa0000-0000-0000-0000-00000000000a','in','email','they replied');
select pg_temp.t('an inbound activity makes warm.client_response provable',
  'warm.client_response' = any (sales.phase_criteria_met('dddd0000-0000-0000-0000-00000000000d')));
select pg_temp.t('...and the same claim now goes through',
  (select to_temp from sales.move_phase('dddd0000-0000-0000-0000-00000000000d','warm','conversion',
      'the client replied on 3 Dec', false, 'ai_confirmed',
      '{"server_checked":["warm.client_response"]}'::jsonb)) = 'warm');

-- ── WHAT GETS WRITTEN ─────────────────────────────────────────────────────
select pg_temp.t('the deal is now warm',
  (select temperature from sales.deals where id='dddd0000-0000-0000-0000-00000000000d') = 'warm');
select pg_temp.t('the audit row records from, to, kind, decided and the author',
  (select from_temp='cold' and to_temp='warm' and kind='conversion' and decided='ai_confirmed'
          and by_id='22222222-2222-2222-2222-222222222222' and why is not null
     from sales.temperature_moves where deal_id='dddd0000-0000-0000-0000-00000000000d'));
select pg_temp.t('by_id is the CALLER, not whatever a browser claimed',
  (select by_id from sales.temperature_moves where deal_id='dddd0000-0000-0000-0000-00000000000d')
    = sales.auth_person_id());
select pg_temp.t('a repeat of the same move is a no-op, not a duplicate row',
  (select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','warm','conversion','the client replied on 3 Dec')) is null
  and (select count(*) from sales.temperature_moves where deal_id='dddd0000-0000-0000-0000-00000000000d') = 1);

-- ── TERMINAL PHASES ───────────────────────────────────────────────────────
select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000001',false);  -- admin
select to_temp as moved_to from sales.move_phase('dddd0000-0000-0000-0000-00000000000e','won','correction',
      'PO 4417 was received in October and never filed in the tool') \gset
select pg_temp.t('a correction into won returns to_temp = won', :'moved_to' = 'won');
select pg_temp.t('...sets stage = po',
  (select stage from sales.deals where id='dddd0000-0000-0000-0000-00000000000e') = 'po');
select pg_temp.t('...and dates the win in deal_moves, so wonAt() can read it',
  exists (select 1 from sales.deal_moves where deal_id='dddd0000-0000-0000-0000-00000000000e' and to_stage='po'));
select pg_temp.fails('coming BACK out of won without naming a live phase is refused',
  $$select sales.move_phase('dddd0000-0000-0000-0000-00000000000e','hot','correction',
      'the PO turned out to belong to a different project entirely')$$,
  'needs the live phase to restore');
select to_temp as back_to from sales.move_phase('dddd0000-0000-0000-0000-00000000000e','hot','correction',
      'the PO turned out to belong to a different project entirely', true, 'human',
      '{}'::jsonb, '[]'::jsonb, null, 'hot') \gset
select pg_temp.t('...and succeeds when it names one', :'back_to' = 'hot');
select pg_temp.t('...clearing stage back off po',
  (select stage from sales.deals where id='dddd0000-0000-0000-0000-00000000000e') = 'lead');
select pg_temp.t('...and restoring the named live phase',
  (select temperature from sales.deals where id='dddd0000-0000-0000-0000-00000000000e') = 'hot');
select pg_temp.t('the retraction is recorded as such',
  (select retract from sales.temperature_moves
     where deal_id='dddd0000-0000-0000-0000-00000000000e' order by at desc limit 1) = true);
