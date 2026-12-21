-- ═══════════════════════════════════════════════════════════════════════════
-- 37-task-read-policy.sql — enforce task visibility IN THE DATABASE
--
-- Run STEP 1 and STEP 2 together, in this order, in the Supabase SQL editor.
-- STEP 3 is a separate piece of work and is commented out; read why below.
--
-- WHAT THIS FIXES
--   select polname, pg_get_expr(polqual, polrelid) from pg_policy
--    where polrelid = 'sales.tasks'::regclass;
--   -- tasks_read  -> true      <-- every signed-in user reads every task
--   -- tasks_write -> true      <-- and can rewrite or delete any of them
--
-- `using (true)` means an agent's browser is handed all 160 task rows and
-- the Mine / Team split is a presentation choice. Anyone with devtools can
-- read the lot. This replaces the read policy with the product's own
-- visibility rule, so the database stops serving rows the UI never shows.
--
-- THE RULE, AND WHY EACH CLAUSE IS THERE
--   assignee or author        — My Tasks (Mine), the Scrum panel, and the
--                               dashboard's "since your scrum" cards, which
--                               are already assignee-or-author scoped.
--   on the task's deal        — the Deal Room task list. An agent can only
--                               open a deal they own or second (mayOpen in
--                               src/App.tsx), so this is exactly the set.
--   owns the task's company   — the Company tab's contributor list.
--   company has a deal I'm on — belongsToDeal() falls back to the lone-deal
--                               rule for a task with a company but no deal,
--                               so such a task shows in that deal room.
--                               No row matches this today; it is here so the
--                               policy keeps matching the code.
--   is_sales_admin()          — admin and dept_head keep the full read. The
--                               Team overview depends on it.
--
-- MEASURED AGAINST PRODUCTION BEFORE WRITING (read-only, 160 task rows):
--   Garvit, Nikhil, Saurav, Varun  (admin)  160 -> 160   unchanged
--   Shreya                         (agent)  160 ->  54
--   Vinay Solanki                  (agent)  160 ->  40
--   Rishabh                        (agent)  160 ->  28
--   kunal                          (agent)  160 ->  11
--   Harsh Saini                    (agent)  160 ->   4
--   Javad                          (agent)  160 ->   1
--   ankita                         (agent)  160 ->   0   (owns no task today)
-- Every person on the roster has core.people.auth_id populated, so the
-- identity lookup resolves for all of them.
--
-- WHY NO APPLICATION CHANGE IS NEEDED
-- syncTasks() in src/lib/data.ts is UPSERT-ONLY — it never prunes, by
-- design, because tasks are created by everyone from everywhere. A client
-- holding fewer rows therefore cannot delete anyone else's work. Nothing in
-- the UI shows a non-admin a task outside the rule above, so no screen
-- loses a row it was displaying. The one real effect: cross-team duplicate
-- detection (openTaskDupe) only sees what the reader can see.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── STEP 1 — the identity lookup ─────────────────────────────────────────
-- Mirrors is_sales_admin()'s coalesce(auth_id, id), so a person whose
-- auth_id was never backfilled still resolves if their row id IS the auth
-- uid. Safe on its own: nothing reads it until step 2.
create or replace function sales.auth_person_id() returns uuid
  language sql stable security definer set search_path = sales, core, public as $$
  select p.id from core.people p where coalesce(p.auth_id, p.id) = auth.uid() limit 1;
$$;
revoke all on function sales.auth_person_id() from public;
grant execute on function sales.auth_person_id() to authenticated;

-- ─── STEP 2 — the read policy ─────────────────────────────────────────────
drop policy if exists tasks_read on sales.tasks;
create policy tasks_read on sales.tasks for select to authenticated
  using (
    sales.is_sales_admin()
    or assignee_id = sales.auth_person_id()
    or author_id   = sales.auth_person_id()
    or exists (select 1 from sales.deals d
                where d.id = sales.tasks.deal_id
                  and (d.owner_id = sales.auth_person_id()
                    or d.secondary_owner_id = sales.auth_person_id()))
    or exists (select 1 from core.orgs o
                where o.id = sales.tasks.org_id
                  and o.owner_id = sales.auth_person_id())
    or (sales.tasks.deal_id is null
        and exists (select 1 from sales.deals d
                     where d.org_id = sales.tasks.org_id
                       and (d.owner_id = sales.auth_person_id()
                         or d.secondary_owner_id = sales.auth_person_id())))
  );

-- ─── VERIFY, straight after running the two steps above ───────────────────
-- 1. The policy is in force and reads as intended:
--      select polname, pg_get_expr(polqual, polrelid) as using_expr
--        from pg_policy where polrelid = 'sales.tasks'::regclass;
-- 2. Nothing was lost — this must still be 160, or whatever it was:
--      select count(*) from sales.tasks;
--    (This runs as the service role, which bypasses RLS. That is the point:
--     the rows are all still there, they are just no longer all served.)
-- 3. Then open the app as an admin and as one agent. The admin's Team
--    overview must still total every task; the agent's own list must be
--    unchanged from before. If an agent's screen is empty where it was not,
--    roll back with the one line below and say so.

-- ─── ROLLBACK, if anything looks wrong ────────────────────────────────────
--   drop policy if exists tasks_read on sales.tasks;
--   create policy tasks_read on sales.tasks for select to authenticated using (true);
-- Instant, and it restores exactly today's behaviour. No data is touched by
-- either direction — a policy only decides which existing rows are served.

-- ═══════════════════════════════════════════════════════════════════════════
-- ─── STEP 3 — THE WRITE POLICY. NOT READY. DO NOT UNCOMMENT. ──────────────
--
-- tasks_write is `for all using (true) with check (true)`, so any signed-in
-- user can edit or delete any task. The UI makes delete admin-only; the
-- database does not. That is the larger hole, and it cannot be closed with a
-- policy alone:
--
-- syncTasks() upserts the client's ENTIRE task array in one statement. A
-- with-check clause is evaluated per row, and one failing row fails the
-- whole statement — so the first time anyone reassigns a task to someone
-- else on a deal they are not on, that single row would fail the check and
-- take every unrelated edit in the same save down with it. The error
-- surfaces as a generic save failure with no indication which row caused it.
--
-- The prerequisite is a write path that sends only the rows it changed.
-- Until syncTasks does that, tightening this trades a privacy hole for a
-- data-integrity one.
--
-- drop policy if exists tasks_write on sales.tasks;
-- create policy tasks_write on sales.tasks for all to authenticated
--   using (same predicate as tasks_read) with check (same predicate);
-- ═══════════════════════════════════════════════════════════════════════════
