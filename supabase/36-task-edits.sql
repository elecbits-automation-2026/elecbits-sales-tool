-- ═══════════════════════════════════════════════════════════════════════════
-- WHO CHANGED THIS TASK, AND FROM WHAT.
-- Run after 12-phase1.sql. Idempotent. Safe to re-run.
--
-- The deal room already let anyone reassign a task and move its date, with
-- two dropdowns and no record. That is the right amount of friction — work
-- gets handed over and dates slip, and making people ask an admin for that
-- would only mean the board stops matching reality. What was missing is the
-- other half: a task could be moved off your name onto somebody else's, or
-- its date pushed a week, and nothing anywhere said it had happened or who
-- did it. "I never agreed to that" had no answer.
--
-- So every edit appends a line here. Who, when, which field, what it was,
-- what it became.
--
-- A JSONB ARRAY ON THE ROW, not a table. The alternative was
-- sales.task_edits with a foreign key, which is the textbook answer and
-- wrong for this: the log is read in exactly one place, always for one task
-- already loaded, never aggregated and never queried across tasks. A table
-- would add a join and a second fetch to every task list in the app to
-- serve a panel that opens on one row at a time. If it ever needs to answer
-- "show me every reassignment last month", it earns a table then.
--
-- Capped at 40 entries in the app, newest kept. A task edited forty times
-- has a bigger problem than its audit trail, and an unbounded array on a
-- row that syncs on every keystroke is a row that gets slower forever.
-- ═══════════════════════════════════════════════════════════════════════════

alter table sales.tasks
  add column if not exists edits jsonb not null default '[]'::jsonb;

comment on column sales.tasks.edits is
  'Append-only log of changes to this task: [{at, by, field, from, to}].
   Written by the app whenever the title, assignee, due date or project is
   changed after creation. Newest last; the app keeps the most recent 40.
   Not an authorisation record — anyone may edit a task, deliberately — it
   exists so a change has a name and a time against it.';

select 'tasks'            as t, count(*)::text as n from sales.tasks
union all select 'with an edit log', count(*)::text from sales.tasks
  where jsonb_array_length(coalesce(edits, '[]'::jsonb)) > 0;
