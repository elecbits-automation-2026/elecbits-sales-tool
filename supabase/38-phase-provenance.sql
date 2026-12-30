-- ═══════════════════════════════════════════════════════════════════════════
-- 38-phase-provenance.sql — phase transitions with provenance, and one door
--
-- SAFE TO RUN ON A LIVE DATABASE, in this order, as one script. It adds
-- columns with defaults, backfills 20 existing rows, and creates one function
-- and one trigger. It changes NO deal's phase: there is no UPDATE of
-- sales.deals anywhere in this file.
--
-- Run STEPS 1-4 together. STEP 5, the trigger, is the only part that can
-- affect unrelated work; it is last, and the note above it says how to undo it.
--
-- WHAT IT FIXES
-- 1. `decided` answers WHO decided a move (ai | human | ai_confirmed). It
--    cannot answer WHAT THE MOVE WAS, and the two are orthogonal: a correction
--    can be AI-assisted and a conversion can be waved through. Today the app
--    writes decided='human' for a gate that PASSED and for one that was
--    skipped, so a genuine conversion and a bypass are indistinguishable.
-- 2. Nothing stops a browser writing a phase move directly. sales.deals and
--    sales.temperature_moves both carry `for all to authenticated using (true)
--    with check (true)`, and the anon key is in the browser.
-- 3. by_id is whatever the client sends, so any user can attribute a move to a
--    colleague.
-- 4. setTemperature writes the deal row and the audit row as two separate
--    statements — the second can fail and leave a phase change with no trail.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── STEP 0 — A DEPENDENCY THIS FILE USED TO ASSUME ───────────────────────
-- sales.move_phase() in step 4 reads the caller from sales.auth_person_id().
-- That function ships in 37-task-read-policy.sql, and on a database where that
-- file has not been run it DOES NOT EXIST — so every call to move_phase fails
-- with "function sales.auth_person_id() does not exist" and the app falls back
-- to the old client-side write on every phase change, silently, without any of
-- the server-side rules this migration exists to enforce.
--
-- That is exactly what happened when steps 1-4 were first applied to
-- production, and it was only caught because the verification query listed the
-- functions it expected to find. Created here so this file stands alone.
--
-- This is step 1 of 37-task-read-policy.sql and nothing more. That file
-- documents it as safe in isolation: it only reads. The policy change which
-- depends on it — narrowing task visibility — is NOT here and is unaffected.
create or replace function sales.auth_person_id() returns uuid
  language sql stable security definer set search_path = sales, core, public as $$
  select p.id from core.people p where coalesce(p.auth_id, p.id) = auth.uid() limit 1;
$$;
revoke all on function sales.auth_person_id() from public;
grant execute on function sales.auth_person_id() to authenticated;

-- ─── STEP 1 — PROVENANCE COLUMNS ──────────────────────────────────────────
alter table sales.temperature_moves
  add column if not exists kind text not null default 'conversion';
alter table sales.temperature_moves drop constraint if exists temperature_moves_kind_check;
alter table sales.temperature_moves add constraint temperature_moves_kind_check
  check (kind in ('conversion','regression','correction','reading'));
comment on column sales.temperature_moves.kind is
  'conversion = sold its way here · regression = genuinely cooled · correction = admin fixing a mis-filing · reading = an AI reassessment, not a sales event. Conversions alone count in conversion ratios.';

-- "It cooled" and "it was never there" are different facts about the same
-- backward move. Only the second un-reaches a phase, so only the second may
-- remove it from a funnel denominator.
alter table sales.temperature_moves
  add column if not exists retract boolean not null default false;
comment on column sales.temperature_moves.retract is
  'true = the deal was never in the phases above to_temp, so remove those marks. false = it really was there and has moved back.';

-- What the gate was shown. The uploaded bytes go to the AI and are not stored
-- anywhere, so without this the audit row cannot name its own evidence.
alter table sales.temperature_moves
  add column if not exists attachments jsonb not null default '[]'::jsonb;
comment on column sales.temperature_moves.attachments is
  'Manifest only: [{name, mime, bytes, sha256}]. The files themselves are not stored — see the attachment limits disclosed in the UI.';

