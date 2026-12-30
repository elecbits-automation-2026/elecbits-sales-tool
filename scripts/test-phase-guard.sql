-- The guard trigger vs. ORDINARY DEAL EDITING. Run against an isolated
-- database. The question this file answers is the one that decides whether the
-- trigger may ship: can the app still save a deal?
--
-- The payloads below are the exact column list syncDeals() upserts
-- (src/lib/data.ts) — not a simplified stand-in. If this file passes and
-- production then cannot save a deal, the payload here was wrong.
\set ON_ERROR_STOP off
create or replace function pg_temp.t(name text, cond boolean) returns void
  language plpgsql as $$ begin
  raise notice '%  %', case when cond then 'PASS' else 'FAIL' end, name; end $$;
create or replace function pg_temp.works(name text, sql text) returns void
  language plpgsql as $$ begin
  begin execute sql; raise notice 'PASS  %', name;
  exception when others then raise notice 'FAIL  %   [%]', name, SQLERRM; end;
end $$;
create or replace function pg_temp.blocked(name text, sql text, want text) returns void
  language plpgsql as $$ declare msg text; begin
  begin execute sql; msg := '(allowed!)';
  exception when others then msg := SQLERRM; end;
  raise notice '%  %   [%]', case when msg ilike '%'||want||'%' then 'PASS' else 'FAIL' end, name, msg;
end $$;

select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000002',false);

-- ── 1. THE WHOLE-ROW UPSERT syncDeals ACTUALLY SENDS ──────────────────────
-- Every column, in the order data.ts builds them, echoing the values already
-- in the row. This is what happens on every edit of a value, product, context
-- or owner, and on deal creation.
select pg_temp.works('syncDeals'' whole-row upsert still saves', $$
  insert into sales.deals (id, code, org_id, owner_id, value, stage, lost, lost_note,
                           product, contact_id, context, secondary_owner_id, created_at, updated_at)
  select id, code, org_id, owner_id, value, stage, lost, lost_note,
         product, contact_id, context, secondary_owner_id, created_at, now()
    from sales.deals where id = 'dddd0000-0000-0000-0000-00000000000d'
  on conflict (id) do update set
    code = excluded.code, org_id = excluded.org_id, owner_id = excluded.owner_id,
    value = excluded.value, stage = excluded.stage, lost = excluded.lost,
    lost_note = excluded.lost_note, product = excluded.product,
    contact_id = excluded.contact_id, context = excluded.context,
    secondary_owner_id = excluded.secondary_owner_id, updated_at = excluded.updated_at
$$);

-- ── 2. THE ORDINARY EDITS THAT MUST KEEP WORKING ──────────────────────────
select pg_temp.works('editing the value', $$update sales.deals set value = 750000 where code='EB-T-0001'$$);
select pg_temp.works('editing the product name', $$update sales.deals set product = 'UPS Wifi Dongle' where code='EB-T-0001'$$);
select pg_temp.works('editing the project context', $$update sales.deals set context = 'long background' where code='EB-T-0001'$$);
select pg_temp.works('reassigning the owner', $$update sales.deals set owner_id = '11111111-1111-1111-1111-111111111111' where code='EB-T-0001'$$);
select pg_temp.works('adding a secondary owner', $$update sales.deals set secondary_owner_id = '22222222-2222-2222-2222-222222222222' where code='EB-T-0001'$$);
select pg_temp.works('moving through the ten declared stages', $$update sales.deals set stage = 'quote_lld' where code='EB-T-0001'$$);
select pg_temp.works('marking a deal lost through the existing gate', $$update sales.deals set lost = true, lost_note = 'went elsewhere' where code='EB-T-0001'$$);
select pg_temp.works('un-marking it', $$update sales.deals set lost = false where code='EB-T-0001'$$);
select pg_temp.works('bumping updated_at alone', $$update sales.deals set updated_at = now() where code='EB-T-0001'$$);
select pg_temp.works('creating a brand new deal', $$
  insert into sales.deals (code, org_id, owner_id, value, stage)
  values ('EB-T-0003','aaaa0000-0000-0000-0000-00000000000a','22222222-2222-2222-2222-222222222222',10,'lead')$$);
-- An upsert that echoes the temperature it loaded must NOT look like a change.
select pg_temp.works('a row echoing its own temperature is not a change', $$
  update sales.deals set temperature = temperature, value = value + 1 where code='EB-T-0001'$$);
-- A legacy row whose temperature was never set. Echoing null must not read as
-- a change, or every save of such a deal would be refused. (Setting it TO null
-- is a different thing and IS blocked — see the next section.)
insert into sales.deals (code, org_id, owner_id, value, stage, temperature)
  values ('EB-T-0004','aaaa0000-0000-0000-0000-00000000000a','22222222-2222-2222-2222-222222222222',10,'lead',null);
select pg_temp.works('...and a row whose temperature is already null still saves', $$
  update sales.deals set temperature = temperature, value = 2 where code='EB-T-0004'$$);
select pg_temp.blocked('clearing a phase to null is itself a phase write',
  $$update sales.deals set temperature = null where code='EB-T-0001'$$,
  'sales.move_phase');

-- ── 3. WHAT THE GUARD MUST BLOCK ──────────────────────────────────────────
select pg_temp.blocked('writing the phase column directly is refused',
  $$update sales.deals set temperature = 'hot' where code='EB-T-0001'$$,
  'sales.move_phase');
select pg_temp.blocked('...and so is back-dating the phase',
  $$update sales.deals set temperature_at = now() - interval '30 days' where code='EB-T-0001'$$,
  'sales.move_phase');
select pg_temp.blocked('...and rewriting the justification',
  $$update sales.deals set temperature_why = 'because I said so' where code='EB-T-0001'$$,
  'sales.move_phase');
select pg_temp.blocked('a bulk sweep of every deal is refused too',
  $$update sales.deals set temperature = 'hot'$$,
  'sales.move_phase');

-- ── 4. AND WHAT IT MUST LET THROUGH ───────────────────────────────────────
select set_config('test.uid','aaaaaaaa-0000-0000-0000-000000000001',false);
select pg_temp.works('the RPC itself passes the guard', $$
  select sales.move_phase('dddd0000-0000-0000-0000-00000000000d','hot','correction',
    'filed as cold at creation, the client had already shared specs')$$);
select pg_temp.t('...and the phase really changed',
  (select temperature from sales.deals where id='dddd0000-0000-0000-0000-00000000000d') = 'hot');
-- The flag is transaction-local, so it cannot leak into the next statement.
select pg_temp.blocked('the RPC''s permission does not leak to the next write',
  $$update sales.deals set temperature = 'cold' where code='EB-T-0001'$$,
  'sales.move_phase');
