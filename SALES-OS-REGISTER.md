# Sales OS – Product Evolution & Enhancement Register

**Review period:** 30 October 2026 – 30 December 2026 (inclusive)  
**Baseline:** production release of 27 October 2026  
**Reporting cut-off:** production release of 30 December 2026  
**Prepared for:** senior management

> This is the browser-readable copy of the register. The workbook (`Sales-OS-Register.xlsx`) holds the same 56 rows with colour coding and formula-driven totals. Every figure below is generated from the same source as the workbook, so the two cannot disagree.

## Executive summary

| Measure | Count |
|---|---:|
| Total verified product improvements and activities recorded | **56** |
| — Delivered to production | **39** |
| New features introduced | **7** |
| Existing functionalities enhanced | **5** |
| Total defects identified in the period | **23** |
| — Pre-existing defects discovered | **5** |
| — Regressions introduced during development | **2** |
| — Defects resolved | **14** |
| — Defects identified but PENDING resolution | **9** |
| UI/UX improvements | **4** |
| Workflow simplifications delivered | **2** |
| Features removed, replaced or reverted | **1** |
| AI and automation improvements | **4** |
| Reporting and analytics improvements | **4** |
| Security and system reliability improvements | **3** |
| Quality assurance and product assessment activities | **5** |
| Production releases completed in the period | **24** |
| Pending development items and known limitations | **15** |
| Critical-severity items recorded | **17** |
| Items NOT yet applied to production | **13** |

### Counting methodology

Counts are derived from the register below; one entry = one independently identifiable item. Overlaps are disclosed rather than removed: the three production UI/AI defect fixes count both as defects resolved and as UI/UX improvements, because each was both; *AI and automation improvements* (4) and *Reporting and analytics improvements* (4) are counted by hand because those items are categorised by their primary nature elsewhere — the AI items are PRs #96, #99, #105 and #109, the reporting items PR #100 (two), #103 and #105; *Pending development items* includes the nine pending defects, overlapping *Defects identified but pending resolution*. *Production releases completed* (24) is the count of merges deployed in the period, taken from version control, not a count of entries. **No efficiency percentage, time saving, adoption figure or revenue outcome appears anywhere in this register: none was measured.**

## Platform evolution — management overview

**Where the platform started (27 October 2026).** An operational sales tool: pipeline board, deal rooms, task management, client records, scrum and an AI assistant. Phase could be changed only by dragging a card on the board. There was no management reporting layer, no audit trail on task changes, no server-side enforcement of who may change what, and automated deployment had silently stopped firing six days earlier.

**Sales productivity.** Task closure no longer requires an attachment and asks two focused questions; the next action is created from the answer rather than retyped. Every task row carries its project, deal ID and phase, and opens its project in one click. Duplicate projects can be merged without losing attached work.

**Management visibility.** A Sales Dashboard with four views over real records — funnel, orders, team performance and ageing — plus an admin Team Task Overview in which every count opens exactly the rows it counts, including unassigned work and tasks owned by inactive staff.

**Sales funnel accuracy.** Board and deal room now answer from one shared rule. Orphaned records no longer appear in every project. Phase changes are evidenced through an AI qualification gate, and administrative corrections are separated from genuine conversions so cleaning up historic mis-filing cannot inflate reported conversion.

**Individual accountability.** Task reassignments and date changes are recorded with who, when and the previous value. Phase changes carry an author, a timestamp and a justification. Per-person KPIs are computed from activity that actually exists rather than from events no code was writing.

**System reliability.** Deployment moved onto an auditable workflow after the previous mechanism failed silently for seven merges; one outage during that transition was diagnosed and resolved the same day. AI calls now carry deadlines and report what actually failed.

**Product governance and scalability.** Test coverage rose from 258 assertions to 548, including 50 that run against a real database. Outstanding security limitations and the open defect backlog are written down and tracked rather than assumed closed.

**What remains outstanding.** Four database-level access-control items are identified and not yet applied, the most serious being that every signed-in user can read every task row. Nine project-context isolation defects were confirmed on 30 December and none have been fixed. Historic data correction — 56 projects sitting in Cold — requires a data-entry pass by project owners; the product mechanism for it is now in place.

## Product change register

Status key: **Deployed / Applied** = live in production · **NOT APPLIED** = identified or written but not in production · **Partial / Deferred / Reverted** = see the entry.

---

### 1. Pipeline board / Deal Room — Bug fix (pre-existing)

`4 Nov 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The same deal showed amber on the board and green inside the Deal Room at the same moment. A phase clock (4 days without a phase move) outvoted three tasks assigned and due in two days.

**Action taken / improvement implemented.** Introduced one shared rule, dealSignal(), used by both surfaces: red if a promised date passed or the deal is lost; amber if nothing is promised; green if something is promised and nothing is late. Staleness demoted to a note.

**Current state / new capability.** Card and Deal Room give the same answer, from one definition.

**Business impact / operational benefit.** A board that contradicts itself teaches the team to trust neither view. One rule restores confidence in the pipeline at a glance.

**Testing & verification.** Unit tests extended (deal scope suite)

**Reference.** PR #86

---

### 2. Deal Room / data accuracy — Bug fix (pre-existing)

`4 Nov 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Two orphaned tasks carrying neither a project nor a company appeared in EVERY single-project client's Deal Room. Worse, the same predicate drives next-step state, so one unscoped open task made every such client read as 'committed', and one overdue task turned them all red.

**Action taken / improvement implemented.** Corrected belongsToDeal: naming no company is not the same as naming this one. The lone-deal fallback now applies only to a record filed against this client.

**Current state / new capability.** A record with no company reaches no deal room, and commitment status reflects that client's own work.

**Business impact / operational benefit.** The board had been misreporting commitment and risk on an unknown number of deals for as long as those rows existed. Pipeline status is now truthful.

**Testing & verification.** Unit tests extended

**Reference.** PR #87

---

### 3. Deal Room — UI/UX improvement

