// Data layer: relational Supabase (sales.* + core.*) in, the app's existing
// collection shapes out.
//
// Phase 0 contract: the UI keeps working on whole arrays (users, companies,
// deals, …) exactly as it did against the JSON blob; this module loads those
// arrays from the relational schema and syncs them back with wholesale
// upserts. Later phases replace wholesale syncs with per-row operations as
// each feature is reworked — the strangler pattern, applied to a data layer.
//
// The schema is the SHARED one the PMS built (core.people / core.orgs /
// core.trainings), plus this tool's own `sales` schema — see
// supabase/10-sales-port.sql. Rules that shape this file:
//   • core.people rows are shared with the PMS. The sales rank lives in
//     sales.people_detail; roster writes go through the SECURITY DEFINER
//     RPC sales.upsert_person, never straight at core.people.
//   • core.orgs is shared: the app fills gaps but never touches client_id
//     (official Eb- IDs) or another tool's columns.
//   • core.trainings is shared with the PMS: queries and prunes are scoped
//     to people on the SALES roster.
//
// Ids: every entity id is a uuid. Migrated rows carry deterministic
// md5-derived uuids (see supabase/11-migrate-blobs.sql); new rows get
// crypto.randomUUID() from the app. Append-only children (activities, deal
// moves) travel inside their parent objects with a hidden `_id` marking rows
// already persisted — sync inserts only entries without one.

import { supabase, type Client } from "./supabase";
import { tbl, RPC, type TableName } from "./tables";

/* ---------- small helpers ---------- */

const uuid = () => crypto.randomUUID();

async function rows(q: any, label: string): Promise<any[]> {
  const { data, error } = await q;
  if (error) throw new Error(label + ": " + error.message);
  return data || [];
}

function ok(error: any, label: string): boolean {
  if (error) { console.error(label, error.message || error); return false; }
  return true;
}

// The KPI blob is one standing set per person, applied month after month.
const TARGET_PERIOD = "default";

// Who is on the sales roster (core.people ids) — set by loadWorkspace, used
// to scope the shared core.trainings table to this tool's people.
let rosterIds: string[] = [];

// Tables whose load silently degraded to [] (missing migration, transient
// error). A sync against a degraded table must never prune: the app's array
// is empty because the LOAD failed, not because the rows are gone.
const degraded = new Set<string>();

// Columns this build writes that the database does not have yet. A sync that
// falls back to "save it without those columns" keeps the row but quietly
// throws away what the user typed — so it is recorded here and the app shows
// a banner naming the migration to run, rather than looking like a tool that
// forgets what you enter.
export const schemaGaps = new Set<string>();

/* ─── A1. WHICH END OF A LONG LOG GETS KEPT ────────────────────────────────
   PostgREST truncates an unbounded select, and the cut falls at the END of
   the ordered result. These three logs were ordered `.order("at")` — ASCENDING
   — so the rows that got thrown away were the NEWEST ones: exactly the rows
   every current-month figure is made of.

   While the only consumer was company-note prose that nobody scrolled to the
   bottom of, this was invisible. It stopped being invisible when the touch log
   began feeding the Performance module's "Meetings held" and the move log
   began dating wins: past the cut, a real meeting count reads 0 and a real PO
   reads as no order, with nothing on screen to say the data was trimmed.

   So: ask for the newest rows explicitly, with a ceiling well above the
   default, then hand them back OLDEST-FIRST, which is the order every existing
   consumer already expects. Nothing downstream changes except which end of a
   very long log survives.                                                   */
const LOG_CEILING = 20000;

const newestFirstThenAscending = (q: any, label: string) =>
  rows(q.limit(LOG_CEILING), label).then((r: any[]) => (r || []).slice().reverse());

/* ---------- load ---------- */

