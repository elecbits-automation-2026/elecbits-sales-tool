# The database, and the order it goes in

One database — `eb-core-database-1` — shared with the ODM PMS and the other
Elecbits tools. This tool owns the `sales` schema and nothing else. `core` is
the company's; we fill gaps in it and never claim it.

```
        sales  ──── raises a request ────►  ulm  ──── sanctions ────►  pms
          │                                                             │
          └──────────────── both read ────► core ◄─────────────────────┘
                        people · orgs · numbering · contacts
```

**The one rule: every tool reads `core`; no tool reads another tool's schema.**
Sales reaches ULM through exactly two objects — the `core.intake` view (outward)
and `sales.settle_request()` (inward). There is no write path from here into
`core.projects`, and there must never be one: ULM decides what becomes a
project, not sales.

---

## Run order

Every file is idempotent — re-running one changes nothing. The `RUN-THIS-*`
files are concatenations of the numbered ones, in dependency order, meant to be
pasted into the SQL editor as a single transaction: if any statement fails the
whole thing rolls back and the database is untouched.

| Step | Run | What it does |
|---|---|---|
| 1 | **`RUN-THIS-phase0.sql`** | The whole cut-over, six parts (see below) |
| 2 | *Settings → API → Exposed schemas:* add `core` and `sales` | Or PostgREST answers 404 for everything |
| 3 | *Authentication → Providers → Email:* **Confirm email OFF** | The app's sign-in-or-create onboarding cannot work with it on |
| 4 | **`RUN-THIS-phase2.sql`** | tasks, LLDs, question sets, task gate, chats, account plan, company chat |
| 5 | **`17-task-states.sql`** | ⚠️ **not in any bundle — run it by hand** |
| 6 | **`RUN-THIS-phase3.sql`** | scrum call + transcripts, client comms |
| 7 | **`20-scrum-parity.sql`** | `steps` + `conditions` on `sales.tasks` — the scrum organiser writes both |
| 8 | **`21-recordings-bucket.sql`** | private `sales-recordings` bucket, for call audio the notetaker missed |
| 9 | **`22-task-stage.sql`** | `stage` on `sales.tasks` — which pipeline stage a task advances |
| 10 | **`23-pipeline-brain.sql`** | dynamic per-deal stage plans, judged temperature + history, the committed next step, requirement jsonb on requests, Scrum Master sessions |
| 11 | **`24-rfq-links.sql`** | the shareable RFQ link (`sales.rfq_links`, served publicly via /api/rfq) + the cold/warm/rfq/hot phase values |
| 12 | **`25-service-role-grants.sql`** | schema usage + table grants for `service_role` — without it the public RFQ page gets "permission denied for schema sales" |
| 13 | **`26-overtake.sql`** | `overtake` on `sales.requests` — the ULM's full/semi overtake decision once a deal reaches RFQ |
| 14 | **`27-capacity.sql`** | `capacity` on `sales.people_detail` — the ODM CAP column (used/max on Resources) |
| 15 | **`28-task-sources.sql`** | widens `tasks_source_check` for the `stage` (phase kickoff) and `step` (generated from the committed step) task origins |
| 16 | **`29-memory-vectors.sql`** | the DMP brain: `vector` extension, `sales.memory_chunks` (pgvector 512), `match_memory` + full-text fallback — fed by /api/memory from the Drive DMP folder |
| 17 | **`30-sop-ids.sql`** | SOP v2.0 IDs: `sales.sop_counters` + `next_sop_id()` (EB-C-YY-nnnn, January reset, floored at the master register) and `sales.intake_sessions` — the save-progress store for the chat that creates a client |
| 18 | **`31-deal-product.sql`** | `product` on `sales.deals` — the two or three words naming what a deal is for, so several live deals on one company are told apart on the board |
| 19 | **`32-deal-contacts.sql`** | `contact_id` + `context` on `sales.deals`, `sales.upsert_contact`/`delete_contact` (SECURITY DEFINER, the sanctioned way into shared `core.contacts`), and a backfill of each company's single contact into `core.contacts` as its primary |