`4 Nov 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The project-background box was one line tall, so a pasted history was unreadable while typing. No route from a deal to its tasks.

**Action taken / improvement implemented.** Enlarged the context box; added a direct link from the Deal Room into My Tasks filtered to that client.

**Current state / new capability.** Background is readable as written; tasks are one click from the project.

**Business impact / operational benefit.** Removes a navigation dead end and the need to re-find the project in another screen.

**Testing & verification.** Manual

**Reference.** PR #87

---

### 4. Release engineering — System reliability

`4 Nov 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Vercel's GitHub integration silently stopped firing on 21 October. Seven merges reached main and none were ever built. Nothing in the repository could have revealed it.

**Action taken / improvement implemented.** Took the webhook out of the path: a push to main now runs a GitHub Actions workflow that calls Vercel with a token. Also runnable by hand.

**Current state / new capability.** Every merge to main builds and deploys, visibly, with a run history.

**Business impact / operational benefit.** Work that was merged but never reached users is now impossible to miss. Release status is auditable.

**Testing & verification.** Verified by deployment

**Reference.** PR #88

---

### 5. Release engineering — Bug fix (regression)

`12 Nov 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The new deploy workflow did not declare a Node version; the repository had never stated one.

**Action taken / improvement implemented.** Pinned Node 22 in the workflow and in package.json engines.

**Current state / new capability.** Builds run on a declared, consistent runtime.

**Business impact / operational benefit.** Removes a class of build failure that depends on which machine runs it.

**Testing & verification.** Verified by deployment

**Reference.** PR #89

---

### 6. Release engineering / security — Bug fix (regression) — production incident

`14 Nov 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The first CI-built deploy TOOK PRODUCTION DOWN: every page failed with 'Invalid supabaseUrl'. Vercel cannot return an environment variable marked SENSITIVE to a CI build — it returns the literal text [SENSITIVE], which Vite then inlined into the shipped bundle.

**Action taken / improvement implemented.** Moved the build back to Vercel, where the real values exist; GitHub Actions now triggers the deploy rather than performing the build.

**Current state / new capability.** Production builds read real configuration; the workflow still guarantees every merge deploys.

**Business impact / operational benefit.** Restored a total outage and removed the mechanism that caused it. Secrets are not exposed to CI.

**Testing & verification.** Verified by deployment and live check

**Reference.** PR #91

---

### 7. Sign-in page — Feature removal, then reverted

`13–14 Nov 2026`  ·  **Priority:** Low  ·  **Implementation:** Delivered then reverted  ·  **Deployment:** Deployed

**Previous state / problem identified.** A request to remove the sign-in tagline, followed by a request to restore it.