// Everything the app needs, in its existing shapes. One round of parallel
// selects; RLS decides what the signed-in person may see.
export async function loadWorkspace() {
  const [
    people, details, orgs, contacts, orgDetails, activities,
    deals, moves, targets, trainings, worklogs,
    knowledge, expenses, scrums, memory, gates,
    tasks, llds, questionSets, requests, dealStages, tempMoves, rfqLinks,
  ] = await Promise.all([
    rows(tbl(supabase, "people").select("*"), "people"),
    rows(tbl(supabase, "people_detail").select("*"), "people_detail"),
    rows(tbl(supabase, "orgs").select("*"), "orgs"),
    tbl(supabase, "contacts").select("*").then((r: any) => r.data || []),
    rows(tbl(supabase, "org_detail").select("*"), "org_detail"),
    newestFirstThenAscending(
      tbl(supabase, "org_activities").select("*").order("at", { ascending: false }),
      "org_activities"),
    rows(tbl(supabase, "deals").select("*"), "deals"),
    newestFirstThenAscending(
      tbl(supabase, "deal_moves").select("*").order("at", { ascending: false }),
      "deal_moves"),
    rows(tbl(supabase, "targets").select("*").eq("period", TARGET_PERIOD), "targets"),
    rows(tbl(supabase, "trainings").select("*"), "trainings"),
    rows(tbl(supabase, "work_updates").select("*"), "work_updates"),
    rows(tbl(supabase, "knowledge").select("*"), "knowledge"),
    rows(tbl(supabase, "travel_requests").select("*"), "travel_requests"),
    rows(tbl(supabase, "scrum_notes").select("*"), "scrum_notes"),
    rows(tbl(supabase, "memory").select("*"), "memory"),
    rows(tbl(supabase, "gate_config").select("*"), "gate_config"),
    // Phase 1 tables may not exist until 12-phase1.sql runs — degrade to empty,
    // but REMEMBER the failure so no sync ever prunes against a phantom [].
    tbl(supabase, "tasks").select("*").then((r: any) => { if (r.error) degraded.add("tasks"); return r.data || []; }),
    tbl(supabase, "llds").select("*").then((r: any) => { if (r.error) degraded.add("llds"); return r.data || []; }),
    tbl(supabase, "question_sets").select("*").then((r: any) => r.data || []),
    tbl(supabase, "requests").select("*").then((r: any) => r.data || []),
    // 23-pipeline-brain.sql tables — degrade to empty until the migration runs.
    tbl(supabase, "deal_stages").select("*").order("seq")
      .then((r: any) => { if (r.error) degraded.add("deal_stages"); return r.data || []; }),
    tbl(supabase, "temperature_moves").select("*")
      .order("at", { ascending: false }).limit(LOG_CEILING)
      .then((r: any) => (r.data || []).slice().reverse()),
    tbl(supabase, "rfq_links").select("*").order("created_at", { ascending: false })
      .then((r: any) => r.data || []),
  ]);

  const peopleById = new Map(people.map((p: any) => [p.id, p]));

  // users — only people with a sales.people_detail row appear in the Sales UI.
  const users = details
    .map((d: any) => {
      const p: any = peopleById.get(d.person_id);
      if (!p) return null;
      return {
        id: p.id, name: p.name || "", email: (p.email || "").toLowerCase(),
        role: d.role, dept: d.dept || "Sales",
        active: d.active !== false,
        // The ODM CAP number: open deals a person can carry at once.
        capacity: d.capacity == null ? 3 : Number(d.capacity),
        authId: p.auth_id || null, // null = rostered but never signed in
      };
    })
    .filter(Boolean);
  rosterIds = users.map((u: any) => u.id);
  const rosterSet = new Set(rosterIds);

  // Everyone who actually exists in core.people — the UI offers the ones
  // not yet on the sales roster for one-click adoption.
  const corePeople = people.map((p: any) => ({
    id: p.id, name: p.name || "", email: (p.email || "").toLowerCase(),
    onRoster: rosterSet.has(p.id),
  }));

  // companies — orgs that carry a sales.org_detail row are "sales companies";
  // orgs the PMS knows but sales has not touched stay out of the list.
  const actByOrg = new Map<string, any[]>();
  for (const a of activities) {
    const list = actByOrg.get(a.org_id) || [];
    list.push({ _id: a.id, at: a.at, by: a.author_id, text: a.body });
    actByOrg.set(a.org_id, list);
  }
  const orgById = new Map(orgs.map((o: any) => [o.id, o]));
  const companies = orgDetails
    .map((d: any) => {
      const o: any = orgById.get(d.org_id);
      if (!o) return null;
      return {
        id: o.id,
        cid: o.client_id || d.legacy_cid || "",
        official: !!o.client_id, // true once the Eb- ID is minted
        orgSize: o.org_size || "",
        name: o.name,
        contactPerson: d.contact_person || "", designation: d.designation || "",
        phone: d.contact_phone || "", email: d.contact_email || "",
        city: d.city || "", industry: o.industry || "",
        whatTheyDo: d.what_they_do || "", source: d.source || "",
        potential: Number(d.potential || 0), website: o.website || "",
        address: (o.address && o.address.text) || "",
        legacyCid: d.legacy_cid || "",
        plan: d.plan || {},
        accountOwner: o.owner_id, createdBy: o.owner_id,
        createdAt: d.created_at,
        custom: Array.isArray(d.custom) ? d.custom : [],
        activity: actByOrg.get(o.id) || [],
      };
    })
    .filter(Boolean);

  // deals — history rides along, ordered oldest-first like the blob did.
  const movesByDeal = new Map<string, any[]>();
  for (const m of moves) {
    const list = movesByDeal.get(m.deal_id) || [];
    list.push({
      _id: m.id, from: m.from_stage, to: m.to_stage, at: m.at, by: m.author_id,
      summary: m.summary || "", facts: m.facts || {}, risks: m.risks || [],
      next_action: m.next_action || "", transcript: m.transcript || [],
      gated: m.gated, forced: m.forced,
    });
    movesByDeal.set(m.deal_id, list);
  }
  // The deal's own stage plan and its temperature history ride on the deal.
  const stagesByDeal = new Map<string, any[]>();
  for (const s of dealStages) {
    const list = stagesByDeal.get(s.deal_id) || [];
    list.push({ _id: s.id, seq: s.seq, name: s.name, status: s.status,
      start: s.start_on || "", end: s.end_on || "", ownerId: s.owner_id || "",
      note: s.note || "", evidence: Array.isArray(s.evidence) ? s.evidence : [] });
    stagesByDeal.set(s.deal_id, list);
  }
  const tempsByDeal = new Map<string, any[]>();
  for (const m of tempMoves) {
    const list = tempsByDeal.get(m.deal_id) || [];
    /* 38-phase-provenance.sql. Without kind and retract here every move
       reads as a conversion, because this mapper drops unknown columns
       without complaint — so stageConversion would give one answer before a
       refresh and another after. `kind` is left undefined rather than
       defaulted on a database that has not run the migration, so the metric
       applies its own documented fallback in one place instead of two. */
    list.push({ _id: m.id, from: m.from_temp || "", to: m.to_temp, why: m.why || "",
      evidence: m.evidence || "", decided: m.decided, by: m.by_id || "", at: m.at,
      kind: m.kind, retract: !!m.retract,
      attachments: Array.isArray(m.attachments) ? m.attachments : [],
      criteria: m.criteria || {} });
    tempsByDeal.set(m.deal_id, list);
  }
  const dealsOut = deals.map((d: any) => ({
    id: d.id, did: d.code, companyId: d.org_id, ownerId: d.owner_id,
    // 35-deal-secondary.sql — the second person working this deal. "" not
    // null, so the <select> binds to a string like every other picker here.
    secondaryOwnerId: d.secondary_owner_id || "",
    value: Number(d.value || 0), stage: d.stage,
    // 31-deal-product.sql — "" not null, so the input binds to a string.
    product: d.product || "",
    // 32-deal-contacts.sql — this project's own person and its own background.
    contactId: d.contact_id || "", context: d.context || "",
    createdAt: d.created_at, updatedAt: d.updated_at,
    lost: d.lost, lostInfo: d.lost ? { summary: d.lost_note || "" } : undefined,
    history: movesByDeal.get(d.id) || [],
    plan: stagesByDeal.get(d.id) || [],
    planSummary: d.plan_summary || "", planUpdatedAt: d.plan_updated_at || "",
    planLog: Array.isArray(d.plan_log) ? d.plan_log : [],
    temperature: d.temperature || "cold",
    temperatureAt: d.temperature_at || "", temperatureWhy: d.temperature_why || "",
    tempHistory: tempsByDeal.get(d.id) || [],
    // deals.next_step and friends are no longer read: a deal's next action
    // is a task on that deal. The columns stay in the database — dropping
    // them is destructive and buys nothing — but nothing loads them.
  }));

  // kpis — {userId: {metric: target}}.
  const kpis: Record<string, Record<string, number>> = {};
  for (const t of targets) {
    (kpis[t.person_id] = kpis[t.person_id] || {})[t.metric] = Number(t.target || 0);
  }

  // trainings — core.trainings is shared with the PMS; show only rows that
  // belong to people on the sales roster. `resource` carries the linked
  // knowledge entry's uuid (as text) when there is one.
  const knowledgeIds = new Set(knowledge.map((k: any) => k.id));
  const trainingsOut = trainings
    .filter((t: any) => rosterSet.has(t.user_id))
    .map((t: any) => ({
      id: t.id, title: t.title, assignedTo: t.user_id, assignedBy: t.assigned_by,
      due: t.due || "", status: t.status,
      knowledgeId: knowledgeIds.has(t.resource) ? t.resource : "",
    }));

  const worklogsOut = worklogs.map((w: any) => ({
    id: w.id, userId: w.person_id, date: w.on_date, progress: w.note || "",
    score: w.score, feedback: w.feedback || "",
  }));

  const knowledgeOut = knowledge.map((k: any) => ({
    id: k.id, title: k.title, content: k.content, access: k.access,
    createdBy: k.created_by, updatedAt: k.updated_at,
  }));

  const expensesOut = expenses.map((e: any) => ({
    id: e.id, userId: e.person_id, companyId: e.org_id || "",
    purpose: e.purpose, city: e.city || "", from: e.from_date || "",
    to: e.to_date || "", mode: e.mode || "", estimate: Number(e.estimate || 0),
    notes: e.notes || "", status: e.status, decidedBy: e.decided_by,
    decidedAt: e.decided_at, decisionNote: e.decision_note || "", createdAt: e.created_at,
  }));

  const scrumsOut = scrums.map((s: any) => ({
    id: s.id, userId: s.author_id, date: s.on_date, raw: s.raw,
    tasks: (s.organized && s.organized.tasks) || [],
    summary: (s.organized && s.organized.summary) || "",
    tasked: !!(s.organized && s.organized.tasked),
    blockers: (s.organized && s.organized.blockers) || [],
    decisions: (s.organized && s.organized.decisions) || [],
    ignored: (s.organized && s.organized.ignored) || "",
    noteNo: (s.organized && s.organized.noteNo) || null,
    time: (s.organized && s.organized.time) || "",
    origin: (s.organized && s.organized.origin) || "manual",
    meetingIds: (s.organized && s.organized.meetingIds) || [],
    engine: (s.organized && s.organized.engine) || "ai",
    link: s.meet_link || "", attendance: s.attendance || {},
    source: s.source || "typed", transcript: s.transcript || "",
    transcriptUrl: s.transcript_url || "",
    _transcriptSynced: !!s.transcript,
    createdAt: s.created_at,
  }));

  const memoryOut = memory.map((m: any) => ({
    id: m.id, title: m.title, text: m.content, updatedAt: m.updated_at, by: m.created_by,
  }));

  const gatesOut: Record<string, string[]> = {};
  for (const g of gates) gatesOut[g.stage] = g.requirements || [];

  const tasksOut = tasks.map((t: any) => ({
    id: t.id, companyId: t.org_id || "", dealId: t.deal_id || "",
    assignee: t.assignee_id, author: t.author_id,
    title: t.title, details: t.details || "", due: t.due || "",
    status: t.status, source: t.source, createdAt: t.created_at, doneAt: t.done_at,
    windowStart: t.window_start || "", windowEnd: t.window_end || "",
    scrumNoteId: t.scrum_note_id || "",
    work: t.work || {}, ai: t.ai || {}, escalated: !!t.escalated,
    branchedFrom: t.branched_from || "",
    // 20-scrum-parity.sql. Older rows predate the columns, hence the defaults.
    steps: t.steps || [], conditions: t.conditions || [],
    // 22-task-stage.sql. "" not null — the <select> binds to a string.
    stage: t.stage || "",
    // 36-task-edits.sql — [] on a database that has not run it yet, so the
    // panel renders "no changes" rather than throwing.
    edits: Array.isArray(t.edits) ? t.edits : [],
  }));

  const lldsOut = llds.map((l: any) => ({
    id: l.id, companyId: l.org_id, dealId: l.deal_id || "", title: l.title,
    answers: l.answers || {}, status: l.status, createdBy: l.created_by,
    createdAt: l.created_at, updatedAt: l.updated_at,
  }));

  const qsetsOut: Record<string, { title: string; questions: string[] }> = {};
  for (const q of questionSets) qsetsOut[q.key] = { title: q.title, questions: q.questions || [] };

  const requestsOut = requests.map((r: any) => ({
    id: r.id, companyId: r.org_id || "", title: r.title, summary: r.summary || "",
    kind: r.proposed_kind || "", qty: r.qty, targetDate: r.target_date || "",
    value: Number(r.value_inr || 0), urgency: r.urgency, status: r.status,
    projectId: r.project_id || "", decidedAt: r.decided_at, decisionNote: r.decision_note || "",
    submittedBy: r.submitted_by, submittedAt: r.submitted_at,
    requirement: r.requirement || {}, ai: r.ai || {}, overtake: r.overtake || "pending",
  }));

  const rfqOut = rfqLinks.map(rfqLinkOut);

  // Client-side people. core.contacts is shared and SELECT-only to this tool;
  // writes go through sales.upsert_contact (32-deal-contacts.sql).
  const contactsOut = contacts.map(contactOut);

  /* The touch log, as rows rather than as prose.
     loadWorkspace has always fetched every org_activities row — it is one of
     the parallel selects above — and then thrown the structure away, keeping
     only `{at, by, text}` flattened into each company's notes. That discarded
     `kind`, `direction` and `occurred_at`, which is precisely what a report
     needs: "meetings held in December by Amit" is unanswerable from a note
     string. Returning the rows as well costs NO extra query. Notes stay
     exactly as they were, so nothing that reads them changes. */
  const touchesOut = activities.filter((a: any) => a && a.kind !== "note").map(touchOut);

  return {
    users, companies, deals: dealsOut, kpis, trainings: trainingsOut,
    worklogs: worklogsOut, knowledge: knowledgeOut, expenses: expensesOut,
    scrums: scrumsOut, memory: memoryOut, gates: gatesOut,
    tasks: tasksOut, llds: lldsOut, questionSets: qsetsOut, requests: requestsOut,
    rfq: rfqOut, corePeople, contacts: contactsOut, touches: touchesOut,
  };
}

