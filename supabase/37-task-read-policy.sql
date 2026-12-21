-- ═══════════════════════════════════════════════════════════════════════════
-- 37-task-read-policy.sql — enforce task visibility IN THE DATABASE
--
-- DO NOT RUN THIS YET. Read the warning first.
--
-- WHY THIS FILE EXISTS
-- The admin Team Task Overview restricts company-wide task visibility in the
-- UI. That gate is real for the screen, and it is NOT real for the data:
--
--   select polname, pg_get_expr(polqual, polrelid)
--     from pg_policy where polrelid = 'sales.tasks'::regclass;
--   -- tasks_read  -> true
--   -- tasks_write -> true
--
-- `using (true)` means every signed-in user can already select every task
-- row, and could before this feature existed. The Mine / Team split has
-- always been a presentation choice. Anyone with browser devtools can read
-- the same rows either way.
--
-- WHY IT IS NOT APPLIED
-- Narrowing the read policy on its own BREAKS THE APP. src/lib/data.ts loads
-- the whole tasks array once and hands it to every screen — the Deal Room's
-- task list, the Scrum panel, the pipeline's next-action line, the dashboard.
-- Narrow the read and those screens quietly empty for everyone who is not an
-- admin, with no error to explain why. syncTasks() then upserts that same
-- array back, so a short read turns into a destructive write.
--
-- So this is a change with its own regression pass across every consumer,
-- not a line to paste into the SQL editor. It is written out here so the gap
-- is recorded rather than assumed closed.
--
-- WHAT IT NEEDS FIRST
--   1. A mapping from auth.uid() to sales/core.people.id. Nothing in the
--      schema provides one today; core.people.auth_id is the column, but it
--      is not populated for everyone (pm@se.com is null right now).
--   2. Every read path changed to tolerate a partial task list, or scoped
--      per screen instead of loaded wholesale.
--   3. syncTasks reworked so an agent's save cannot prune rows it was never
--      allowed to read.
-- ═══════════════════════════════════════════════════════════════════════════

-- Step 1 — the identity mapping the policy needs.
-- Safe on its own: it only reads, and nothing depends on it yet.
create or replace function sales.auth_person_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select p.id from core.people p where p.auth_id = auth.uid() limit 1;
$$;
revoke all on function sales.auth_person_id() from public;
grant execute on function sales.auth_person_id() to authenticated;

-- Step 2 — THE BREAKING PART. Do not run until 2 and 3 above are done.
-- Left commented on purpose.
--
-- drop policy if exists tasks_read on sales.tasks;
-- create policy tasks_read on sales.tasks for select to authenticated
--   using (
--     assignee_id = sales.auth_person_id()
--     or author_id = sales.auth_person_id()
--     or sales.is_sales_admin()
--   );
--
-- Writes are a separate problem: tasks_write is `using (true) with check
-- (true)`, so any signed-in user can edit or delete any task. Tightening it
-- has to come after syncTasks stops upserting the whole array.

-- Verify what is actually in force, before and after:
--   select polname, polcmd,
--          pg_get_expr(polqual, polrelid)      as using_expr,
--          pg_get_expr(polwithcheck, polrelid) as check_expr
--     from pg_policy where polrelid = 'sales.tasks'::regclass;