| 20 | **`33-step-task.sql`** | ~~`next_step_task_id` on `sales.deals`~~ — **superseded, do not run.** The committed step was removed as a concept before this shipped: a deal's next action is a task on that deal. The `next_step*` columns stay in the database, unread |
| 21 | **`34-brain.sql`** | the sales brain opens to the whole Drive: `top_folder`/`tier`/`kind`/`mime` on `memory_chunks`, `sales.brain_folders` (one row per top-level folder → who may read it), and tier-filtered `match_memory`/`search_memory_text`/`search_memory_files` that return `file_id` so an answer can carry a Drive link. Run after 29 |
| 22 | **`35-deal-secondary.sql`** | `secondary_owner_id` on `sales.deals` — a second person working the deal, so it appears on their board too. `owner_id` stays the primary and still carries capacity and the stale-deal nag. Run after 32 |
| 23 | **`36-task-edits.sql`** | `edits` jsonb on `sales.tasks` — an append-only log of who changed a task's title, assignee, date or project, and what it was before. Anyone may edit a task; this is what makes that safe to allow. Run after 12 |
| 24 | **`37-task-read-policy.sql`** | **NOT APPLIED.** Replaces the `tasks_read` policy, which is `using (true)` — every signed-in user can read every task row. Step 1 (`sales.auth_person_id()`) IS applied, as a dependency of 38. Only the policy replacement is outstanding, and it is a decision rather than unfinished work. See `docs/SECURITY-PENDING.md` item 1 |
| 25 | **`38-phase-provenance.sql`** | Applied in full. Phase provenance (`kind`, `retract`, `attachments`, `criteria` on `sales.temperature_moves`), the 20-row backfill, `sales.phase_criteria_met()`, `sales.move_phase()` — the one door a phase change goes through — and the `deals_phase_guard` trigger. Steps 1-4 are additive; step 5 is the guard and is the only part that can affect unrelated saves. Run after 23. Rollback for the guard alone: `drop trigger if exists deals_phase_guard on sales.deals;` |

Steps 10–19 are also bundled as **`RUN-THIS-phase4.sql`** (23 through 32, one
paste, same idempotence rules). **`33-step-task.sql` and `34-brain.sql` are
not in that bundle — run them separately**, after phase 4. (Only 34; 33 is
the dead end below.)

### 34 is the access control, not a schema tidy-up

`34-brain.sql` is what makes the assistant's Drive search safe to open to the
team. Before it, retrieval was one folder of playbooks and everyone saw all of
it. After it the corpus is the whole company Drive, and the only thing keeping
Eb-04-Finance out of a salesperson's answer is the `tier` column it adds and
the `p_tiers` argument it adds to the three retrieval functions. Run 29 first;
without `sales.memory_chunks` there is nothing to alter. Re-running is safe.

Two limits worth knowing before trusting it: the tier is per **top-level
folder**, so a salary sheet filed inside a sales folder is open; and a new
folder's tier is first guessed from its **name**. **Sales Brain → folder
access** in the app lists every folder and what it was assigned — reading that
list once is the real control, and a tier a human sets there is never
overwritten by a later crawl.

`33-step-task.sql` is a dead end — skip it. It pointed a deal's committed
step at the task that was that step, which was the right fix for the wrong
problem: the step and the task were the same thing described twice, so the
step went instead. Nothing reads `deals.next_step` any more. The columns are
left in place because dropping them is destructive and buys nothing.

**`VERIFY-phase4.sql`** answers the question the editor does not: did it
commit? It is read-only, it names every object steps 23–32 create, and it
marks each ✓ or ✗. A bundle that errored anywhere rolls back entirely, so
"I ran it" and "it is there" are separate facts — this checks the second.

**`SET-SALES-ROLE.sql`** sets one person's sales role by email, and prints
the whole roster afterwards. Not a migration and not in the run order — it
is the two clicks in **Admin → Users** written out so they can be pasted.
Edit the two values at the top. It writes `sales.people_detail` directly
rather than calling `sales.upsert_person`, because that RPC checks
`is_sales_admin()` via `auth.uid()`, and in the SQL editor there is no
authenticated user for it to find.

### Step 5 is a real trap