/* ---------- phase 1 syncs ---------- */

export async function syncTasks(tasks: any[]): Promise<boolean> {
  const rowsIn = tasks.map((t) => ({
    id: t.id, org_id: t.companyId || null, deal_id: t.dealId || null,
    assignee_id: t.assignee, author_id: t.author || null,
    title: t.title, details: t.details || null, due: t.due || null,
    status: t.status, source: t.source || "manual",
    done_at: t.status === "done" ? (t.doneAt || new Date().toISOString()) : null,
    window_start: t.windowStart || null, window_end: t.windowEnd || null,
    scrum_note_id: t.scrumNoteId || null,
    work: t.work || {}, ai: t.ai || {}, escalated: !!t.escalated,
    branched_from: t.branchedFrom || null,
    steps: t.steps || [], conditions: t.conditions || [],
    stage: t.stage || null,
    // 36-task-edits.sql — who changed what, appended by the app.
    edits: Array.isArray(t.edits) ? t.edits.slice(-40) : [],
  }));
  // Upsert only. Tasks are created by everyone from everywhere (scrums,
  // assistant, comms, branches) — pruning against one browser's possibly
  // stale array would silently delete a teammate's fresh tasks. Deletion is
  // an explicit act: deleteTask().
  if (!rowsIn.length) return true;
  let r = await tbl(supabase, "tasks").upsert(rowsIn, { onConflict: "id" });
  /* 36-task-edits.sql may not have been run. Drop the column and retry
     rather than failing the whole save: losing the audit line is bad,
     losing the edit itself is worse, and a silent drop would read as "the
     tool does not record that" — so the gap is reported. */
  if (r.error && /edits/i.test(r.error.message || "")) {
    schemaGaps.add("tasks.edits — run supabase/36-task-edits.sql to keep the task change log");
    r = await tbl(supabase, "tasks").upsert(rowsIn.map(({ edits, ...rest }) => rest), { onConflict: "id" });
  }
  return ok(r.error, "syncTasks");
}

export async function deleteTask(id: string): Promise<boolean> {
  const { error } = await tbl(supabase, "tasks").delete().eq("id", id);
  return ok(error, "deleteTask");
}

export async function syncLlds(llds: any[]): Promise<boolean> {
  const rowsIn = llds.map((l) => ({
    id: l.id, org_id: l.companyId, deal_id: l.dealId || null, title: l.title,
    answers: l.answers || {}, status: l.status, created_by: l.createdBy || null,
  }));
  return upsertAndPrune("llds", rowsIn, llds.map((l) => l.id), "syncLlds");
}

export async function syncQuestionSet(key: string, title: string, questions: string[]): Promise<boolean> {
  const { error } = await tbl(supabase, "question_sets")
    .upsert({ key, title, questions }, { onConflict: "key" });
  return ok(error, "syncQuestionSet." + key);
}

// Mint the next official client serial from the shared core.numbering mint and
// stamp the composed Eb-<industry>-<size>-<serial> onto the org. One-way: an
// org that already has an official ID keeps it.
export async function mintClientId(orgId: string, industryCode: number, sizeCode: string): Promise<string | null> {
  const { data: existing } = await tbl(supabase, "orgs").select("client_id").eq("id", orgId).maybeSingle();
  if (existing?.client_id) return existing.client_id;
  const { data: serial, error } = await supabase.schema("core").rpc(RPC.nextNumber, { p_kind: "client_serial" });
  if (error) { console.error("mintClientId", error.message); return null; }
  const cid = "Eb-" + String(industryCode).padStart(2, "0") + "-" + sizeCode + "-" + serial;
  const { data: hit, error: e2 } = await tbl(supabase, "orgs")
    .update({ client_id: cid, org_size: sizeCode }).eq("id", orgId).select("id");
  if (e2 || !hit?.length) { console.error("mintClientId.update", e2?.message || "org row not found"); return null; }
  return cid;
}

// SOP v2.0 mint (30-sop-ids.sql): EB-C-YY-nnnn, serial resetting each
// January. `floor` is the highest serial the master register already holds
// (from /api/register?action=peek) so the DB counter can only move ABOVE the
// sheet — the register stays the ID authority, XoR-style. One-way like the
// legacy mint: an org that already carries an official ID keeps it.
export async function mintSopClientId(orgId: string, floor = 0, sizeCode?: string): Promise<string | null> {
  const { data: existing } = await tbl(supabase, "orgs").select("client_id").eq("id", orgId).maybeSingle();
  if (existing?.client_id) return existing.client_id;
  const { data: cid, error } = await supabase.rpc(RPC.nextSopId, { p_family: "EB-C", p_floor: Number(floor) || 0 });
  if (error) { console.error("mintSopClientId", error.message); return null; }
  const patch: any = { client_id: cid };
  if (sizeCode) patch.org_size = sizeCode;
  // .select verifies a row was actually stamped: a 0-row update (the org
  // insert hasn't landed yet) must be a visible failure, not a void-mint
  // whose ID exists only in the browser.
  const { data: hit, error: e2 } = await tbl(supabase, "orgs").update(patch).eq("id", orgId).select("id");
  if (e2 || !hit?.length) { console.error("mintSopClientId.update", e2?.message || "org row not found"); return null; }
  return cid as string;
}

/* ---------- client-intake chat sessions (30-sop-ids.sql) ----------
   The save-progress store for the chat that creates a client: every
   exchange upserts the row, so a half-known company survives a closed tab
   and anyone on the roster can pick the draft back up. */

const intakeOut = (r: any) => ({
  id: r.id, personId: r.person_id || "", orgId: r.org_id || "",
  status: r.status || "draft", state: r.state || "company",
  data: r.data || {}, messages: Array.isArray(r.messages) ? r.messages : [],
  createdAt: r.created_at, updatedAt: r.updated_at,
});

// Has 30-sop-ids.sql been run? Probed through intake_sessions (same
// migration file as the mint RPC) because selecting is side-effect-free —
// calling next_sop_id to "test" it would consume a real serial.
export async function sopMigrationPresent(): Promise<boolean> {
  try {
    const { error } = await tbl(supabase, "intake_sessions").select("id").limit(1);
    return !error;
  } catch { return false; }
}

export async function loadIntakeDrafts(): Promise<any[]> {
  const { data, error } = await tbl(supabase, "intake_sessions")
    .select("*").eq("status", "draft").order("updated_at", { ascending: false }).limit(20);
  if (error) { console.error("loadIntakeDrafts", error.message); return []; }
  return (data || []).map(intakeOut);
}

export async function upsertIntakeSession(s: any): Promise<boolean> {
  const { error } = await tbl(supabase, "intake_sessions").upsert({
    id: s.id, person_id: s.personId || null, org_id: s.orgId || null,
    status: s.status || "draft", state: s.state || "company",
    data: s.data || {}, messages: (s.messages || []).slice(-80),
    updated_at: new Date().toISOString(),
  }, { onConflict: "id" });
  return ok(error, "upsertIntakeSession");
}

export async function deleteIntakeSession(id: string): Promise<boolean> {
  const { error } = await tbl(supabase, "intake_sessions").delete().eq("id", id);
  return ok(error, "deleteIntakeSession");
}

// Raise a Project-ID request into the shared pipe (sales.requests → core.intake
// → ULM decides). Carries the full requirement analysis as jsonb; the summary
// column holds its text rendering so ULM's intake view reads it today.
// Returns the row's id, or null. Pass req.id to update a draft in place.
export async function submitProjectRequest(req: any): Promise<string | null> {
  const row: any = {
    org_id: req.companyId, title: req.title, summary: req.summary || null,
    proposed_kind: req.kind || null, qty: req.qty || null,
    target_date: req.targetDate || null, value_inr: Number(req.value || 0) || null,
    urgency: req.urgency || "normal", status: req.status || "submitted",
    submitted_by: req.by || null,
  };
  // requirement/ai exist only after 23-pipeline-brain.sql — retry without
  // them rather than losing the request itself.
  const withReq = { ...row, requirement: req.requirement || {}, ai: req.ai || {} };
  const save = async (r: any) => req.id
    ? tbl(supabase, "requests").update(r).eq("id", req.id).select("id").single()
    : tbl(supabase, "requests").insert(r).select("id").single();
  let { data, error } = await save(withReq);
  if (error && /requirement|column/i.test(error.message || "")) ({ data, error } = await save(row));
  if (error) { console.error("submitProjectRequest", error.message); return null; }
  return data?.id || req.id || null;
}