-- Which qualification criteria were met, and which were waived, at decision
-- time. Stored so the audit survives a later edit of src/lib/phases.ts.
alter table sales.temperature_moves
  add column if not exists criteria jsonb not null default '{}'::jsonb;
comment on column sales.temperature_moves.criteria is
  '{met:[id], unmet:[id], server_checked:[id], rules:1} as judged when the move was written.';

create index if not exists temperature_moves_kind_idx
  on sales.temperature_moves(kind, at desc);

-- ─── STEP 2 — BACKFILL THE EXISTING ROWS ──────────────────────────────────
-- 4 rows written by the Deal Room reassessment (decided='ai') are AI readings,
-- not sales events, and must not sit in a conversion numerator.
-- The other 16 are IRRECOVERABLY AMBIGUOUS: a passed gate and "skip the chat"
-- both wrote decided='human'. They are called conversions because that is what
-- the dashboard already counts them as — changing them would rewrite reported
-- history on a guess. Every conversion figure covering data before this
-- migration is only as honest as that, and the UI says so.
update sales.temperature_moves
   set kind = case when decided = 'ai' then 'reading' else 'conversion' end
 where kind = 'conversion';

-- ─── STEP 3 — THE SERVER-CHECKABLE HALF OF QUALIFICATION ──────────────────
-- Re-runs, in SQL, the criteria probes whose answer is in the database. The
-- prose criteria (a commercial signal, a decision timeline, what was agreed,
-- the PO value) are human or model judgements and are NOT claimed here — the
-- function returns the ids it could check, so the audit row records exactly
-- which half was verified by the server and which was taken on trust.
--
-- Kept in step with src/lib/phases.ts by scripts/test-phase-rpc.mjs, which
-- runs the same fixtures through both and fails if they disagree.
create or replace function sales.phase_criteria_met(p_deal uuid)
  returns text[] language sql stable security definer
  set search_path = sales, core, public as $$
  select coalesce(array_agg(id), '{}'::text[]) from (
    -- warm.client_response — the client said something back
    select 'warm.client_response' as id where exists (
      select 1 from sales.org_activities a
       where a.org_id = (select org_id from sales.deals where id = p_deal)
         and a.direction = 'in')
      or exists (select 1 from sales.commitments m
                  where m.org_id = (select org_id from sales.deals where id = p_deal)
                    and m.side is not null and m.side <> 'us')
    union all
    -- warm.named_stakeholder — a contact on THIS project, not the company default
    select 'warm.named_stakeholder' where exists (
      select 1 from core.contacts c join sales.deals d on d.contact_id = c.id
       where d.id = p_deal and coalesce(btrim(c.name), '') <> '')
    union all
    -- warm.requirement_outline — real text, not a stub
    select 'warm.requirement_outline' where exists (
      select 1 from sales.deals d where d.id = p_deal and length(coalesce(d.context, '')) > 80)
    union all
    -- rfq.requirement_gathering — a live link exists (rank >= 1, i.e. not closed)
    select 'rfq.requirement_gathering' where exists (
      select 1 from sales.rfq_links l where l.deal_id = p_deal and l.status <> 'closed')
    union all
    -- rfq.input_received — rank >= 3: answered, submitted or sanctioned
    select 'rfq.input_received' where exists (
      select 1 from sales.rfq_links l
       where l.deal_id = p_deal and l.status <> 'closed'
         and (l.status in ('submitted')
           or coalesce((l.response->>'_sanction')::boolean, false)
           or coalesce((l.response->>'_answered')::int, 0) > 0
           or coalesce(btrim(l.response->>'need'), '') <> ''))
  ) q;
$$;
revoke all on function sales.phase_criteria_met(uuid) from public;
grant execute on function sales.phase_criteria_met(uuid) to authenticated;

