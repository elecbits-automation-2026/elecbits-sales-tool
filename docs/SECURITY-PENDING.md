# Sales OS — pending security improvements

Open gaps in the database's own enforcement, as of 2026-12-30. Each entry says what is
exposed, why it is still open, and what closing it requires. Nothing here is theoretical:
every line was read from the live catalogue, not from the migration files, which in places
are stale.

Ordered by exposure, worst first.

---

## 1 · Every signed-in user can read every task row — OPEN

**What.** `sales.tasks` read policy is `using (true)` for role `authenticated`. An agent's
browser is handed all 155 task rows; the Mine / Team split in My Tasks is a presentation
choice. Anyone with devtools reads the lot.

**Why open.** The fix is written and reviewed — `supabase/37-task-read-policy.sql`, merged
in #104 — and has been deliberately left unapplied. It needs a decision, not more code.

**To close.** Run steps 1-2 of that file. Step 1 (`sales.auth_person_id()`) is **already
applied**, as a dependency of the phase migration. Only the policy replacement remains.
Measured effect, read-only, before it was shelved: the four admins keep all 160 rows;
agents drop to 54 / 40 / 28 / 11 / 4 / 1 / 0, matching exactly what each can already see
in the UI. No application change is needed — `syncTasks` is upsert-only and never prunes,
so a client holding fewer rows cannot delete anyone else's work.

**Risk of closing:** low, and measured. **Risk of leaving it:** every task in the company
is readable by every employee, including commercial notes in task details.

---

## 2 · Any signed-in user can rewrite or delete any task — OPEN

**What.** `sales.tasks` write policy is `for all using (true) with check (true)`. The UI
makes delete admin-only; the database does not. A crafted PostgREST call can edit or delete
any task belonging to anyone.

**Why open.** It cannot be closed with a policy alone. `syncTasks` upserts the client's
**entire** task array in one statement, and a `with check` clause is evaluated per row — so
the first row that failed the check would fail the whole statement and take every unrelated
edit in the same save with it, surfacing as a generic save failure naming nothing.

**To close.** First change the write path to send only the rows it touched; then mirror the
read predicate in the write policy. Two changes, in that order, each with its own test pass.

---

## 3 · `stage` and `lost` can be written directly, bypassing the phase gate — OPEN

**What.** `deals_phase_guard` (applied 2026-12-30) stops direct writes to `temperature`,
`temperature_at` and `temperature_why`. It does **not** cover `stage` or `lost`, so a
signed-in user can set `stage = 'po'` straight through PostgREST and mark a deal won without
passing the gate, without a justification and without an audit row.

**Why open.** `stage` is how the ten declared pipeline stages are stored and `lost` is set by
the existing lost gate, both through whole-row `saveDeals` writes. Guarding them today would
mean a deal could not be edited at all until every one of those writers was rewritten.

**To close.** Route the won and lost paths through `sales.move_phase()` — which already
handles both, including the `deal_moves` row a win is dated from — then extend the guard to
those two columns. The RPC is in place; what remains is moving the remaining client writers
onto it.

**Partial mitigation already in force:** a win reached this way carries no
`temperature_moves` row, so it is visible as an anomaly — `undatedWins()` already discloses
won deals that cannot be dated.

---

## 4 · `sales.deals` is readable and writable by every signed-in user — OPEN

**What.** `deals_read` and `deals_write` are both `using (true)`. Pipeline visibility is
enforced entirely in the client.

**Why open.** Narrowing it is the "complete" version of item 3 and touches a dozen call
sites that write deals through `saveDeals` / `patchDeal`.

**To close.** Its own change, after item 3, with a per-screen regression pass.

---

## 5 · The AI verdict cannot be validated server-side — ACCEPTED, NOT CLOSEABLE

**What.** `sales.move_phase()` verifies who the caller is, which phase they are moving to,
that a justification exists and meets its length floor, and re-checks every criterion the
caller claims **the record** proves. It cannot verify the model's judgement: the
conversation runs in the browser against `api/claude.js`.

**Status.** Accepted by design and labelled honestly. `decided = 'ai_confirmed'` records only
that a gate emitted a verdict — never that the evidence was sufficient. The four prose
criteria (a commercial signal, a decision timeline, what was agreed, the PO value) carry no
probe at all, and tests assert they never acquire one.

---

## 6 · Uploaded evidence is not stored — ACCEPTED, DISCLOSED

**What.** Images and PDFs under 4 MB are sent to the AI and dropped. The audit row keeps a
manifest of names and types; the bytes are not retained anywhere. Anything else — a `.msg`
email, a `.docx` MoM, a PDF over 4 MB — is refused at the point of attachment with a reason.

**Previously worse:** such files were silently discarded while the user believed they had
attached. That is fixed; the limitation itself is not.

**To close.** A private Supabase Storage bucket with a read policy restricted to the deal's
own people. Note that `21-recordings-bucket.sql` is **not** a safe model to copy: its SELECT
policy is `using (bucket_id = 'sales-recordings')` for all authenticated users, so copying it
would make every uploaded PO listable by anyone signed in.

---

## 7 · `decided = 'human'` on 16 historical rows is irrecoverably ambiguous — ACCEPTED

**What.** Before provenance existed, a gate that passed and the old "skip the chat" bypass
both wrote `decided = 'human'`. Those 16 rows cannot now be told apart and are counted as
conversions, because that is what the dashboard has always counted them as.

**Status.** Rewriting reported history on a guess would be worse. The funnel note says so on
screen. Every conversion figure covering pre-2026-12-30 data carries this caveat.

---

## Applied, for the record

| | |
|---|---|
| `sales.auth_person_id()` | 2026-12-30 |
| `38-phase-provenance.sql` steps 1-4 | 2026-12-30 |
| `38-phase-provenance.sql` step 5 (`deals_phase_guard`) | 2026-12-30 |
| `37-task-read-policy.sql` | **not applied** |

Rollback for the guard: `drop trigger if exists deals_phase_guard on sales.deals;`