/* ---------- syncs (wholesale, Phase 0) ---------- */

// Roster writes go through the SECURITY DEFINER RPC — a sales admin may
// manage the sales roster without holding any core-admin role. If an email
// already belongs to a core person (a PMS engineer, say), the RPC adopts
// that row instead of duplicating it; the app picks up the real id on the
// next load.
export async function syncUsers(users: any[]): Promise<boolean> {
  let allOk = true;
  for (const u of users) {
    const { error } = await supabase.rpc(RPC.upsertPerson, {
      p_id: u.id || null,
      p_name: u.name || "",
      p_email: (u.email || "").toLowerCase() || null,
      p_role: u.role || "agent",
      p_dept: u.dept || "Sales",
      p_active: u.active !== false,
    });
    allOk = ok(error, "syncUsers." + (u.email || u.id)) && allOk;
  }
  return allOk;
}

// Capacity is a plain people_detail column (27-capacity.sql), not part of the
// upsert_person RPC — a sales admin writes it directly (RLS enforces that).
export async function setCapacity(personId: string, capacity: number): Promise<boolean> {
  const { error } = await tbl(supabase, "people_detail")
    .update({ capacity }).eq("person_id", personId);
  return ok(error, "setCapacity");
}

export async function syncCompanies(companies: any[]): Promise<boolean> {
  if (!companies.length) return true;
  // core.orgs is shared: write only the columns this tool owns a say in, and
  // never client_id (official Eb- IDs are minted, not typed).
  const orgs = companies.map((c) => ({
    id: c.id, name: c.name || "(unnamed)",
    industry: c.industry || null, website: c.website || null,
    owner_id: c.accountOwner || null,
    address: c.address ? { text: c.address } : {},
  }));
  const details = companies.map((c) => ({
    org_id: c.id, what_they_do: c.whatTheyDo || null,
    city: c.city || null, source: c.source || null,
    potential: Number(c.potential || 0),
    // once the official Eb- ID is minted, cid holds it — keep the legacy
    // pseudo-id separately and never let the official ID overwrite it
    legacy_cid: (c.official ? c.legacyCid : (c.legacyCid || c.cid)) || null,
    contact_person: c.contactPerson || null, designation: c.designation || null,
    contact_phone: c.phone || null, contact_email: c.email || null,
    custom: c.custom || [], plan: c.plan || {},
  }));
  const r1 = await tbl(supabase, "orgs").upsert(orgs, { onConflict: "id" });
  const r2 = await tbl(supabase, "org_detail").upsert(details, { onConflict: "org_id" });
  let allOk = ok(r1.error, "syncCompanies.orgs") && ok(r2.error, "syncCompanies.detail");

  // Append-only notes: persist only entries that have never been written.
  const fresh: any[] = [];
  for (const c of companies) {
    for (const a of c.activity || []) {
      if (!a._id) {
        a._id = uuid();
        fresh.push({ id: a._id, org_id: c.id, kind: "note", body: a.text || "", author_id: a.by || null, at: a.at });
      }
    }
  }
  if (fresh.length) {
    const r3 = await tbl(supabase, "org_activities").insert(fresh);
    allOk = ok(r3.error, "syncCompanies.activities") && allOk;
  }
  return allOk;
}

export async function syncDeals(deals: any[]): Promise<boolean> {
  if (!deals.length) return true;
  const dealRows = deals.map((d) => ({
    id: d.id, code: d.did, org_id: d.companyId, owner_id: d.ownerId || null,
    value: Number(d.value || 0), stage: d.stage, lost: !!d.lost,
    lost_note: (d.lostInfo && d.lostInfo.summary) || null,
    product: d.product || null,
    contact_id: d.contactId || null, context: d.context || null,
    secondary_owner_id: d.secondaryOwnerId || null,
    created_at: d.createdAt, updated_at: d.updatedAt,
  }));
  // `product` arrives with 31-deal-product.sql — on a database that hasn't
  // run it, retry without the column rather than failing every deal save.
  let r1 = await tbl(supabase, "deals").upsert(dealRows, { onConflict: "id" });

  /* 35-deal-secondary.sql may not have been run yet. Drop just that one
     column and retry BEFORE the phase-4 fallback below, which matches on a
     bare "column" and would otherwise throw away the product, contact and
     context on a database that holds them perfectly well. */
  if (r1.error && /secondary_owner_id/i.test(r1.error.message || "")) {
    schemaGaps.add("deals.secondary_owner_id — run supabase/35-deal-secondary.sql");
    r1 = await tbl(supabase, "deals")
      .upsert(dealRows.map(({ secondary_owner_id, ...rest }) => rest), { onConflict: "id" });
  }
  if (r1.error && /product|contact_id|context|column/i.test(r1.error.message || "")) {
    // The migration has not been run. Saving the rest beats losing the deal —
    // but the product, contact and context the user just typed ARE being
    // dropped, and a silent drop reads as "the tool doesn't store it". Record
    // it so the app can say so out loud.
    schemaGaps.add("deals.product / contact / context — run RUN-THIS-phase4.sql (steps 23–32)");
    r1 = await tbl(supabase, "deals")
      .upsert(dealRows.map(({ product, contact_id, context, secondary_owner_id, ...rest }) => rest), { onConflict: "id" });
  }
  let allOk = ok(r1.error, "syncDeals.deals");

  const fresh: any[] = [];
  for (const d of deals) {
    for (const h of d.history || []) {
      if (!h._id) {
        h._id = uuid();
        fresh.push({
          id: h._id, deal_id: d.id, from_stage: h.from || null, to_stage: h.to || null,
          summary: h.summary || null, facts: h.facts || {}, risks: h.risks || [],
          next_action: h.next_action || null, transcript: h.transcript || [],
          gated: !!h.gated, forced: !!h.forced, author_id: h.by || null, at: h.at,
        });
      }
    }
  }
  if (fresh.length) {
    const r2 = await tbl(supabase, "deal_moves").insert(fresh);
    allOk = ok(r2.error, "syncDeals.moves") && allOk;
  }
  return allOk;
}

/* ---------- the pipeline brain (23-pipeline-brain.sql) ----------
   Deliberately separate writers: syncDeals keeps writing only the base
   columns so it succeeds before the migration runs; each of these fails
   gracefully (console + false) rather than failing a whole deal save. */

// The deal's own stage plan: upsert every row, prune only THIS deal's rows —
// a scoped prune, never a table-wide one.
export async function saveDealPlan(dealId: string, stages: any[], meta?: { summary?: string; logEntry?: any; log?: any[] }): Promise<boolean> {
  if (degraded.has("deal_stages")) return false;
  const rowsIn = (stages || []).map((s: any, i: number) => ({
    id: (s._id = s._id || uuid()), deal_id: dealId, seq: i,
    name: s.name || "(stage)", status: s.status || "pending",
    start_on: s.start || null, end_on: s.end || null,
    owner_id: s.ownerId || null, note: s.note || null,
    evidence: Array.isArray(s.evidence) ? s.evidence : [],
  }));
  let allOk = true;
  if (rowsIn.length) {
    const { error } = await tbl(supabase, "deal_stages").upsert(rowsIn, { onConflict: "id" });
    allOk = ok(error, "saveDealPlan.upsert");
  }
  const keep = rowsIn.map((r) => r.id);
  let del = tbl(supabase, "deal_stages").delete().eq("deal_id", dealId);
  if (keep.length) del = del.not("id", "in", "(" + keep.map((i) => '"' + i + '"').join(",") + ")");
  const { error: e2 } = await del;
  allOk = ok(e2, "saveDealPlan.prune") && allOk;
  if (meta) {
    const patch: any = { plan_updated_at: new Date().toISOString() };
    if (meta.summary !== undefined) patch.plan_summary = meta.summary || null;
    if (meta.log) patch.plan_log = meta.log.slice(0, 100);
    const { error: e3 } = await tbl(supabase, "deals").update(patch).eq("id", dealId);
    allOk = ok(e3, "saveDealPlan.meta") && allOk;
  }
  return allOk;
}