-- ─── STEP 4 — THE ONE DOOR ────────────────────────────────────────────────
-- SECURITY DEFINER, reading the caller from sales.auth_person_id() and never
-- from the browser. This is the architecture's own "function inward" rule,
-- already used by sales.upsert_person.
--
-- It enforces, server-side: who may correct a phase, that a correction carries
-- a written justification, that the phase is legal, that a same-phase move is
-- a no-op, and that any criterion the caller CLAIMS was met by the record is
-- actually met by the record. It writes the deal row, the audit row and (for
-- won/lost) the stage-history row in ONE transaction.
create or replace function sales.move_phase(
  p_deal        uuid,
  p_to          text,
  p_kind        text,
  p_why         text,
  p_retract     boolean default false,
  p_decided     text    default 'human',
  p_criteria    jsonb   default '{}'::jsonb,
  p_attachments jsonb   default '[]'::jsonb,
  p_evidence    text    default null,
  p_restore     text    default null      -- live phase to restore when leaving won/lost
) returns sales.temperature_moves
language plpgsql security definer set search_path = sales, core, public as $$
declare
  v_me      uuid;
  v_role    text;
  v_from    text;
  v_claimed text[];
  v_real    text[];
  v_bogus   text[];
  v_row     sales.temperature_moves;
begin
  v_me := sales.auth_person_id();
  if v_me is null then
    raise exception 'no sales identity for this login' using errcode = '42501';
  end if;
  select d.role into v_role from sales.people_detail d where d.person_id = v_me;

  if p_to not in ('cold','warm','rfq','hot','won','lost') then
    raise exception 'unknown phase %', p_to using errcode = '22023';
  end if;
  if p_kind not in ('conversion','regression','correction','reading') then
    raise exception 'unknown move kind %', p_kind using errcode = '22023';
  end if;

  -- AUTHORIZATION. Only an admin may correct. Deliberately `role = 'admin'`
  -- and NOT sales.is_sales_admin(), which also returns true for dept_head and
  -- ORs public.is_admin() — widening correction rights to roles nobody has
  -- audited for it. The UI gates on the same test, so the two agree.
  if p_kind = 'correction' and coalesce(v_role, '') <> 'admin' then
    raise exception 'only an admin may correct a phase' using errcode = '42501';
  end if;
  if p_kind in ('correction','regression') and length(btrim(coalesce(p_why, ''))) < 20 then
    raise exception 'a % needs a written justification of at least 20 characters', p_kind
      using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_why, ''))) < 8 then
    raise exception 'every phase move needs a reason' using errcode = '22023';
  end if;

  -- The phase of record, read the way phaseOfDeal reads it. `for update`
  -- serialises two tabs racing on the same deal.
  select case when d.lost then 'lost' when d.stage = 'po' then 'won'
              else coalesce(d.temperature, 'cold') end
    into v_from
    from sales.deals d where d.id = p_deal for update;
  if v_from is null then
    raise exception 'no such deal' using errcode = '22023';
  end if;
  if v_from = p_to then
    return null;                      -- a no-op, not an error: double submit
  end if;

  -- Leaving a terminal phase has to say where to. deals.temperature keeps its
  -- last live value while a deal is won, so without this the deal silently
  -- reappears at whatever it was before the win.
  if v_from in ('won','lost') and p_to not in ('won','lost')
     and coalesce(p_restore, '') not in ('cold','warm','rfq','hot') then
    raise exception 'moving out of % needs the live phase to restore', v_from
      using errcode = '22023';
  end if;

  -- QUALIFICATION. Anything the caller claims the RECORD proves is re-checked
  -- against the record. A claim the server cannot confirm is rejected rather
  -- than quietly dropped, because a false claim is how a gate gets talked past.
  -- Criteria the server cannot check are not claimable here at all; they are
  -- recorded in p_criteria.unmet / as model judgement.
  if p_kind in ('conversion','regression') then
    v_claimed := coalesce(array(select jsonb_array_elements_text(p_criteria->'server_checked')), '{}');
    if array_length(v_claimed, 1) > 0 then
      v_real := sales.phase_criteria_met(p_deal);
      select coalesce(array_agg(x), '{}') into v_bogus
        from unnest(v_claimed) x where not (x = any (v_real));
      if array_length(v_bogus, 1) > 0 then
        raise exception 'the record does not support: %', array_to_string(v_bogus, ', ')
          using errcode = '42501';
      end if;
    end if;
  end if;

  -- THE WRITE. One transaction: the deal, the audit row, and the stage
  -- history a win or a loss is dated from.
  perform set_config('sales.phase_move', 'on', true);

  update sales.deals d set
    temperature = case
      when p_to in ('cold','warm','rfq','hot') then p_to
      when p_to in ('won','lost') and p_restore in ('cold','warm','rfq','hot') then p_restore
      else d.temperature end,
    temperature_at = now(),
    temperature_why = p_why,
    stage = case when p_to = 'won' then 'po'
                 when v_from = 'won' then 'lead'
                 else d.stage end,
    lost = case when p_to = 'lost' then true
                when v_from = 'lost' then false
                else d.lost end,
    updated_at = now()
  where d.id = p_deal;

  -- wonAt() and lostAt() date a win or a loss from deal_moves, not from
  -- temperature_moves. Without this row a corrected win has no date, drops out
  -- of every windowed figure, and is counted by undatedWins.
  if p_to in ('won','lost') or v_from in ('won','lost') then
    insert into sales.deal_moves(deal_id, from_stage, to_stage, summary, author_id, at)
    values (p_deal,
            case when v_from = 'won' then 'po' else 'lead' end,
            case when p_to = 'won' then 'po' else 'lead' end,
            upper(p_kind) || ': ' || p_why, v_me, now());
  end if;

  insert into sales.temperature_moves
    (deal_id, from_temp, to_temp, why, evidence, decided, by_id, at, kind, retract, attachments, criteria)
  values
    (p_deal, v_from, p_to, p_why, p_evidence, p_decided, v_me, now(),
     p_kind, coalesce(p_retract, false), coalesce(p_attachments, '[]'::jsonb),
     coalesce(p_criteria, '{}'::jsonb))
  returning * into v_row;

  return v_row;