`17-task-states.sql` appears in **no** `RUN-THIS-*` file. `phase2` bundles
12–16, `phase3` bundles 18–19, and 17 falls down the gap between them. It
widens the `tasks_status_check` constraint to allow `doing`, and the app writes
that status in seven places — so on a database built only from the bundles,
every attempt to start a task fails a check constraint. Run it between steps 4
and 6.

### What `RUN-THIS-phase0.sql` contains

| Part | File | Origin | What |
|---|---|---|---|
| 1 | `sanction-gate.sql` | PMS repo | `core.tools`, sanction gate, `ulm` schema |
| 2 | `schemas/01-core.sql` | PMS repo | contacts, documents, events, numbering |
| 3 | `schemas/02-sales.sql` | PMS repo | leads, quotes, requests + `core.intake` |
| 4 | `schemas/03-ulm.sql` | PMS repo | ULM's side of the request contract |
| 5 | `10-sales-port.sql` | this repo | the Sales OS tables, auth, roster RPCs |
| 6 | `11-migrate-blobs.sql` | this repo | `sales:*` blobs → relational; prints a row-count report |

Parts 1–4 come from `elecbits-pms-odm2`. They are the shared spine; if that
repo changes them, the copies bundled here go stale. Prefer running them from
the PMS repo when both are to hand.

### The numbered files, individually

Run these only when you know why the bundle is not what you want.

| File | Requires | What |
|---|---|---|
| `10-sales-port.sql` | PMS parts 1–4 | the Sales OS tables, conformed to the shared architecture |
| `11-migrate-blobs.sql` | 10 | eleven `sales:*` JSON blobs → relational |
| `12-phase1.sql` | 10 | `sales.tasks`, `sales.llds`, `sales.question_sets` |
| `13-task-gate.sql` | 12 | AI-gated closure columns on `sales.tasks` |
| `14-chats.sql` | 10 | one assistant thread per person per day |
| `15-account-plan.sql` | 10 | `org_detail.plan` — the staged account plan |
| `16-company-chat.sql` | 14 | `chats.org_id` — per-company "Ask the AI" threads |
| `17-task-states.sql` | 13 | `open → doing → done` |
| `18-scrum-call.sql` | 17 | meet link, attendance, transcript on a scrum note |
| `19-client-comms.sql` | 18 | touch log direction/channel/contact + commitments |
| `20-scrum-parity.sql` | 12 | `steps` + `conditions` on `sales.tasks`, for PMS-shape scrum output |
| `21-recordings-bucket.sql` | 10 | private storage bucket + 4 policies; needs `sales.is_sales_admin` |
| `22-task-stage.sql` | 12 | `stage` column + index, for the work window's stage guidance |
| `23-pipeline-brain.sql` | 31 | `sales.deal_stages`, `sales.temperature_moves`, `sales.scrum_sessions`, temperature/next-step/plan columns on deals, requirement on requests |

Only `10 → 11` and `12 → 13 → 17 → 18 → 19 → 20` are real chains. `14 → 16` is a
second, shorter one. `15` is independent.

---

## Rolling back

`00-rollback.sql` reverses the additive steps — 12 through 22 — and nothing
else. Read its header before running it: it refuses to touch `10`/`11`, and
that refusal is deliberate.

**There is no way back from `RUN-THIS-phase0.sql` in this repo.** Parts 1–4
create shared `core` objects the PMS also depends on, and part 6 migrates the
blobs. Undoing that is a point-in-time restore, not a script. Take a backup
before step 1 — Supabase → Database → Backups — and know that the PMS is
looking at the same rows.

---

## Local development

`config.toml` makes this a real CLI project:

```bash
supabase link --project-ref <ref>    # once
supabase start                       # local Postgres + Studio on :54323
supabase db reset                    # rebuild local from the files above
```

`config.toml` lists `core` and `sales` under `[api].schemas` — the local
equivalent of step 2. Add a schema in one place and you must add it in the
other, or local and hosted stop agreeing about what exists.

---

## Where the app addresses these tables

Nowhere by name, since the refactor. `src/lib/tables.ts` holds the single map
of logical name → `[schema, table]`, and every query in `src/lib/data.ts` goes
through `tbl(supabase, "deals")`. Moving a table between schemas is an edit to
that one file; a typo in a table name is a TypeScript error rather than a 404
at runtime.