// Temperature: the deal's current reading plus an append-only move.
export async function setTemperature(dealId: string, move: {
  from: string; to: string; why?: string; evidence?: string; decided?: string; by?: string;
  /* 38-phase-provenance.sql. `kind` says what the move WAS, which `decided`
     (who decided it) cannot answer. Defaults to 'conversion' so an untouched
     caller behaves exactly as it does today. */
  kind?: string; retract?: boolean;
  criteria?: any; attachments?: any[];
  /** Required when leaving won or lost: the live phase to come back to. */
  restore?: string;
}): Promise<boolean> {
  const now = new Date().toISOString();
  const kind = move.kind || "conversion";

  /* THE ONE DOOR. Authorization, the justification minimum, phase legality
     and the server-side re-check of whatever the caller claims the record
     proves all live in the function, where a browser cannot reach past them.
     It also writes the deal row, the audit row and the deal_moves row a win
     is dated from in a single transaction — the two statements below could
     previously leave a phase change with no trail. */
  const { error: rpcErr } = await supabase.rpc(RPC.movePhase, {
    p_deal: dealId,
    p_to: move.to,
    p_kind: kind,
    p_why: move.why || "",
    p_retract: !!move.retract,
    p_decided: move.decided || "human",
    p_criteria: move.criteria || {},
    p_attachments: move.attachments || [],
    p_evidence: move.evidence || null,
    p_restore: move.restore || null,
  });
  if (!rpcErr) return true;

  /* The migration has not been run yet. Fall back to the old pair of writes
     so this code is safe to deploy BEFORE the database changes — the two have
     to be able to ship in either order, or a deploy window exists in which
     nobody can move a phase. Recorded as a gap so the app can say so.

     Only a MISSING FUNCTION falls back. A refusal from the function itself —
     not an admin, justification too thin, a claim the record does not support
     — is a real answer and must surface, not be quietly retried around the
     guard it exists to enforce. */
  const msg = String((rpcErr as any).message || "");
  const missing = /could not find the function|does not exist|schema cache|PGRST202/i.test(msg);
  if (!missing) return ok(rpcErr, "setTemperature.rpc");
  schemaGaps.add("sales.move_phase — run supabase/38-phase-provenance.sql to enforce phase rules server-side");

  const r1 = await tbl(supabase, "deals").update({
    temperature: ["cold", "warm", "rfq", "hot"].includes(move.to) ? move.to
      : (["cold", "warm", "rfq", "hot"].includes(move.restore || "") ? move.restore : undefined),
    temperature_at: now, temperature_why: move.why || null,
  }).eq("id", dealId);
  let r2 = await tbl(supabase, "temperature_moves").insert({
    deal_id: dealId, from_temp: move.from || null, to_temp: move.to,
    why: move.why || null, evidence: move.evidence || null,
    decided: move.decided || "ai", by_id: move.by || null, at: now,
    kind, retract: !!move.retract,
    attachments: move.attachments || [], criteria: move.criteria || {},
  });
  /* The provenance columns arrive with the same migration as the function, so
     on a database with neither they must be dropped rather than lose the move. */
  if (r2.error && /kind|retract|attachments|criteria/i.test(r2.error.message || "")) {
    r2 = await tbl(supabase, "temperature_moves").insert({
      deal_id: dealId, from_temp: move.from || null, to_temp: move.to,
      why: move.why || null, evidence: move.evidence || null,
      decided: move.decided || "ai", by_id: move.by || null, at: now,
    });
  }
  return ok(r1.error, "setTemperature.deal") && ok(r2.error, "setTemperature.move");
}

/* saveNextStep is gone. The deal's committed step and the task that carried
   it were the same promise written twice, and they drifted the first time
   anything reworded one of them. One concept now: the next action on a deal
   is a task on that deal, written through saveTasks like any other.        */

// The client fills the RFQ in their own browser, against /api/rfq — so the
// only way this app learns they typed something is to ask again. Everything
// the salesperson sees about an RFQ (opened, filling %, submitted, sanction
// applied) comes from re-reading these rows, so the shape lives in one
// place and both the initial load and the live refresh use it.
export const rfqLinkOut = (l: any) => ({
  id: l.id, companyId: l.org_id, dealId: l.deal_id || "",
  title: l.title || "", offer: Array.isArray(l.offer) ? l.offer : [],
  note: l.note_to_client || "", contactName: l.contact_name || "",
  status: l.status, response: l.response || {},
  openedAt: l.opened_at || "", submittedAt: l.submitted_at || "",
  createdBy: l.created_by || "", createdAt: l.created_at,
});

/** Re-read every RFQ link — the client's progress, as it stands right now. */
export async function loadRfqLinks(): Promise<any[] | null> {
  const { data, error } = await tbl(supabase, "rfq_links")
    .select("*").order("created_at", { ascending: false });
  if (error) { console.error("loadRfqLinks", error.message); return null; }
  return (data || []).map(rfqLinkOut);
}

// Requests are written from outside this browser too: the RFQ form's last
// stage files a sanctioning application under the service role. Without a
// re-read, an application a client sent minutes ago is invisible until the
// salesperson reloads the whole app.
const requestOut = (r: any) => ({
  id: r.id, companyId: r.org_id || "", title: r.title, summary: r.summary || "",
  kind: r.proposed_kind || "", qty: r.qty, targetDate: r.target_date || "",
  value: Number(r.value_inr || 0), urgency: r.urgency, status: r.status,
  projectId: r.project_id || "", decidedAt: r.decided_at, decisionNote: r.decision_note || "",
  submittedBy: r.submitted_by, submittedAt: r.submitted_at,
  requirement: r.requirement || {}, ai: r.ai || {}, overtake: r.overtake || "pending",
});

/** Re-read the sanctioning requests — including ones the client filed. */
export async function loadRequests(): Promise<any[] | null> {
  const { data, error } = await tbl(supabase, "requests").select("*");
  if (error) { console.error("loadRequests", error.message); return null; }
  return (data || []).map(requestOut);
}

// RFQ links: created/updated from the app (authenticated). The public page
// reads and submits through /api/rfq — never through this client.
export async function saveRfqLink(l: any): Promise<boolean> {
  const { error } = await tbl(supabase, "rfq_links").upsert({
    id: l.id, org_id: l.companyId, deal_id: l.dealId || null,
    title: l.title || null, offer: l.offer || [], note_to_client: l.note || null,
    contact_name: l.contactName || null, status: l.status || "created",
    created_by: l.createdBy || null,
  }, { onConflict: "id" });
  return ok(error, "saveRfqLink");
}

// Off the sales roster (the shared core row survives). Admin-gated by the
// SECURITY DEFINER RPC itself.
export async function removeFromRoster(personId: string): Promise<boolean> {
  const { error } = await supabase.rpc("remove_person", { p_id: personId });
  return ok(error, "removeFromRoster");
}

// ULM's overtake call on a request — full or semi. Written from our side
// too (admins), until the ULM tool writes it itself.
export async function setRequestOvertake(id: string, overtake: string): Promise<boolean> {
  const { error } = await tbl(supabase, "requests").update({ overtake }).eq("id", id);
  return ok(error, "setRequestOvertake");
}

/* ---------- client contacts (32-deal-contacts.sql) ----------
   One company, several projects, different people on each. core.contacts is
   the shared home for them — SELECT-only to this tool, so every write goes
   through the SECURITY DEFINER RPCs, exactly like the roster. */

const contactOut = (c: any) => ({
  id: c.id, companyId: c.org_id || "", name: c.name || "",
  role: c.role || "", email: c.email || "", phone: c.phone || "",
  isPrimary: !!c.is_primary, notes: c.notes || "",
  createdAt: c.created_at,
});

/** Re-read a company's people (after adding or editing one). */
export async function loadContacts(orgId?: string): Promise<any[] | null> {
  let q = tbl(supabase, "contacts").select("*");
  if (orgId) q = q.eq("org_id", orgId);
  const { data, error } = await q;
  if (error) { console.error("loadContacts", error.message); return null; }
  return (data || []).map(contactOut);
}

/** Add or edit a client contact. Returns its id, or null. */
export async function saveContact(c: any): Promise<string | null> {
  const { data, error } = await supabase.rpc(RPC.upsertContact, {
    p_id: c.id || null, p_org: c.companyId, p_name: c.name || "",
    p_role: c.role || null, p_email: c.email || null, p_phone: c.phone || null,
    p_primary: !!c.isPrimary, p_notes: c.notes || null,
  });
  if (error) { console.error("saveContact", error.message); return null; }
  return (data as string) || c.id || null;
}

/** Remove a contact. Deals pointing at it fall back to the company primary. */
export async function deleteContact(id: string, orgId: string): Promise<boolean> {
  const { error } = await supabase.rpc(RPC.deleteContact, { p_id: id, p_org: orgId });
  return ok(error, "deleteContact");
}

/* ─── TWO PROJECTS THAT WERE ALWAYS ONE ────────────────────────────────────
   The same job gets opened twice — once as "Home" and once as
   "Distribution", once by the person who took the call and once by the
   person who logged it — and from then on the account reads as two
   pipelines. Half the tasks on one, half the touches on the other, two
   temperatures, two next steps, and no single card that tells the truth.

   Deleting the duplicate loses whatever was filed against it. So: move the
   work first, delete second.

   WHAT MOVES — everything that is a record of work, repointed at the
   surviving deal: tasks, logged touches, promises, LLDs, RFQ links and
   meetings. Every one of those is `on delete set null`, which is why
   deleting alone would have quietly orphaned them company-wide rather than
   destroying them: visible nowhere, attached to nothing.

   WHAT DIES — the duplicate's own phase history: deal_moves, deal_stages
   and temperature_moves, which cascade. Two interleaved stage histories
   cannot be merged into one honest sequence, and inventing one would be
   worse than losing the shorter of the two. The caller is told this before
   it runs, not after.

   Not a transaction. PostgREST gives no way to wrap six updates and a
   delete in one, so a failure part-way leaves some work moved and the
   source deal still standing — recoverable by running it again, which is
   why every step is idempotent and the delete comes last. A half-merge
   that keeps both deals beats a completed delete that stranded the work. */