end $$;
revoke all on function sales.move_phase(uuid,text,text,text,boolean,text,jsonb,jsonb,text,text) from public;
grant execute on function sales.move_phase(uuid,text,text,text,boolean,text,jsonb,jsonb,text,text) to authenticated;

-- ─── STEP 5 — THE GUARD ───────────────────────────────────────────────────
-- This is the only part of this file that can affect unrelated work, and it
-- is deliberately narrow. TESTED IN AN ISOLATED POSTGRES AGAINST A REAL
-- syncDeals PAYLOAD before being written here.
--
-- WHAT IT GUARDS: temperature, temperature_at, temperature_why. Those three
-- are written by setTemperature and by nothing else — syncDeals (src/lib/
-- data.ts) upserts id, code, org_id, owner_id, value, stage, lost, lost_note,
-- product, contact_id, context, secondary_owner_id, created_at, updated_at,
-- and never the temperature columns. So an ordinary deal save cannot trip it.
--
-- WHAT IT DOES NOT GUARD: stage and lost. `stage` is how the ten declared
-- pipeline stages are stored and `lost` is set by the existing lost gate, both
-- through saveDeals, which sends whole rows. Guarding them would mean a deal
-- could not be edited at all until every one of those writers was rewritten.
-- Closing that half belongs with narrowing the deals write policy — its own
-- change, with its own test pass. Stated here rather than implied: a signed-in
-- user can still set stage='po' directly through PostgREST.
--
-- TO UNDO, if anything cannot save:
--   drop trigger if exists deals_phase_guard on sales.deals;
-- The column values are untouched by dropping it.
create or replace function sales.guard_phase_columns() returns trigger
  language plpgsql security definer set search_path = sales, core, public as $$
begin
  -- `is distinct from` and not `<>`: a whole-row upsert that echoes the value
  -- it loaded is not a change, and null handling must not make it look like one.
  if (new.temperature     is distinct from old.temperature)
  or (new.temperature_at  is distinct from old.temperature_at)
  or (new.temperature_why is distinct from old.temperature_why) then
    if coalesce(current_setting('sales.phase_move', true), '') <> 'on' then
      raise exception 'a phase is changed through sales.move_phase(), not by writing the column'
        using errcode = '42501',
              hint = 'The gate, the audit row and the justification all live in that function.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists deals_phase_guard on sales.deals;
create trigger deals_phase_guard before update on sales.deals
  for each row execute function sales.guard_phase_columns();