**Action taken / improvement implemented.** Tagline removed (#90), partially restored (#92), then fully restored (#93).

**Current state / new capability.** Sign-in page carries its original tagline.

**Business impact / operational benefit.** Net zero product change. Recorded for completeness as a reverted change.

**Testing & verification.** Visual check

**Reference.** PR #90, #92, #93

**Pending action / known limitation.** Net effect is no change from baseline.

---

### 8. Pipeline / project management — New feature

`9 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The same job opened twice under one client split the account into two pipelines — half the tasks on one, half the touches on the other, two phases, two next steps, and no card telling the truth about either. Deleting the spare would have orphaned its tasks, touches, promises, LLDs and RFQ links.

**Action taken / improvement implemented.** Added mergeDeals(): a 'merge into…' picker in the Deal Room that repoints all six related tables at the surviving project and then removes the duplicate, with a confirm naming both and counting what moves.

**Current state / new capability.** Duplicate projects can be consolidated without losing any attached work.

**Business impact / operational benefit.** Removes a recurring source of double-counted pipeline and split history, without the data loss that manual deletion would have caused.

**Testing & verification.** Manual + regression

**Reference.** PR #94

**Pending action / known limitation.** The duplicate's own phase history cascades and is not merged — two interleaved histories cannot honestly be made into one.

---

### 9. Deal Room / contacts — Existing feature enhancement

`9 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** A project with a contact on file could still display an empty contact line.

**Action taken / improvement implemented.** The Deal Room now resolves and displays the contact actually in force, and allows it to be edited in place.

**Current state / new capability.** Every project shows the person it is actually being run with.

**Business impact / operational benefit.** Removes a blank field that forced users into the company record to find who to call.

**Testing & verification.** Manual

**Reference.** PR #94

---

### 10. Task closure — Workflow simplification

`9 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Task closure asked a single, generic question set.

**Action taken / improvement implemented.** Reduced to two focused questions, always in the same order: what happened, and what is owed now.

**Current state / new capability.** Closure asks less and asks better.

**Business impact / operational benefit.** Less typing per task closed, with the second answer reusable as the next action.

**Testing & verification.** Manual

**Reference.** PR #94

---

### 11. Task management / accountability — New feature

`9 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** A task could be reassigned or re-dated and nothing anywhere recorded that it had happened or who did it. 'I never agreed to that' had no answer. The title could not be edited at all, so a wrongly-worded task had to be deleted and retyped, losing everything logged against it.

**Action taken / improvement implemented.** Made the title editable in place and added an append-only change log — who, when, which field, previous value, new value — surfaced by an 'edited' marker that opens the history newest first.

**Current state / new capability.** Every change to a task's title, owner or date is attributable.

**Business impact / operational benefit.** Gives sales managers an answer to disputed reassignments and date slips, while keeping editing open to everyone.

**Testing & verification.** Manual + schema check

**Reference.** PR #95, migration 36

---

### 12. AI context handling — Bug fix (pre-existing)

`9 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Projects imported with their back-history were getting first-contact suggestions. The AI was not ignoring the history — it was reading only the first 1,200 characters of it, with nothing anywhere saying it had been cut.

**Action taken / improvement implemented.** Raised the context passed to every prompt to 6,000 characters, told the model explicitly when the text was truncated, and surfaced the same limit and count in the UI from one shared constant.

**Current state / new capability.** A year of project history reaches the AI that advises on it, and the user can see how much.

**Business impact / operational benefit.** Advice on long-running imported accounts is based on their actual history rather than their opening paragraph.

**Testing & verification.** Manual

**Reference.** PR #96

---

### 13. Task management / permissions — New feature

`16 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The Deal Room could create tasks and edit every field, but not remove one.

**Action taken / improvement implemented.** Added a delete control to both the open and done lists, restricted to admins — deliberately narrower than edit, because an edit leaves an audit trail and a delete does not.

**Current state / new capability.** Admins can remove a task from the project it belongs to.

**Business impact / operational benefit.** Closes the last gap in task lifecycle management without opening destructive actions to everyone.

**Testing & verification.** Manual

**Reference.** PR #97

---

### 14. Task data integrity — Bug fix (caught pre-release)

`16 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Found during implementation: deleting a parent task would null its children's parentage in the database while the browser still held them pointed at a vanished id — and the next whole-array save would write that stale state back.

**Action taken / improvement implemented.** Detached child tasks explicitly before deletion so database and client agree.

**Current state / new capability.** Deleting a parent task leaves its children consistent.

**Business impact / operational benefit.** Prevented a data-corruption defect from reaching production.

**Testing & verification.** Unit tests extended

**Reference.** PR #97

---

### 15. Project creation — Bug fix (pre-existing)

`16 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Names were missing from the Deal owner dropdown in the New project modal. It was the only people-picker in the app filtering on role rather than active status, so admins and finance users could be handed a deal elsewhere but never have one created under them here.

**Action taken / improvement implemented.** Aligned the picker with every other people-picker (active users), and corrected the default owner, which was taken from the whole roster rather than the list actually drawn.

**Current state / new capability.** Every active person can own a new project.

**Business impact / operational benefit.** Removes an unexplained omission that blocked legitimate project assignment.

**Testing & verification.** Manual

**Reference.** PR #98

---

### 16. AI phase reassessment — Existing feature enhancement

`17 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Reassess answered every failure with one sentence — 'Could not judge the temperature — try again' — for a timeout, an expired key, a truncated reply and an invalid phase alike. Only one of those improves by retrying. Replies were also being cut off mid-JSON and parsing as nothing.

**Action taken / improvement implemented.** Raised the token budget 400→1200 and the timeout 20s→45s, added one leaner retry that shows the model its own unparseable answer, and carried the real upstream reason through to the user. Reassessment now also reads RFQ and PO signals.

**Current state / new capability.** Reassessment states what actually failed, and succeeds where it previously truncated.

**Business impact / operational benefit.** Users can tell a transient failure from a configuration problem, and stop retrying something that will never work.

**Testing & verification.** Manual

**Reference.** PR #99

---

### 17. Sales Dashboard & Intelligence — New feature (major)

`18 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** No management reporting layer existed. Funnel, conversion, performance and ageing could not be seen in one place.

**Action taken / improvement implemented.** Built four views over real records: Pipeline & Funnel, Quotations & Orders, Team Performance, and phase-wise ageing — with period filters, drill-down to the underlying deals, and honest empty states where no source data exists.

**Current state / new capability.** Management can see funnel shape, conversion, per-person performance, targets, ageing and expected closures in one screen.

**Business impact / operational benefit.** Gives senior management a single evidence-backed view of pipeline health, replacing per-screen inspection.

**Testing & verification.** 135 new metric assertions

**Reference.** PR #100

**Pending action / known limitation.** Quotations & Orders shows honest empty states: no quotation record exists in the schema and a PO is captured only as prose.

---

### 18. Reporting accuracy — Bug fix (pre-existing)

`18 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Three per-person KPIs — meetings held, RFQs raised, quotes sent — read zero for every salesperson because they counted stage moves that no code ever writes, producing false 'behind target' alarms.

**Action taken / improvement implemented.** Repointed the KPI source at records that exist, and added period-scoped targets so achievement can be measured per month, quarter or year rather than against a single standing figure.

**Current state / new capability.** Performance figures are computed from real activity.

**Business impact / operational benefit.** Removes false underperformance signals against individuals and makes target tracking meaningful.

**Testing & verification.** Metric assertions

**Reference.** PR #100

---

### 19. Task closure — Workflow simplification

`18 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Closure required a MoM, recording, transcript or Drive link as mandatory evidence; tasks were rejected purely for lacking an attachment.

**Action taken / improvement implemented.** Made all attachments optional, removed AI rejection based solely on a missing attachment, added an AI-chosen third question only where it earns its place (and skippable), and generated a prefilled follow-up task on close with an editable owner and date, created once even under repeated clicks or retry.

**Current state / new capability.** A task closes on a meaningful written outcome; the next action is created from the answer rather than typed again.

**Business impact / operational benefit.** Removes a mandatory step that was blocking honest closure, and eliminates duplicate re-entry of the next action.

**Testing & verification.** Adversarial review (16 findings, 15 fixed) + harness

**Reference.** PR #101

**Pending action / known limitation.** Offline fallback accepts a short answer after the first question when the AI is unreachable — disclosed and accepted.

---

### 20. My Tasks — Existing feature enhancement

`21 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** A task row showed only the company name. With several projects under one client, two tasks were indistinguishable, and the only way to reach a project was to return to the pipeline board and search for the card.

**Action taken / improvement implemented.** Every row now shows company, project, deal ID and phase; the project name opens the Deal Room directly. Added grouping by project, project subgroups under company, a project filter and a search across task, company, project and deal ID. Filters, grouping and scroll position are remembered.

**Current state / new capability.** A salesperson can see a task's full context and reach its project in one click.

**Business impact / operational benefit.** Removes repeated navigation and the ambiguity of same-client tasks; preserves working context across the round trip.

**Testing & verification.** Harness, 3 roles

**Reference.** PR #102

---

### 21. My Tasks — Team Overview — New feature

`21 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** No way for management to see the whole team's workload in one place. Task visibility was per-person.

**Action taken / improvement implemented.** Added an admin-only Team Overview: category tiles on three separate axes (status, due date, ownership) with printed subtotals, plus an employee-wise table where every count opens exactly the rows it counts. Unassigned work and tasks owned by inactive staff get their own categories and rows.

**Current state / new capability.** Management sees individual workload, overdue commitments and upcoming work across the team, with every number drillable.

**Business impact / operational benefit.** Gives management complete visibility of team commitments and prevents work disappearing when an owner leaves.

**Testing & verification.** Adversarial review (15 findings fixed) + harness

**Reference.** PR #103

**Pending action / known limitation.** Three ownership categories read zero in production today, correctly — nothing is currently unassigned.

---

### 22. Reporting accuracy — Bug fix (caught in review)

`21 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Review found the view's scope setting was being saved but never restored, so returning from a Deal Room always dropped the user back to their own tasks.

**Action taken / improvement implemented.** Restored the saved scope with a role re-check, so a demoted admin is not parked on an admin-only view.

**Current state / new capability.** The view returns the user where they were.

**Business impact / operational benefit.** Removes repeated re-filtering after every project visit.

**Testing & verification.** Harness

**Reference.** PR #103

---

### 23. Database security — Security enhancement — written, NOT applied

`21 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Written, not applied  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** sales.tasks carries a read policy of using(true): every signed-in user can read every task row in the company, including commercial notes in task details. The Mine/Team split has always been a presentation choice.

**Action taken / improvement implemented.** Wrote and reviewed a replacement read policy matching the product's own visibility model, measured its exact effect per person against production (admins keep all rows; agents drop to 54/40/28/11/4/1/0, matching what each already sees), and confirmed no application change is needed.

**Current state / new capability.** The fix is ready to run. It has NOT been applied.

**Business impact / operational benefit.** When applied, removes company-wide exposure of every task record to every employee.

**Testing & verification.** Measured read-only against production

**Reference.** PR #104, 37-task-read-policy.sql

**Pending action / known limitation.** PENDING: steps 1–2 must be run in the SQL editor. Step 1 is already applied as a dependency of migration 38.

---

### 24. Phase transitions — New feature (major)

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The only way to change a project's phase was dragging a card on the pipeline board — no button, no menu, nothing from inside a project. 56 of 66 open deals had never recorded a phase move. The AI gate could be bypassed by anyone with an 8-character line, and the qualification criteria existed only as one prose line covering sequential pairs.

**Action taken / improvement implemented.** Added a 'change phase' entry point inside every project; made the AI gate mandatory for sales users; turned the criteria into a typed table of 11 criteria with deterministic probes so the user is never asked what the record already shows; supported forward, backward and non-sequential transitions.

**Current state / new capability.** Any salesperson can request a phase change from inside the project and must evidence it; the gate shows exactly what is missing and retains the phase until it is met.

**Business impact / operational benefit.** Replaces an undiscoverable, bypassable control with an evidenced, auditable workflow — the root cause of the pipeline being 85% cold.

**Testing & verification.** 53 criteria assertions + harness, 3 roles

**Reference.** PR #105

**Pending action / known limitation.** Four criteria deliberately have no automatic probe: a commercial signal, a decision timeline, agreed scope and PO value live in prose.

---

### 25. Admin phase correction — New feature

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** No way to correct a mis-filed phase; and no way to tell a genuine conversion from an administrative correction.

**Action taken / improvement implemented.** Added admin-only phase correction with a mandatory 20-character justification, any phase in either direction, and a required choice between 'it was never in that phase' and 'it really was and has moved back' — which write the same column but mean opposite things to a funnel.

**Current state / new capability.** Admins can correct a mis-classification; the reason, both phases, the author and the time are recorded.

**Business impact / operational benefit.** Lets management fix historic mis-filing without the correction masquerading as a sale.

**Testing & verification.** 28 database assertions

**Reference.** PR #105

---

### 26. Conversion & performance metrics — Bug fix (correctness)

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** An administrative correction would have counted as a sales conversion. The obvious one-line fix does not work: the metric re-credits the deal from its current phase two lines later and folds that back into every earlier phase, so a correction sweep of 56 cold deals would have read as 56 conversions.

**Action taken / improvement implemented.** Separated 'ever reached this phase' (which includes corrections, so denominators stay honest) from 'advanced by selling' (which does not), and corrected the two per-person measures that key off won status. A corrected win leaves the win count and both halves of the conversion ratio but stays in booked revenue.

**Current state / new capability.** Conversion rates and individual win counts reflect sales, not data corrections — with the correction count disclosed beside the rate rather than hidden.

**Business impact / operational benefit.** Protects the integrity of funnel conversion and individual performance figures as historic mis-filing is cleaned up.

**Testing & verification.** 31 new assertions; all 135 pre-existing still pass

**Reference.** PR #105

---

### 27. Phase-wise analytics — Existing feature enhancement

`30 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Time-in-phase was computed inline for one card, untestable, and reported a phase the deal was never observed in as '0 days' — which reads as 'it flew through'.

**Action taken / improvement implemented.** Lifted it into the metrics library with an injectable clock, and made an unobserved phase report as null rather than zero.

**Current state / new capability.** Phase duration and dwell analytics are available and honest about what was never measured.

**Business impact / operational benefit.** Ageing and stagnation reporting does not overstate speed through phases nobody recorded.

**Testing & verification.** Metric assertions

**Reference.** PR #105

---

### 28. Database — phase safeguards — Security enhancement

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered & applied to production  ·  **Deployment:** Applied 30 Dec

**Previous state / problem identified.** Any signed-in user could write a project's phase directly through the API, with no justification and no audit row. Phase writes were two separate statements, so a phase could change with no trail.

**Action taken / improvement implemented.** Added provenance columns and a backfill, a server-side function that enforces admin-only correction, a justification minimum, phase legality and a re-check of claimed criteria, and writes the deal row, audit row and win date in ONE transaction. Then a guard trigger rejecting direct writes to the phase columns.

**Current state / new capability.** Phase changes go through one audited door; direct writes are refused by the database.

**Business impact / operational benefit.** Phase history is now trustworthy as an audit record, not just a UI convention.

**Testing & verification.** 50 sandbox assertions + 35 production checks

**Reference.** PR #105, 38-phase-provenance.sql

**Pending action / known limitation.** stage and lost columns are deliberately NOT guarded — see pending items.

---

### 29. Database migration — Bug fix (production defect)

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed + applied

**Previous state / problem identified.** Applying the phase migration revealed it depended on a function that ships in an unapplied migration. Every call to the new phase function would have failed — and failed SILENTLY, falling back to the old client-side write path with none of the server-side rules. The feature would have looked like it was working.

**Action taken / improvement implemented.** Created the missing function, made the migration self-contained, and removed it from the test sandbox so the 50 database assertions now prove the migration brings its own dependency rather than working where one happens to exist.

**Current state / new capability.** The migration stands alone on any database.

**Business impact / operational benefit.** Prevented a silent loss of server-side enforcement that no error would have revealed.

**Testing & verification.** 50 assertions re-run; verified on production

**Reference.** PR #106

---

### 30. Phase transition UI — Bug fix (production defect)

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Reported from production: clicking 'change phase' dimmed the screen and nothing appeared — no picker, no questionnaire, no spinner, no error. All three phase surfaces were nested inside the Deal Room's overflow-hidden panel; the dropdown was clipped outright, and the modals' backdrops painted across the viewport while their panels were clipped against an ancestor whose entrance animation sets a transform.

**Action taken / improvement implemented.** Moved all three surfaces to a portal on document.body, outside that ancestry, and replaced the clippable dropdown with a modal that cannot be cropped.

**Current state / new capability.** The picker, gate and correction modal open reliably and cannot be hidden by any ancestor's styling.

**Business impact / operational benefit.** Restored a feature that was unusable for the product owner on the day it shipped.

**Testing & verification.** 30 hit-tested checks, 2 roles, 2 viewports

**Reference.** PR #108

**Pending action / known limitation.** Not reproducible in the test harness — disclosed; the behaviour depends on engine and animation timing.

---

### 31. Modal interaction — Bug fix (found while fixing)

`30 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Three modals each listened for Escape independently, so one keypress closed the picker AND the Deal Room behind it. The correction modal had no Escape handler at all, so the key fell through and closed the Deal Room, discarding a half-written justification.

**Action taken / improvement implemented.** Added a modal stack so only the topmost surface responds to Escape, and made the correction modal ignore Escape while a write is in flight.

**Current state / new capability.** Escape closes one thing: the top one.

**Business impact / operational benefit.** Users stop losing their place, and their typing, for pressing the obvious key.

**Testing & verification.** Harness

**Reference.** PR #108

---

### 32. AI reliability — Existing feature enhancement

`30 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** The phase gate's AI call had no deadline, so an unresponsive AI service left a spinner running indefinitely with no way to tell thinking from dead. A failure was terminal and vague.

**Action taken / improvement implemented.** Added a 60-second deadline on the opening call and 90 seconds on replies; failure now distinguishes 'did not answer in time' from 'could not be reached', states that nothing has changed and the deal is still in its phase, and offers Try again.

**Current state / new capability.** The gate always tells the user what happened and offers a way forward.

**Business impact / operational benefit.** Removes a dead-end screen and the uncertainty of not knowing whether a phase change took effect.

**Testing & verification.** Harness, both roles

**Reference.** PR #108

---

### 33. AI project context — Bug fix (production defect)

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Reported from production: moving one project of a client with 26 live projects, the gate asked which project it was looking at and named a different one. The prompt passed the client, the deal code, the phase and the value — and nothing about what the project IS. No product name, no background, no contact.

**Action taken / improvement implemented.** Used the existing dealIdentity helper, which four other deal-level prompts already used: it names the project and product, quotes its own background, names its contact and states the client may have other projects. Also scoped the Drive instruction and relabelled company research as client-wide.

**Current state / new capability.** The gate knows which project it is working on and asks project-specific questions.

**Business impact / operational benefit.** AI guidance is specific to the project in hand rather than ambiguous across a client's portfolio.

**Testing & verification.** Prompt intercepted and asserted; confirmed in use by product owner

**Reference.** PR #109

---

### 34. Documentation / governance — Governance

`30 Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** No record existed of what the database does not enforce, and the migration index stopped at 36, so the two most recent migrations were not listed anywhere.

**Action taken / improvement implemented.** Created a pending-security register of seven items, worst exposure first, each with what is exposed, why it is open and what closing it requires; indexed migrations 37 and 38.

**Current state / new capability.** Outstanding security limitations are written down and tracked.

**Business impact / operational benefit.** Management can see what remains unprotected rather than assuming it is covered.

**Testing & verification.** N/A — documentation

**Reference.** PR #107, docs/SECURITY-PENDING.md

---

### 35. Whole platform — Product & architecture assessment

`Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Completed  ·  **Deployment:** N/A

**Previous state / problem identified.** No consolidated view existed of whether the platform was fit for organisation-wide adoption.

**Action taken / improvement implemented.** End-to-end audit of all 14 modules against 11 criteria, run as 18 parallel review agents with every finding independently verified: 136 findings raised, 124 confirmed, 9 plausible, 2 refuted (30 major / 95 minor / 10 cosmetic). Write-based testing used an isolated harness; no production record was modified.

**Current state / new capability.** A documented assessment with a CONDITIONAL GO verdict and four named blockers.

**Business impact / operational benefit.** Gives management an evidence-backed statement of readiness and a prioritised defect list rather than an opinion.

**Testing & verification.** N/A — this was the assessment

**Reference.** Session audit report

**Pending action / known limitation.** Four blockers identified: blank deals, AI-gate single point of failure, no duplicate prevention, no database-level access control.

---

### 36. Phase transition feature — Independent code review

`Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Completed  ·  **Deployment:** N/A

**Previous state / problem identified.** Large change to a hot code path (the task list every user hits) with a real risk of regression.

**Action taken / improvement implemented.** Adversarial review across five dimensions with a separate refuter per dimension. 15 findings survived verification, including four regressions introduced by the change itself and one counting defect where the obvious fix was a no-op.

**Current state / new capability.** All 15 addressed before release.

**Business impact / operational benefit.** Caught defects that would otherwise have reached users, including one that would have corrupted conversion figures.

**Testing & verification.** Findings fixed and re-verified

**Reference.** PR #103, #105 review passes

---

### 37. Database safeguards — Production release validation

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Completed  ·  **Deployment:** Applied 30 Dec

**Previous state / problem identified.** The guard trigger was the single change in the programme that could stop deals being editable at all.

**Action taken / improvement implemented.** Captured a pre-apply production snapshot with three content checksums, rehearsed the migration twice on a throwaway PostgreSQL instance, applied steps 1–4, verified, then applied the trigger separately and immediately replayed the exact whole-row save the application performs.

**Current state / new capability.** Applied with a verified rollback and a signed-off report: 35 of 37 production checks and 39 of 39 interface checks passed; both failures were errors in the test, not the product.

**Business impact / operational benefit.** A change with outage potential was released with evidence, a measured blast radius and a one-line rollback.

**Testing & verification.** Checksums identical before and after

**Reference.** STEP5-VERIFICATION-REPORT

**Pending action / known limitation.** Isolated testing used a local PostgreSQL instance; no Supabase branch was created.

---

### 38. Test infrastructure — Quality assurance

`30 Dec 2026`  ·  **Priority:** High  ·  **Implementation:** Delivered  ·  **Deployment:** Deployed

**Previous state / problem identified.** Test coverage was 258 assertions across five scripts, with no database-level testing and no browser-level testing.

**Action taken / improvement implemented.** Added criteria, metric and database suites, including a harness that provisions a throwaway PostgreSQL instance, applies the migration twice to prove idempotence and runs authorization and guard suites against it.

**Current state / new capability.** 548 assertions across ten scripts, including 50 that run against a real database.

**Business impact / operational benefit.** Regression risk is materially lower, and the database layer is now testable before it reaches production.

**Testing & verification.** Self-verifying

**Reference.** PR #100, #105

---

### 39. Whole platform — AI context isolation — Audit — defects identified, NOT resolved

`30 Dec 2026`  ·  **Priority:** Critical  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** After the wrong-project defect was fixed in one prompt, it was unknown whether the same class existed elsewhere.

**Action taken / improvement implemented.** Audited all 15 AI prompts and their evidence feeds across five independent lenses, each finding put to a separate reviewer instructed to refute it. Nine distinct defects confirmed, four major.

**Current state / new capability.** The defects are documented with root cause, affected modules and recommended fixes. NONE have been implemented.

**Business impact / operational benefit.** Prevents a known defect class from being wrongly reported as closed, and gives a prioritised remediation list.

**Testing & verification.** Verified by reading the code

**Reference.** ANCHORING-VALIDATION report

**Pending action / known limitation.** See the nine D-series entries below.

---

### 40. Task Completion Evaluation — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Major  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** The task brief and closure verdict prompts never receive the project, only the client — so on a multi-project client they ask client-generic questions and judge closure with no idea which project is being evaluated.

**Action taken / improvement implemented.** Root cause established: Both prompts are task-scoped and a task is project-scoped, but neither function is passed the deal and neither calls the project-identity helper. Same defect as PR #109, left in two more prompts.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: The task brief and closure verdict prompts never receive the project, only the client — so on a multi-project client they ask client-generic questions and judge closure with no idea which project is being evaluated.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-1; affected: src/App.tsx briefSystem, verdictSystem, getBrief

**Pending action / known limitation.** RECOMMENDED FIX: Resolve the deal at both call sites (which already hold it) and insert the project-identity block. Do not add a sole-project guess.

---

### 41. Deal Copilot & Task Suggestions — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Major  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** Six places re-implement the project/company scoping rule inline and drop its safeguard, so a company-level task appears in EVERY one of a client's deal rooms — and can be re-dated, retitled or DELETED from any of them.

**Action taken / improvement implemented.** Root cause established: The inline predicate omits the 'only when this client has one live project' clause that the shared helper enforces. Such tasks exist by design: two creation paths write a blank project for multi-project clients.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: Six places re-implement the project/company scoping rule inline and drop its safeguard, so a company-level task appears in EVERY one of a client's deal rooms — and can be re-dated, retitled or DELETED from any of them.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-2; affected: src/App.tsx — deal copilot task list and three edit operations; task realigner list and matcher

**Pending action / known limitation.** RECOMMENDED FIX: Replace all six with the shared belongsToDeal helper, already imported and already used elsewhere in the same file.

---

### 42. Phase qualification criteria — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Major  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** A sibling project's inbound email silently marks a requirement as 'already established' for a project where the client never responded — and the gate prints it under 'NEVER ask about these'. The server-side re-check has the same flaw.

**Action taken / improvement implemented.** Root cause established: The gate loads touches and commitments by COMPANY and passes them into the criteria probes unfiltered. The evidence text beside them is correctly narrowed; the probe input is not. The database function matches on company with no project predicate.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: A sibling project's inbound email silently marks a requirement as 'already established' for a project where the client never responded — and the gate prints it under 'NEVER ask about these'.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-3; affected: src/App.tsx phase gate; src/lib/phases.ts; supabase/38-phase-provenance.sql

**Pending action / known limitation.** RECOMMENDED FIX: Narrow both lists to the project before building the probe context, and add a project predicate to the database function. Both tables already carry the column.

---

### 43. All deal-level AI prompts — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Major  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** Every project-level prompt is shown the whole client's open promises as though they belonged to this project.

**Action taken / improvement implemented.** Root cause established: The shared evidence builder filters touches and tasks by project but filters commitments only by status — one missing clause.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: Every project-level prompt is shown the whole client's open promises as though they belonged to this project.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-4; affected: src/App.tsx dealEvidence

**Pending action / known limitation.** RECOMMENDED FIX: Add the project filter to the commitments line. Commitments already carry the project id.

---

### 44. Task closure evidence — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Major  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** The closure evidence check searches the client's whole Drive folder, so a document filed against a sibling project satisfies the evidence requirement for this one.

**Action taken / improvement implemented.** Root cause established: The folder is shared across all of a client's projects and the check is not scoped below it. Combined with D-1, nothing in the closure path is project-aware.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: The closure evidence check searches the client's whole Drive folder, so a document filed against a sibling project satisfies the evidence requirement for this one.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-5; affected: Task closure Drive check

**Pending action / known limitation.** RECOMMENDED FIX: Scope the search to the project's subfolder where one exists; where it does not, state in the verdict that the match was client-wide rather than counting it as proof.

---

### 45. Phase qualification criteria — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Minor  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** Company-level research satisfies a project's own 'we know what they want built' criterion, so any client with a research paragraph auto-satisfies it for a project created minutes ago.

**Action taken / improvement implemented.** Root cause established: The probe accepts company research as a substitute for the project's own description.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: Company-level research satisfies a project's own 'we know what they want built' criterion, so any client with a research paragraph auto-satisfies it for a project created minutes ago.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-6; affected: src/lib/phases.ts

**Pending action / known limitation.** RECOMMENDED FIX: Remove the company-research term; the project's own context is the only honest source.

---

### 46. AI project identity — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Minor  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** For a project with no product name and no description, the identity block is nearly silent, so two thin projects of one client are distinguished only by code.

**Action taken / improvement implemented.** Root cause established: The helper emits nothing where there is nothing to emit, leaving a gap the model fills.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: For a project with no product name and no description, the identity block is nearly silent, so two thin projects of one client are distinguished only by code.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-7; affected: src/App.tsx dealIdentity

**Pending action / known limitation.** RECOMMENDED FIX: When both are empty, say so explicitly and instruct the model not to infer from the client's other projects.

---

### 47. Deal Copilot — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Minor  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** The copilot presents company-wide research as the project's own background, unlabelled.

**Action taken / improvement implemented.** Root cause established: Same shape as the research line corrected for the phase gate in PR #109; not applied to the copilot.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: The copilot presents company-wide research as the project's own background, unlabelled.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-8; affected: src/App.tsx dealChatSystem

**Pending action / known limitation.** RECOMMENDED FIX: Label it as client-wide background, as the gate now does.

---

### 48. Test infrastructure — Defect identified — pending resolution

`30 Dec 2026`  ·  **Priority:** Major (process)  ·  **Implementation:** Identified only — not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** No regression test can catch any of the above: the AI prompt builders live inside the main application file and cannot be imported by a test script. A prompt added in future will repeat the defect with nothing to stop it.

**Action taken / improvement implemented.** Root cause established: The prompt builders are pure functions but are not in an importable module.

**Current state / new capability.** NOT FIXED — documented with a recommended corrective action.

**Business impact / operational benefit.** Operational impact: No regression test can catch any of the above: the AI prompt builders live inside the main application file and cannot be imported by a test script.

**Testing & verification.** Confirmed by code review and independent refutation

**Reference.** ANCHORING-VALIDATION D-9; affected: src/App.tsx (all prompt builders)

**Pending action / known limitation.** RECOMMENDED FIX: Extract the prompt builders into an importable module and add an anchoring suite driven by a two-project-client fixture, asserting every deal-scoped prompt names its own project, never names the sibling and carries the other-projects warning — driven from a derived list, not a hand-maintained one.

---

### 49. Database security — Pending improvement

`Outstanding`  ·  **Priority:** Critical  ·  **Implementation:** Written, not applied  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** sales.tasks read policy is using(true): every signed-in user can read every task row.

**Action taken / improvement implemented.** Fix written, reviewed and measured against production (PR #104). Deliberately not applied — awaiting approval.

**Current state / new capability.** NOT APPLIED. Exposure unchanged.

**Business impact / operational benefit.** When applied, removes company-wide exposure of every task record including commercial notes.

**Testing & verification.** Measured read-only

**Reference.** docs/SECURITY-PENDING.md item 1

**Pending action / known limitation.** Run steps 1–2 of 37-task-read-policy.sql. Step 1 already applied.

---

### 50. Database security — Pending improvement

`Outstanding`  ·  **Priority:** Critical  ·  **Implementation:** Analysed, not implemented  ·  **Deployment:** NOT APPLIED

**Previous state / problem identified.** sales.tasks write policy is using(true) with check(true): any signed-in user can rewrite or delete any task. The admin-only delete is enforced in the interface only.

**Action taken / improvement implemented.** Analysed. Cannot be closed by policy alone — the save path upserts the entire task array in one statement, so one failing row would fail every unrelated edit in the same save.

**Current state / new capability.** NOT ADDRESSED.

**Business impact / operational benefit.** When closed, prevents unauthorised modification or deletion of any task.

**Testing & verification.** N/A

**Reference.** docs/SECURITY-PENDING.md item 2

**Pending action / known limitation.** Requires the write path to send only changed rows first, then a matching policy. Two changes, in that order.

---

### 51. Database — phase safeguards — Known limitation

`Outstanding`  ·  **Priority:** High  ·  **Implementation:** Deliberately deferred  ·  **Deployment:** Partial

**Previous state / problem identified.** The phase guard covers the three temperature columns but not stage or lost, so a deal can still be marked won directly through the API with no justification and no audit row.

**Action taken / improvement implemented.** Deliberate and documented: those columns are written by whole-row saves from the stage board and the lost gate, so guarding them today would stop deals being editable at all.

**Current state / new capability.** Partially protected — the four live phases are guarded; the two terminal ones are not.

**Business impact / operational benefit.** Closing it would complete the audit guarantee on won and lost deals.

**Testing & verification.** Documented

**Reference.** docs/SECURITY-PENDING.md item 3

**Pending action / known limitation.** Route the won and lost paths through the phase function first, then extend the guard.

---

### 52. AI evidence handling — Known limitation

`Outstanding`  ·  **Priority:** Medium  ·  **Implementation:** Partially addressed  ·  **Deployment:** Deployed (disclosure only)

**Previous state / problem identified.** Uploaded evidence is not stored. Images and PDFs under 4 MB reach the AI; the audit row keeps only a manifest of names and types.

**Action taken / improvement implemented.** Previously such files were discarded SILENTLY while the user believed they had attached. That is fixed — each rejection now names the file and the reason, and the limits are stated before upload.

**Current state / new capability.** Limits are disclosed; the files themselves are still not retained.

**Business impact / operational benefit.** Users are no longer misled about what the system received.

**Testing & verification.** Harness

**Reference.** PR #105, SECURITY-PENDING item 6

**Pending action / known limitation.** Retaining the files needs a private storage bucket with a per-project read policy.

---

### 53. Conversion reporting — Known limitation

`Outstanding`  ·  **Priority:** Medium  ·  **Implementation:** Accepted & disclosed  ·  **Deployment:** Deployed

**Previous state / problem identified.** Sixteen historic phase moves cannot be told apart: a passed gate and the old bypass both recorded the same value.

**Action taken / improvement implemented.** Backfilled as conversions — which is what the dashboard already counted them as — rather than rewriting reported history on a guess. The limitation is stated on the funnel card.

**Current state / new capability.** Disclosed rather than silently assumed.

**Business impact / operational benefit.** Management can see that pre-30-December conversion figures carry this caveat.

**Testing & verification.** N/A

**Reference.** PR #105, 38-phase-provenance.sql

**Pending action / known limitation.** Irrecoverable; disclosure is the remedy.

---

### 54. Reporting — Known limitation

`Outstanding`  ·  **Priority:** Medium  ·  **Implementation:** Disclosed, not built  ·  **Deployment:** Deployed (empty states)

**Previous state / problem identified.** Quotations and Orders has no backing data: no quotation record exists in the schema and a purchase order is captured only as prose in the closing note.

**Action taken / improvement implemented.** The dashboard view renders honest 'not captured yet' states rather than inventing figures. RFQ counts, which do exist, are real.

**Current state / new capability.** Visible gap rather than a misleading number.

**Business impact / operational benefit.** Prevents management reporting on data the platform does not hold.

**Testing & verification.** N/A

**Reference.** PR #100

**Pending action / known limitation.** Needs quotation and PO capture before the view can show figures.

---

### 55. Data quality — Operational action for the business

`Outstanding`  ·  **Priority:** High  ·  **Implementation:** Product fix delivered; data unchanged  ·  **Deployment:** Deployed

**Previous state / problem identified.** 56 of 66 open projects sit in Cold with no phase history, and three named projects were reported as mis-filed.

**Action taken / improvement implemented.** Root cause addressed in product: the absence of any in-project way to change phase is now fixed. No project's phase was altered by any change in this period.

**Current state / new capability.** The mechanism is in place; the historic data has not been corrected.

**Business impact / operational benefit.** Correcting the backlog is now a supported admin action with an audit trail.

**Testing & verification.** N/A

**Reference.** PR #105, #109

**Pending action / known limitation.** A data-entry pass with project owners is required. Corrections will be excluded from conversion rates by design.

---

### 56. User administration — Operational activity

`Dec 2026`  ·  **Priority:** Medium  ·  **Implementation:** Completed  ·  **Deployment:** N/A — operational

**Previous state / problem identified.** Three team members required platform logins and one required elevated access during the period.

**Action taken / improvement implemented.** Logins provisioned through the existing admin user-provisioning route; one user elevated to admin.

**Current state / new capability.** Team members have individual accounts with their own passwords.

**Business impact / operational benefit.** Supports individual accountability, which the audit trail work depends on.

**Testing & verification.** Confirmed by the product owner

**Reference.** Conversation records; no code change

**Pending action / known limitation.** Evidence is conversational, not from version control.

---

## Source references and audit completeness limitations

**Sources reviewed.** Version control for the full period (24 merges, PR #86–#109, against a baseline of PR #85 dated 27 October 2026); every pull request body and diff; production deployment history; migrations 36–38 and their applied state, confirmed by read-only query against production; the automated suites at both baseline and cut-off; `docs/SECURITY-PENDING.md`; `docs/EVOLUTION-REGISTER.md`; the step-5 production verification report; the project-context isolation validation report; and the independent review and audit passes run during the period.

**Figures are measured, not estimated.** Test assertions 258 → 548 and module counts were measured by running the suites at both revisions. Deal, task and phase counts came from read-only production queries. Merge and release counts came from version control. Where a figure could not be measured it is not stated.

**LIMITATION — conversation records.** Development conversations from earlier in the period were not available in full; earlier entries are reconstructed from pull request bodies, commit history and diffs, which are complete for the period. Where an item is evidenced only by conversation and not by version control — the user provisioning entry — that entry says so.

**LIMITATION — user acceptance testing.** Formal UAT was not conducted. *Verified* here means automated assertions, an isolated harness, read-only production queries, or confirmation by the product owner in use. The three production defects of 30 December were each confirmed fixed by the product owner; most other items were not separately user-accepted.

**LIMITATION — isolated environment.** Database testing used a throwaway local PostgreSQL instance, not a Supabase branch. Browser testing used a local harness with a simulated data layer, not a production replica — which is why one production rendering defect (PR #108) could not be reproduced before release, as that entry records.

**Scope note.** Capabilities present before 30 October 2026 are not recorded as improvements. Where an item corrected something introduced earlier in this same period, it is categorised as a regression rather than a pre-existing defect.

**Implementation freeze.** This register is a retrospective record. No application code, production data, database schema, configuration or deployment was modified in producing it, and no outstanding fix, migration, merge or deployment was initiated.