export type MergeCount = { table: string; moved: number };

export async function mergeDeals(sourceId: string, targetId: string): Promise<{
  ok: boolean; moved: MergeCount[]; error?: string;
}> {
  if (!sourceId || !targetId || sourceId === targetId) {
    return { ok: false, moved: [], error: "Pick two different projects." };
  }
  const moved: MergeCount[] = [];
  for (const t of ["tasks", "org_activities", "commitments", "llds", "rfq_links", "meetings"] as TableName[]) {
    const { data, error } = await tbl(supabase, t)
      .update({ deal_id: targetId }).eq("deal_id", sourceId).select("id");
    if (error) {
      // A table this database has not got yet is not a failure; anything
      // else is, and we stop with the source deal intact.
      if (/does not exist|column|relation/i.test(error.message || "")) continue;
      return { ok: false, moved, error: "Could not move " + t + ": " + error.message };
    }
    if (data && data.length) moved.push({ table: t, moved: data.length });
  }
  const { error: delErr } = await tbl(supabase, "deals").delete().eq("id", sourceId);
  if (delErr) {
    return { ok: false, moved,
      error: "The work was moved, but the duplicate could not be removed: " + delErr.message };
  }
  return { ok: true, moved };
}

// Remove a deal outright — for the duplicate that gets opened twice, or the
// one a migration brought in by mistake. Deliberately an explicit act, never
// part of a sync (syncDeals is upsert-only, so one stale browser array can
// never wipe a teammate's deal).
//
// The FKs do the tidying: deal_moves, deal_stages and temperature_moves
// cascade away with it, while tasks, RFQ links, touches, commitments and
// meetings are `on delete set null` — they survive and simply stop pointing
// at a deal. Nothing else has to be swept by hand.
export async function deleteDeal(id: string): Promise<boolean> {
  const { error } = await tbl(supabase, "deals").delete().eq("id", id);
  return ok(error, "deleteDeal");
}

// Deleting a company: try the shared org first — every sales table cascades
// from core.orgs, so a clean delete sweeps the whole footprint. When another
// tool still references the org (a PMS project, say), fall back to removing
// only the SALES footprint: the org survives in core, the company leaves
// this tool.
export async function deleteCompany(orgId: string): Promise<"deleted" | "detached" | "failed"> {
  const { error } = await tbl(supabase, "orgs").delete().eq("id", orgId);
  if (!error) return "deleted";
  console.warn("deleteCompany: org kept (" + error.message + ") — detaching the sales footprint");
  let anyFail = false;
  for (const t of ["rfq_links", "commitments", "org_activities", "llds", "deals", "chats", "meetings"] as TableName[]) {
    const { error: e } = await tbl(supabase, t).delete().eq("org_id", orgId);
    if (e && !/does not exist|column/i.test(e.message || "")) { console.error("deleteCompany." + t, e.message); anyFail = true; }
  }
  {
    const { error: e } = await tbl(supabase, "tasks").delete().eq("org_id", orgId);
    if (e) { console.error("deleteCompany.tasks", e.message); anyFail = true; }
  }
  const { error: e2 } = await tbl(supabase, "org_detail").delete().eq("org_id", orgId);
  if (e2) { console.error("deleteCompany.detail", e2.message); return "failed"; }
  return anyFail ? "detached" : "detached";
}

/* ---------- Scrum Master sessions ---------- */

const sessionOut = (s: any) => ({
  id: s.id, personId: s.person_id, date: s.on_date,
  startedAt: s.started_at, finishedAt: s.finished_at || "",
  onTime: s.on_time !== false, teamScrum: s.team_scrum || "",
  scrumNoteId: s.scrum_note_id || "",
  messages: Array.isArray(s.messages) ? s.messages : [],
  covered: Array.isArray(s.covered) ? s.covered : [],
  status: s.status || "open",
});

export async function loadScrumSessions(sinceDate: string): Promise<any[]> {
  const { data, error } = await tbl(supabase, "scrum_sessions")
    .select("*").gte("on_date", sinceDate).order("on_date", { ascending: false });
  if (error) { console.error("loadScrumSessions", error.message); return []; }
  return (data || []).map(sessionOut);
}

export async function upsertScrumSession(s: any): Promise<any | null> {
  const row = {
    person_id: s.personId, on_date: s.date,
    started_at: s.startedAt || new Date().toISOString(),
    finished_at: s.finishedAt || null,
    on_time: s.onTime !== false, team_scrum: s.teamScrum || null,
    scrum_note_id: s.scrumNoteId || null,
    messages: (s.messages || []).slice(-120), covered: s.covered || [],
    status: s.status || "open",
  };
  const { data, error } = await tbl(supabase, "scrum_sessions")
    .upsert(row, { onConflict: "person_id,on_date" }).select("*").single();
  if (error) { console.error("upsertScrumSession", error.message); return null; }
  return data ? sessionOut(data) : null;
}

/* ─── TARGETS FOR A NAMED PERIOD ───────────────────────────────────────────
   sales.targets is keyed (person_id, period, metric) and this app has only
   ever written the single literal "default" — one standing target per person
   applied to every month, overwritten in place, with no record of what last
   month's target was.

   Period rows need NO migration: the unique key already allows them, and
   "default" keeps meaning what it has always meant. The standing target
   stays the fallback, so the Performance module is untouched and a person
   with no period row is not suddenly reported as having no target.

   `period` here is a dashboard period key — "2027-01", "2027-Q1", "FY26-27",
   "2027" — and the one value that is NOT allowed is "default", which would
   silently rewrite the standing target that every other screen reads.      */

export async function loadPeriodTargets(): Promise<Record<string, Record<string, Record<string, number>>>> {
  const { data, error } = await tbl(supabase, "targets")
    .select("*").neq("period", TARGET_PERIOD);
  if (error) { console.error("loadPeriodTargets", error.message); return {}; }
  const out: Record<string, Record<string, Record<string, number>>> = {};
  for (const r of data || []) {
    const per = (out[r.period] = out[r.period] || {});
    const who = (per[r.person_id] = per[r.person_id] || {});
    who[r.metric] = Number(r.target || 0);
  }
  return out;
}

export async function savePeriodTargets(
  period: string, byPerson: Record<string, Record<string, number>>
): Promise<boolean> {
  if (!period || period === TARGET_PERIOD) {
    console.error("savePeriodTargets: refusing to write the standing target set");
    return false;
  }
  const rowsIn: any[] = [];
  for (const [personId, metrics] of Object.entries(byPerson || {})) {
    for (const [metric, target] of Object.entries(metrics || {})) {
      rowsIn.push({ person_id: personId, period, metric, target: Number(target || 0) });
    }
  }
  if (!rowsIn.length) return true;
  const { error } = await tbl(supabase, "targets")
    .upsert(rowsIn, { onConflict: "person_id,period,metric" });
  return ok(error, "savePeriodTargets");
}

export async function syncKpis(kpis: Record<string, Record<string, number>>): Promise<boolean> {
  const rowsIn: any[] = [];
  for (const [personId, metrics] of Object.entries(kpis || {})) {
    for (const [metric, target] of Object.entries(metrics || {})) {
      rowsIn.push({ person_id: personId, period: TARGET_PERIOD, metric, target: Number(target || 0) });
    }
  }
  if (!rowsIn.length) return true;
  const { error } = await tbl(supabase, "targets")
    .upsert(rowsIn, { onConflict: "person_id,period,metric" });
  return ok(error, "syncKpis");
}

// Small collections that support delete-in-UI: upsert what's present, remove
// what's gone. Two hard safety rules: never prune a table whose load degraded
// (the [] is a phantom), and never turn an empty array into a full-table
// wipe — a stray leftover row is recoverable, a deleted table is not.
async function upsertAndPrune(table: TableName, rowsIn: any[], keepIds: string[], label: string, client: Client = supabase): Promise<boolean> {
  let allOk = true;
  if (rowsIn.length) {
    const { error } = await tbl(client, table).upsert(rowsIn, { onConflict: "id" });
    allOk = ok(error, label + ".upsert");
  }
  if (!keepIds.length || degraded.has(table)) return allOk;
  const list = "(" + keepIds.map((i) => '"' + i + '"').join(",") + ")";
  const { error: e2 } = await tbl(client, table).delete().not("id", "in", list);
  return ok(e2, label + ".prune") && allOk;
}

export async function syncTrainings(trainings: any[]): Promise<boolean> {
  // core.trainings is shared with the PMS — every write and every delete here
  // is scoped to people on the sales roster.
  const rowsIn = trainings.map((t) => ({
    id: t.id, user_id: t.assignedTo, title: t.title,
    resource: t.knowledgeId || null, due: t.due || null,
    status: t.status, assigned_by: t.assignedBy || null,
  }));
  let allOk = true;
  if (rowsIn.length) {
    const { error } = await tbl(supabase, "trainings").upsert(rowsIn, { onConflict: "id" });
    allOk = ok(error, "syncTrainings.upsert");
  }
  if (rosterIds.length) {
    const keep = trainings.map((t) => t.id);
    let del = tbl(supabase, "trainings").delete()
      .in("user_id", rosterIds);
    if (keep.length) del = del.not("id", "in", "(" + keep.map((i) => '"' + i + '"').join(",") + ")");
    const { error: e2 } = await del;
    allOk = ok(e2, "syncTrainings.prune") && allOk;
  }
  return allOk;
}

export async function syncWorklogs(worklogs: any[]): Promise<boolean> {
  if (!worklogs.length) return true;
  const rowsIn = worklogs.map((w) => ({
    id: w.id, person_id: w.userId, on_date: w.date, note: w.progress || "",
    score: w.score ?? null, feedback: w.feedback || null,
  }));
  const { error } = await tbl(supabase, "work_updates")
    .upsert(rowsIn, { onConflict: "person_id,on_date" });
  return ok(error, "syncWorklogs");
}

export async function syncKnowledge(knowledge: any[]): Promise<boolean> {
  const rowsIn = knowledge.map((k) => ({
    id: k.id, title: k.title, content: k.content, access: k.access,
    created_by: k.createdBy || null,
  }));
  return upsertAndPrune("knowledge", rowsIn, knowledge.map((k) => k.id), "syncKnowledge");
}

export async function syncExpenses(expenses: any[]): Promise<boolean> {
  if (!expenses.length) return true;
  const rowsIn = expenses.map((e) => ({
    id: e.id, person_id: e.userId, org_id: e.companyId || null,
    purpose: e.purpose, city: e.city || null,
    from_date: e.from || null, to_date: e.to || null, mode: e.mode || null,
    estimate: Number(e.estimate || 0), notes: e.notes || null, status: e.status,
    decided_by: e.decidedBy || null,
    decided_at: e.status === "pending" ? null : (e.decidedAt || new Date().toISOString()),
    decision_note: e.decisionNote || null, created_at: e.createdAt,
  }));
  const { error } = await tbl(supabase, "travel_requests").upsert(rowsIn, { onConflict: "id" });
  return ok(error, "syncExpenses");
}

export async function syncScrums(scrums: any[]): Promise<boolean> {
  const rowsIn = scrums.map((s) => {
    const row: any = {
      id: s.id, on_date: s.date, raw: s.raw,
      organized: { tasks: s.tasks || [], summary: s.summary || "", tasked: !!s.tasked,
                   blockers: s.blockers || [], decisions: s.decisions || [], ignored: s.ignored || "",
                   // "Note 1, Note 2…" within the day, the clock time it was
                   // written, and which recorded calls fed it.
                   noteNo: s.noteNo || null, time: s.time || null,
                   origin: s.origin || "manual", meetingIds: s.meetingIds || [],
                   engine: s.engine || "ai" },
      meet_link: s.link || null, attendance: s.attendance || {},
      source: s.source || "typed", transcript_url: s.transcriptUrl || null,
      author_id: s.userId || null, created_at: s.createdAt,
    };
    // A transcript is written once. Re-sending 40k characters on every scrum
    // save would make an ordinary edit cost megabytes.
    if (!s._transcriptSynced) row.transcript = s.transcript || null;
    return row;
  });
  // Upsert only — same reasoning as syncTasks: notes are written by the whole
  // team, so pruning against one stale array deletes someone else's note.
  if (!rowsIn.length) return true;
  const { error } = await tbl(supabase, "scrum_notes").upsert(rowsIn, { onConflict: "id" });
  return ok(error, "syncScrums");
}

export async function deleteScrum(id: string): Promise<boolean> {
  const { error } = await tbl(supabase, "scrum_notes").delete().eq("id", id);
  return ok(error, "deleteScrum");
}

export async function syncMemory(memory: any[]): Promise<boolean> {
  const rowsIn = memory.map((m) => ({
    id: m.id, title: m.title, content: m.text, created_by: m.by || null,
  }));
  return upsertAndPrune("memory", rowsIn, memory.map((m) => m.id), "syncMemory");
}

export async function syncGates(gates: Record<string, string[]>): Promise<boolean> {
  const stages = Object.keys(gates || {});
  let allOk = true;
  if (stages.length) {
    const rowsIn = stages.map((stage) => ({ stage, requirements: gates[stage] || [] }));
    const { error } = await tbl(supabase, "gate_config").upsert(rowsIn, { onConflict: "stage" });
    allOk = ok(error, "syncGates.upsert");
  }
  const q = tbl(supabase, "gate_config").delete();
  const { error: e2 } = stages.length
    ? await q.not("stage", "in", "(" + stages.map((s) => '"' + s + '"').join(",") + ")")
    : await q.neq("stage", "");
  return ok(e2, "syncGates.prune") && allOk;
}

// Brainstorming sessions — sales.meetings + ideas/decisions/challenges
// (the Phase 0 quartet). Loaded on demand per company; wholesale-synced.
export async function loadSessions(orgId: string): Promise<any[]> {
  const [m, i, d, c] = await Promise.all([
    tbl(supabase, "meetings").select("*").eq("org_id", orgId).order("created_at", { ascending: false }),
    tbl(supabase, "meeting_ideas").select("*"),
    tbl(supabase, "meeting_decisions").select("*"),
    tbl(supabase, "meeting_challenges").select("*"),
  ]);
  return (m.data || []).map((s: any) => ({
    id: s.id, companyId: s.org_id, dealId: s.deal_id || "", date: s.on_date,
    title: s.title || "", attendees: s.attendees || [], raw: s.raw || "",
    createdBy: s.author_id, createdAt: s.created_at,
    ideas: (i.data || []).filter((x: any) => x.meeting_id === s.id).sort((a: any, b: any) => a.seq - b.seq)
      .map((x: any) => ({ _id: x.id, by: x.by_name || "", authorId: x.author_id, idea: x.idea, impact: x.impact || "", value: x.value, why: x.why || "" })),
    decisions: (d.data || []).filter((x: any) => x.meeting_id === s.id).sort((a: any, b: any) => a.seq - b.seq)
      .map((x: any) => ({ _id: x.id, what: x.what, ownerName: x.owner_name || "" })),
    challenges: (c.data || []).filter((x: any) => x.meeting_id === s.id).sort((a: any, b: any) => a.seq - b.seq)
      .map((x: any) => ({ _id: x.id, challenge: x.challenge, action: x.action || "", status: x.status })),
  }));
}
export async function saveSession(s: any): Promise<boolean> {
  const r1 = await tbl(supabase, "meetings").upsert({
    id: s.id, org_id: s.companyId, deal_id: s.dealId || null, on_date: s.date,
    title: s.title || null, attendees: s.attendees || [], raw: s.raw || null, author_id: s.createdBy || null,
  }, { onConflict: "id" });
  let allOk = ok(r1.error, "saveSession.meeting");
  const kid = (x: any) => x._id || crypto.randomUUID();
  const ideas = (s.ideas || []).map((x: any, seq: number) => ({ id: (x._id = kid(x)), meeting_id: s.id, seq, author_id: x.authorId || null, by_name: x.by || null, idea: x.idea, impact: x.impact || null, value: x.value || null, why: x.why || null }));
  const decisions = (s.decisions || []).map((x: any, seq: number) => ({ id: (x._id = kid(x)), meeting_id: s.id, seq, what: x.what, owner_name: x.ownerName || null }));
  const challenges = (s.challenges || []).map((x: any, seq: number) => ({ id: (x._id = kid(x)), meeting_id: s.id, seq, challenge: x.challenge, action: x.action || null, status: x.status || "open" }));
  const children: [TableName, any[]][] = [["meeting_ideas", ideas], ["meeting_decisions", decisions], ["meeting_challenges", challenges]];
  for (const [table, rowsIn] of children) {
    if (rowsIn.length) {
      const { error } = await tbl(supabase, table).upsert(rowsIn, { onConflict: "id" });
      allOk = ok(error, "saveSession." + table) && allOk;
    }
  }
  return allOk;
}

// Every credited idea across all brainstorming sessions — for the
// Performance "Ideas & contribution" tab.
export async function loadAllIdeas(): Promise<any[]> {
  const [i, m] = await Promise.all([
    tbl(supabase, "meeting_ideas").select("*"),
    tbl(supabase, "meetings").select("id, org_id, on_date, title"),
  ]);
  const mm = new Map((m.data || []).map((x: any) => [x.id, x]));
  return (i.data || []).map((x: any) => {
    const s: any = mm.get(x.meeting_id) || {};
    return { id: x.id, by: x.by_name || "", authorId: x.author_id, idea: x.idea,
             impact: x.impact || "", value: x.value, why: x.why || "",
             companyId: s.org_id || "", date: s.on_date || "", session: s.title || "" };
  });
}

// Client touches — every call, mail, WhatsApp, meeting or visit with a
// client, and the promises made in them. org_activities is the touch log;
// kind='note' rows stay the internal activity feed and are filtered out here.
/* One mapping for a touch row, used by every reader of org_activities.
   It was written inline inside loadTouches; the workspace now returns the
   same rows for the dashboard, and two copies of this shape would drift the
   first time a column was added. Note `at` is occurred_at — WHEN IT HAPPENED,
   which is what a report must bucket by — while loggedAt is when somebody
   typed it. Back-dating a call a week later moves it in every count here. */
export const touchOut = (a: any) => ({
  id: a.id, companyId: a.org_id, kind: a.kind, direction: a.direction,
  subject: a.subject || "", body: a.body || "", contactName: a.contact_name || "",
  at: a.occurred_at || a.at, loggedAt: a.at, author: a.author_id,
  dealId: a.deal_id || "", meetingId: a.meeting_id || "",
  link: a.link || "", driveFile: a.drive_file || "", source: a.source || "manual",
  ai: a.ai || {},
});

export async function loadTouches(orgId: string): Promise<any[]> {
  const { data } = await tbl(supabase, "org_activities").select("*")
    .eq("org_id", orgId).neq("kind", "note").order("occurred_at", { ascending: false });
  return (data || []).map(touchOut);
}
/* The same log, unfiltered by company and bounded: what the whole team has
   actually done with clients lately. The assistants were answering "what is
   happening with X?" from the CRM fields alone — stage, owner, value, stale
   days — because the touch log was only ever fetched one company at a time,
   inside the company screen. So a call logged this morning was invisible to
   the question most likely to be asked about it. */
export async function loadRecentTouches(limit = 150): Promise<any[]> {
  const { data } = await tbl(supabase, "org_activities").select("*")
    .neq("kind", "note").order("occurred_at", { ascending: false }).limit(limit);
  return (data || []).map(touchOut);     // one shape, not a second copy of it
}

/* A2. The whole touch log, newest-first and bounded, mapped through the same
   touchOut as every other reader.

   loadWorkspace fetches this once at sign-in. That was fine while the log only
   fed company-note prose, which nobody expects to update without a reload. It
   stopped being fine when the log began feeding the Performance module's
   "Meetings held": a meeting logged at 11:00 did not reach the reader's own
   KPI until a full browser reload, and a dept head saw the stale figure for
   every agent on the team. This is what refreshes it in place. */
export async function loadAllTouches(): Promise<any[]> {
  /* Deliberately the SAME shape loadWorkspace produces: same note filter, same
     ordering key, same direction. They are two producers of one piece of
     state (`touches` in App), and when they disagreed the first touch anybody
     logged swapped one population for the other — every KPI figure stepping
     with no visible cause. Ordered by `at`, oldest-first, like the workspace
     copy; `occurred_at` is what a REPORT buckets by, but `at` is what the row
     cap must cut on, or a back-dated entry would evict a newer one. */
  const { data } = await tbl(supabase, "org_activities").select("*")
    .order("at", { ascending: false }).limit(LOG_CEILING);
  return (data || []).filter((a: any) => a && a.kind !== "note").map(touchOut).reverse();
}

export async function saveTouch(t: any): Promise<string | null> {
  const row = {
    id: t.id, org_id: t.companyId, kind: t.kind, direction: t.direction || "out",
    subject: t.subject || null, body: t.body || "", contact_name: t.contactName || null,
    occurred_at: t.at, author_id: t.author || null, deal_id: t.dealId || null,
    meeting_id: t.meetingId || null, link: t.link || null, drive_file: t.driveFile || null,
    source: t.source || "manual", ai: t.ai || {},
  };
  const { data, error } = await tbl(supabase, "org_activities").upsert(row, { onConflict: "id" }).select("id").single();
  if (!ok(error, "saveTouch")) return null;
  return (data && data.id) || t.id;
}

/* Remove one entry from the touch log.

   WHAT GOES: the log entry, and the write-up stored on it — the summary,
   the objections, the promises the AI pulled out — because all of that
   lives in the row's own `ai` column.

   WHAT STAYS, and this is the part worth being deliberate about: the TASKS
   and the COMMITMENT rows that were raised from it when somebody approved
   the write-up. `commitments.activity_id` is `on delete set null`, so they
   survive pointing at nothing, and tasks were never linked to the touch at
   all. That is the right default. Those are records the team may already be
   working — a name on them, a date moved, progress logged — and deleting
   somebody's open work because a duplicate log entry was tidied away is a
   far worse surprise than leaving a promise behind. The UI says so before
   it deletes, and counts what will be left, so it is a decision rather
   than a discovery.

   No role check. Any signed-in teammate may do this: the policy on
   org_activities is `for all to authenticated`, and a log everyone is
   asked to keep is a log everyone must be able to correct. */
export async function deleteTouch(id: string): Promise<boolean> {
  const { error } = await tbl(supabase, "org_activities").delete().eq("id", id);
  return ok(error, "deleteTouch");
}

export async function loadCommitments(orgId?: string): Promise<any[]> {
  let q = tbl(supabase, "commitments").select("*").order("due", { ascending: true });
  if (orgId) q = q.eq("org_id", orgId);
  const { data } = await q;
  return (data || []).map((c: any) => ({
    id: c.id, companyId: c.org_id, activityId: c.activity_id || "", taskId: c.task_id || "",
    side: c.side, what: c.what, toWhom: c.to_whom || "", ownerId: c.owner_id,
    due: c.due || "", certainty: c.certainty, status: c.status,
    closedAt: c.closed_at, closedNote: c.closed_note || "", evidence: c.evidence || "",
    createdAt: c.created_at,
  }));
}
export async function saveCommitments(list: any[]): Promise<boolean> {
  if (!list.length) return true;
  const rowsIn = list.map((c) => ({
    id: c.id, org_id: c.companyId, activity_id: c.activityId || null, task_id: c.taskId || null,
    side: c.side || "us", what: c.what, to_whom: c.toWhom || null, owner_id: c.ownerId || null,
    due: c.due || null, certainty: c.certainty || "promised", status: c.status || "open",
    closed_at: c.status && c.status !== "open" ? (c.closedAt || new Date().toISOString()) : null,
    closed_note: c.closedNote || null, evidence: c.evidence || null, created_by: c.createdBy || null,
  }));
  const { error } = await tbl(supabase, "commitments").upsert(rowsIn, { onConflict: "id" });
  return ok(error, "saveCommitments");
}

// Chat threads — one per person per day; org_id scopes a thread to a company
// ("Ask the AI" on the record) while null is the personal Assistant.
// select→insert/update instead of upsert: the uniqueness lives in two partial
// indexes (with/without org), which ON CONFLICT can't target generically.
function chatScope(q: any, personId: string, date: string, orgId?: string | null) {
  q = q.eq("person_id", personId).eq("on_date", date);
  return orgId ? q.eq("org_id", orgId) : q.is("org_id", null);
}
export async function loadChat(personId: string, date: string, orgId?: string | null): Promise<any[]> {
  const { data } = await chatScope(tbl(supabase, "chats").select("messages"), personId, date, orgId).maybeSingle();
  return (data && data.messages) || [];
}
export async function loadChatDates(personId: string, orgId?: string | null): Promise<string[]> {
  let q = tbl(supabase, "chats").select("on_date").eq("person_id", personId);
  q = orgId ? q.eq("org_id", orgId) : q.is("org_id", null);
  const { data } = await q.order("on_date", { ascending: false }).limit(60);
  return (data || []).map((r: any) => r.on_date);
}
// The whole work chat log for one client — every person, every date. This is
// where deal-copilot, stage-gate and Ask-the-AI conversations all land.
export async function loadClientLog(orgId: string): Promise<any[]> {
  const { data } = await tbl(supabase, "chats").select("person_id,on_date,messages")
    .eq("org_id", orgId).order("on_date", { ascending: false }).limit(30);
  return (data || []).map((r: any) => ({ personId: r.person_id, date: r.on_date, messages: r.messages || [] }));
}

// The same log across EVERY client — for the sidebar Work Chat Logs view.
export async function loadAllClientLogs(): Promise<any[]> {
  const { data } = await tbl(supabase, "chats").select("person_id,on_date,org_id,messages")
    .not("org_id", "is", null).order("on_date", { ascending: false }).limit(80);
  return (data || []).map((r: any) => ({ personId: r.person_id, date: r.on_date, orgId: r.org_id, messages: r.messages || [] }));
}

export async function saveChat(personId: string, date: string, messages: any[], orgId?: string | null): Promise<boolean> {
  const { data } = await chatScope(tbl(supabase, "chats").select("id"), personId, date, orgId).maybeSingle();
  if (data?.id) {
    const { error } = await tbl(supabase, "chats").update({ messages }).eq("id", data.id);
    return ok(error, "saveChat.update");
  }
  const { error } = await tbl(supabase, "chats")
    .insert({ person_id: personId, on_date: date, messages, org_id: orgId || null });
  return ok(error, "saveChat.insert");
}

/* ---------- auth ---------- */
