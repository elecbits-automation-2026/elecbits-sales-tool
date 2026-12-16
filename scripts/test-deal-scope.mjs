#!/usr/bin/env node
// Which deal does a record belong to? — run: node scripts/test-deal-scope.mjs
//
// This is the rule that decides whether a task, a touch or an RFQ link shows
// up on a given deal, and — the part that actually bit us — whether it is
// fed to the AI as evidence for that deal. Getting it wrong is not a visual
// glitch: the copilot wrote a next step about a client's OTHER product.
//
// Two live deals on one company is the case to hold onto. Everything here
// is that case.

import { belongsToDeal, dealContact, nextStepState, soleDealId, liveDeals,
         dealPeople, onDeal, onDealAny, matchDeal, dealSignal,
         detachChildren } from "../src/lib/scope.ts";

let pass = 0, fail = 0;
const results = [];
const check = (name, cond, got) => {
  if (cond) { pass++; results.push(["PASS", name, ""]); }
  else { fail++; results.push(["FAIL", name, JSON.stringify(got)]); }
};

// Schneider Electric, two deals running at once — the real report.
const SCHNEIDER = "org-schneider", HONEYWELL = "org-honeywell";
const dpb  = { id: "deal-dpb", companyId: SCHNEIDER, lost: false };
const ups  = { id: "deal-ups", companyId: SCHNEIDER, lost: false };
const dead = { id: "deal-old", companyId: SCHNEIDER, lost: true };
const solo = { id: "deal-solo", companyId: HONEYWELL, lost: false };
const both = [dpb, ups, dead, solo];

/* 1 — a record naming a deal belongs to that deal, and to no other */
{
  const t = { dealId: "deal-ups", companyId: SCHNEIDER, title: "chase UPS WiFi dongle" };
  check("a deal's own task shows on that deal", belongsToDeal(t, ups, both), true);
  check("…and NOT on its sibling (the reported bug)", !belongsToDeal(t, dpb, both), belongsToDeal(t, dpb, both));
}

/* 2 — an unbound task with siblings around must not pick a deal */
{
  const t = { dealId: "", companyId: SCHNEIDER, title: "call Schneider about the LLD" };
  check("company-level task is withheld while two deals are live", !belongsToDeal(t, dpb, both), true);
  check("…withheld from the sibling too — not shown twice", !belongsToDeal(t, ups, both), true);
}

/* 3 — but a lone-deal company keeps the helpful fallback */
{
  const t = { dealId: "", companyId: HONEYWELL, title: "send Honeywell the quote" };
  check("company-level task DOES show when there is one live deal", belongsToDeal(t, solo, both), true);
}

/* 4 — lost deals don't count as siblings: closing one restores the fallback */
{
  const onlyLive = [{ id: "deal-a", companyId: SCHNEIDER, lost: false }, dead];
  const t = { dealId: "", companyId: SCHNEIDER };
  check("a lost sibling does not suppress the fallback", belongsToDeal(t, onlyLive[0], onlyLive), true);
}

/* 5 — never cross a company boundary */
{
  const t = { dealId: "", companyId: HONEYWELL };
  check("another company's task never attaches", !belongsToDeal(t, dpb, both), true);
}

/* 6 — an orphaned record (its deal was deleted) behaves like company-level */
{
  const orphan = { dealId: "", companyId: SCHNEIDER };
  check("an orphan stays off a deal that has a live sibling", !belongsToDeal(orphan, ups, both), true);
}

/* 7 — the degenerate inputs the UI will hand it on first paint */
{
  check("no item → false", !belongsToDeal(null, dpb, both), true);
  check("no deal → false", !belongsToDeal({ dealId: "x" }, null, both), true);
  /* This used to assert `true`, and that assertion WAS the bug: it pinned
     down "an item naming neither a deal nor a company matches anyway".
     The intent was only "do not crash when the deals list is missing", so
     that is what it checks now — and the answer is no, because a record
     filed against nothing belongs to nothing. */
  check("no deals list → no crash, and an unscoped record still matches nothing",
    belongsToDeal({ dealId: "" }, dpb, undefined) === false, true);
  /* THE REPORTED CASE. Two old Sunrise tasks whose company had been lost
     were appearing in the Done list of every single-project client's deal
     room at once. `dpb` has a live sibling so it was never affected; the
     leak only hit a client with exactly one live deal, which is most of
     them. */
  const lone = { id: "deal-lone", companyId: "org-lone", lost: false };
  check("an unscoped record does NOT leak into a one-project client's room",
    !belongsToDeal({ dealId: "", companyId: "" }, lone, [lone]), "orphan");
  check("…nor with the fields simply absent", !belongsToDeal({}, lone, [lone]), "orphan");
  check("…while a record filed against that company still reaches it",
    belongsToDeal({ companyId: "org-lone" }, lone, [lone]), "company-level still works");
  check("a record with no company still matches its own deal", belongsToDeal({ dealId: "deal-dpb" }, dpb, both), true);
}

/* 8 — the same rule decides a project's POC: the deal's own person wins,
       and only a company with one project inherits the company contact */
{
  const rakesh = { id: "c-rakesh", companyId: SCHNEIDER, name: "Rakesh", role: "R&D lead", isPrimary: false };
  const priya  = { id: "c-priya",  companyId: SCHNEIDER, name: "Priya",  role: "Procurement", isPrimary: true };
  const people = [rakesh, priya];
  const comp = { id: SCHNEIDER, contactPerson: "Reception", designation: "" };
  const pick = (deal) => dealContact(deal, comp, people);

  check("a deal with its own POC gets that person",
    pick({ ...dpb, contactId: "c-rakesh" }).name === "Rakesh", pick({ ...dpb, contactId: "c-rakesh" }));
  check("…and its sibling gets ITS person, not Rakesh",
    pick({ ...ups, contactId: "c-priya" }).name === "Priya", pick({ ...ups, contactId: "c-priya" }));
  check("a deal naming nobody falls back to the company primary",
    pick(dpb).name === "Priya" && pick(dpb).inherited === true, pick(dpb));
  check("the fallback is flagged inherited, so the UI can say so",
    pick(dpb).inherited === true, pick(dpb));
  check("with no contacts at all, the company's own field answers",
    dealContact(dpb, comp, []).name === "Reception", dealContact(dpb, comp, []));
  check("a contact from another company is never picked",
    dealContact(solo, { id: HONEYWELL }, people) === null, dealContact(solo, { id: HONEYWELL }, people));
}

/* 9 — IS THIS DEAL COMMITTED? The reported bug: a deal with two assigned
       tasks on the board said "nothing committed" directly above them.
       Committed means somebody's name is on live work, with a date. */
{
  const TODAY = "2026-09-29", PAST = "2026-09-01", SOON = "2026-10-01";
  const st = (deal, tasks) => nextStepState(deal, tasks, both, TODAY);
  // Shreya's two tasks on the DPB deal — exactly the screenshot.
  const shreya = [
    { id: "t1", dealId: "deal-dpb", status: "open", assignee: "u-shreya", due: SOON },
    { id: "t2", dealId: "deal-dpb", status: "open", assignee: "u-shreya", due: SOON },
  ];

  check("two assigned tasks → committed, not 'nothing committed'",
    st(dpb, shreya).key === "committed", st(dpb, shreya));
  check("…and it counts them, so the panel can say how many",
    st(dpb, shreya).tasks === 2, st(dpb, shreya));
  check("…and reports the nearest promised date",
    st(dpb, shreya).due === SOON, st(dpb, shreya));
  check("…while the sibling deal stays uncommitted",
    st(ups, shreya).key === "none", st(ups, shreya));

  check("tasks with nobody on them → NOT committed",
    st(dpb, [{ id: "t3", dealId: "deal-dpb", status: "open", due: SOON }]).key === "none",
    st(dpb, [{ id: "t3", dealId: "deal-dpb", status: "open", due: SOON }]));
  check("…and it says how many are unowned, which is the fix to make",
    st(dpb, [{ id: "t3", dealId: "deal-dpb", status: "open" },
             { id: "t4", dealId: "deal-dpb", status: "open" }]).unowned === 2,
    st(dpb, [{ id: "t3", dealId: "deal-dpb", status: "open" }, { id: "t4", dealId: "deal-dpb", status: "open" }]));
  check("one assigned + one unowned is still committed, with the gap named",
    st(dpb, [shreya[0], { id: "t5", dealId: "deal-dpb", status: "open" }]).key === "committed"
      && st(dpb, [shreya[0], { id: "t5", dealId: "deal-dpb", status: "open" }]).unowned === 1,
    st(dpb, [shreya[0], { id: "t5", dealId: "deal-dpb", status: "open" }]));

  check("an assigned task past its date → overdue",
    st(dpb, [{ ...shreya[0], due: PAST }]).key === "overdue", st(dpb, [{ ...shreya[0], due: PAST }]));
  check("…and the overdue date shown is the missed one, not the nearest",
    st(dpb, [{ ...shreya[0], due: PAST }, shreya[1]]).due === PAST,
    st(dpb, [{ ...shreya[0], due: PAST }, shreya[1]]));
  check("an assigned task with no date at all is still a commitment",
    st(dpb, [{ id: "t6", dealId: "deal-dpb", status: "open", assignee: "u-shreya" }]).key === "committed",
    st(dpb, [{ id: "t6", dealId: "deal-dpb", status: "open", assignee: "u-shreya" }]));

  check("done tasks do not hold a deal committed",
    st(dpb, [{ ...shreya[0], status: "done" }]).key === "none", st(dpb, [{ ...shreya[0], status: "done" }]));
  check("…and that case is flagged closedOut, not mistaken for an empty deal",
    st(dpb, [{ ...shreya[0], status: "done" }]).closedOut === true, st(dpb, [{ ...shreya[0], status: "done" }]));
  check("a deal with no tasks at all is not closedOut",
    !st(dpb, []).closedOut, st(dpb, []));

  /* deals.next_step is GONE as a concept. A deal carrying the old columns
     must be judged on its tasks alone, or the two ideas are still both
     alive and still free to disagree — which is what this removed. */
  const withStep = { ...dpb, nextStep: "Walk Gopinath through the LLD", nextStepDue: SOON };
  check("a leftover written step does NOT make a deal committed",
    st(withStep, []).key === "none", st(withStep, []));
  check("…nor overdue, however long past its date",
    st({ ...withStep, nextStepDue: PAST }, []).key === "none", st({ ...withStep, nextStepDue: PAST }, []));
  check("a leftover step cannot outweigh the tasks",
    st({ ...withStep, nextStepDue: PAST }, shreya).key === "committed",
    st({ ...withStep, nextStepDue: PAST }, shreya));
  check("the verdict ignores step fields entirely",
    JSON.stringify(st(withStep, shreya)) === JSON.stringify(st(dpb, shreya)), st(withStep, shreya));
  check("no step key is reported any more — one concept, not two",
    st(dpb, shreya).step === undefined, st(dpb, shreya));

  check("a lost deal is closed, whatever is assigned on it",
    st(dead, [{ ...shreya[0], dealId: "deal-old" }]).key === "closed",
    st(dead, [{ ...shreya[0], dealId: "deal-old" }]));
  check("a won deal is closed too",
    st({ ...dpb, stage: "po" }, shreya).key === "closed", st({ ...dpb, stage: "po" }, shreya));
  check("no deal → a shape, never a crash",
    nextStepState(null, shreya, both, TODAY).key === "none", nextStepState(null, shreya, both, TODAY));
  check("no tasks argument → not committed, and no crash",
    nextStepState(withStep, null, both, TODAY).key === "none", nextStepState(withStep, null, both, TODAY));

  // The lone-deal company: a company-level task with no dealId still counts.
  check("on a one-deal company an unstamped assigned task commits the deal",
    st(solo, [{ id: "t7", companyId: HONEYWELL, status: "open", assignee: "u-varun", due: SOON }]).key === "committed",
    st(solo, [{ id: "t7", companyId: HONEYWELL, status: "open", assignee: "u-varun", due: SOON }]));
  check("…but on a two-deal company it commits neither",
    st(dpb, [{ id: "t8", companyId: SCHNEIDER, status: "open", assignee: "u-varun", due: SOON }]).key === "none",
    st(dpb, [{ id: "t8", companyId: SCHNEIDER, status: "open", assignee: "u-varun", due: SOON }]));
}

/* 10 — WHICH PROJECT DOES A NEW TASK MEAN? soleDealId is belongsToDeal asked
        forwards, at write time. The two MUST agree, or the tool writes a
        deal that reading then refuses to show. */
{
  // A company whose only other deal is CLOSED WON: one live project, so
  // there is nothing to be ambiguous about — this is the case that caught
  // the two functions disagreeing.
  const wonOld = { id: "deal-won", companyId: HONEYWELL, lost: false, stage: "po" };
  const withWon = [...both, wonOld];

  check("two live deals → refuses to guess",
    soleDealId(SCHNEIDER, both) === "", soleDealId(SCHNEIDER, both));
  check("one live deal → that deal, no question asked",
    soleDealId(HONEYWELL, both) === "deal-solo", soleDealId(HONEYWELL, both));
  check("a CLOSED WON deal is not a second live project",
    soleDealId(HONEYWELL, withWon) === "deal-solo", soleDealId(HONEYWELL, withWon));
  check("…and reading agrees — the orphan still shows on the live one",
    belongsToDeal({ companyId: HONEYWELL }, solo, withWon), withWon.length);
  check("a LOST deal is not a second live project either",
    soleDealId(SCHNEIDER, [dpb, dead]) === "deal-dpb", soleDealId(SCHNEIDER, [dpb, dead]));
  check("no company named → no deal guessed",
    soleDealId("", both) === "", soleDealId("", both));
  check("a company with no deals at all → no deal guessed",
    soleDealId("org-nobody", both) === "", soleDealId("org-nobody", both));
  check("no deals list → no crash",
    soleDealId(SCHNEIDER, null) === "", soleDealId(SCHNEIDER, null));
  check("liveDeals excludes won and lost together",
    liveDeals(SCHNEIDER, [dpb, ups, dead, { id: "w", companyId: SCHNEIDER, stage: "po" }]).length === 2,
    liveDeals(SCHNEIDER, [dpb, ups, dead]).length);

  // The reported case: a task written in My Tasks against Schneider.
  check("a task raised on a six-project client stays company-wide",
    soleDealId(SCHNEIDER, both) === "", soleDealId(SCHNEIDER, both));
  check("…and is correctly invisible in each deal room until claimed",
    !belongsToDeal({ companyId: SCHNEIDER }, dpb, both) && !belongsToDeal({ companyId: SCHNEIDER }, ups, both),
    "both false");
}

/* ─── TWO PEOPLE ON A DEAL ─────────────────────────────────────────────────
   The reported case: Garvit was added to the roster, signed in, and saw one
   deal — the one he owned. The team's other deals were not restricted from
   him, they simply were not on his board, because "mine" meant owner_id.
   A secondary is how a second person working an account gets to see it.

   The thing worth testing is that the two halves stay DIFFERENT. onDeal is
   "is this person involved" and answers for both; capacity and the stale
   nag ask "who is answerable" and must keep answering with one person. A
   change that quietly made them the same would look like it worked.        */
{
  const SAURAV = "u-saurav", GARVIT = "u-garvit", SHREYA = "u-shreya";
  const solo    = { id: "d1", ownerId: SAURAV };
  const shared  = { id: "d2", ownerId: SAURAV, secondaryOwnerId: GARVIT };
  const orphan  = { id: "d3", ownerId: "", secondaryOwnerId: "" };
  const selfPair = { id: "d4", ownerId: SAURAV, secondaryOwnerId: SAURAV };

  check("a deal with one owner names one person",
    dealPeople(solo).length === 1 && dealPeople(solo)[0] === SAURAV, dealPeople(solo));
  check("a shared deal names both, primary first",
    JSON.stringify(dealPeople(shared)) === JSON.stringify([SAURAV, GARVIT]), dealPeople(shared));
  check("an unassigned deal names nobody", dealPeople(orphan).length === 0, dealPeople(orphan));
  check("no deal at all → nobody, not a crash", dealPeople(null).length === 0, dealPeople(null));

  // THE POINT OF THE WHOLE CHANGE.
  check("the secondary IS on the deal — this is what puts it on his board",
    onDeal(shared, GARVIT), shared);
  check("…and the primary still is",  onDeal(shared, SAURAV), shared);
  check("somebody on neither seat is not on the deal", !onDeal(shared, SHREYA), shared);
  check("a secondary on ONE deal does not get the owner's other deals",
    !onDeal(solo, GARVIT), solo);

  /* THE ASYMMETRY THAT MUST SURVIVE. Visibility unions both seats; capacity
     does not. If capacity ever started using onDeal, one piece of work would
     be charged to two people and both could read "At Capacity" for it. */
  const board = [solo, shared];
  const carries = (who) => board.filter((d) => d.ownerId === who).length;
  const sees = (who) => board.filter((d) => onDeal(d, who)).length;
  check("Garvit SEES the shared deal", sees(GARVIT) === 1, sees(GARVIT));
  check("…but carries none of it — capacity stays with the primary",
    carries(GARVIT) === 0, carries(GARVIT));
  check("Saurav carries both, and the shared one is not double-counted",
    carries(SAURAV) === 2 && sees(SAURAV) === 2, { carries: carries(SAURAV), sees: sees(SAURAV) });

  check("an empty user id never matches an unassigned deal",
    !onDeal(orphan, "") && !onDeal(orphan, undefined), orphan);
  check("…nor does it match a deal that HAS owners",
    !onDeal(shared, ""), shared);

  // Mirrors the CHECK constraint in 35-deal-secondary.sql: one person must
  // not occupy both seats, or they are counted twice everywhere.
  check("the same person in both seats counts once",
    dealPeople(selfPair).length === 1, dealPeople(selfPair));

  // onDealAny is the pipeline's scope test: "is anyone I'm scoped to on it?"
  check("a dept head's scope picks up a deal where a team member is SECOND",
    onDealAny(shared, [SHREYA, GARVIT]), shared);
  check("…and does not pick up one where nobody in scope is on it",
    !onDealAny(solo, [SHREYA, GARVIT]), solo);
  check("an empty scope matches nothing", !onDealAny(shared, []), shared);
  check("an unassigned deal is in nobody's scope — it is surfaced another way",
    !onDealAny(orphan, [SAURAV, GARVIT, SHREYA]), orphan);
}

/* ─── WHICH PROJECT DID THEY MEAN? ─────────────────────────────────────────
   The reported case, verbatim: somebody dictated "for the hmi project with
   Schneider Electric I want Garvit to check with Vinay sir if the quotes
   are ready". The organiser resolved the client and nothing else, so the
   task was filed company-wide — and Schneider has several live projects,
   so belongsToDeal matched none of them and the task appeared in no deal
   room at all. Named as plainly as a human can name a thing, and lost.   */
{
  const SE = "org-se";
  const hmi    = { id: "d-hmi",   companyId: SE, did: "EB-D-0031", product: "HMI panel" };
  const ipc    = { id: "d-ipc",   companyId: SE, did: "EB-D-0032", product: "Industrial PC" };
  const dongle = { id: "d-dong",  companyId: SE, did: "EB-D-0013", product: "UPS Wifi Dongle" };
  const won    = { id: "d-won",   companyId: SE, did: "EB-D-0001", product: "HMI panel", stage: "po" };
  const se = [hmi, ipc, dongle, won];

  check("the reported sentence now finds the HMI project",
    matchDeal("for the hmi project with Schneider Electric I want Garvit to check with Vinay sir if the quotes are ready", se, SE) === hmi,
    (matchDeal("for the hmi project with Schneider Electric", se, SE) || {}).id);
  check("a deal code said outright wins",
    matchDeal("chase EB-D-0013 for the quote", se, SE) === dongle,
    (matchDeal("chase EB-D-0013", se, SE) || {}).id);
  check("the whole product name matches",
    matchDeal("send the Industrial PC specs over", se, SE) === ipc,
    (matchDeal("send the Industrial PC specs over", se, SE) || {}).id);
  check("one distinctive word is enough — 'the dongle'",
    matchDeal("ping them about the dongle", se, SE) === dongle,
    (matchDeal("ping them about the dongle", se, SE) || {}).id);

  /* The ones that MUST return null. A wrong project is worse than none:
     company-wide is visibly unfiled and the UI asks, whereas a confident
     wrong answer files the work under somebody else's product. */
  check("a sentence naming no project stays unfiled",
    matchDeal("call Schneider about the renewal", se, SE) === null,
    (matchDeal("call Schneider about the renewal", se, SE) || {}).id);
  check("'project' alone identifies nothing",
    matchDeal("follow up on the project", se, SE) === null,
    (matchDeal("follow up on the project", se, SE) || {}).id);
  check("a word two live projects share does not pick a winner",
    matchDeal("the UPS thing", [hmi, dongle, { id: "d-ups2", companyId: SE, product: "UPS Controller" }], SE) === null,
    "tie → null");

  // A company with exactly one live project needs no naming at all.
  check("one live project → that one, whatever the text says",
    matchDeal("do the thing", [hmi, won], SE) === hmi, "sole live");
  check("a WON project is not a candidate",
    matchDeal("hmi panel", [won, ipc], SE) === ipc || matchDeal("hmi panel", [won, ipc], SE) === null,
    (matchDeal("hmi panel", [won, ipc], SE) || {}).id);

  check("no company → nothing to match against", matchDeal("hmi", se, "") === null, "none");
  check("a company with no deals → null", matchDeal("hmi", se, "org-other") === null, "none");
  check("empty text on a multi-project client → null, not a guess",
    matchDeal("", se, SE) === null, "none");
  check("no deals list → no crash", matchDeal("hmi", null, SE) === null, "none");
}

/* ─── THE CARD AND THE ROOM MUST AGREE ─────────────────────────────────────
   Reported: the Bestec card on the board was amber with the clock showing
   5d, and the room behind it said "committed" in green — same deal, same
   moment, two answers. The card's rule was
   `ns.key === "none" || stale >= STALE_AMBER`, so a PHASE that had not
   moved in five days outvoted three tasks assigned and due next week.

   dealSignal is now the only rule, and it reads the commitment alone.
   Staleness keeps its own clock on the card and its own banner at 8 days;
   what it no longer does is overrule a promise that is being kept.      */
{
  const TODAY = "2026-11-03", SOON = "2026-11-05", PAST = "2026-10-20";
  const deal = { id: "d-bestec", companyId: "org-bestec" };
  const sig = (tasks, d) => dealSignal(d || deal, nextStepState(d || deal, tasks, [deal], TODAY));

  // The reported deal: three assigned, due in two days, phase untouched for
  // five. The number the old rule tripped on is not an input here at all.
  const committed = [
    { id: "a", dealId: "d-bestec", status: "open", assignee: "u-shreya", due: SOON },
    { id: "b", dealId: "d-bestec", status: "open", assignee: "u-garvit", due: SOON },
    { id: "c", dealId: "d-bestec", status: "open", assignee: "u-garvit", due: SOON },
  ];
  check("the reported deal is GREEN on the board, as the room already said",
    sig(committed) === "green", sig(committed));
  check("…and the room agrees, because it is the same function",
    dealSignal(deal, nextStepState(deal, committed, [deal], TODAY)) === "green", "same");

  check("a missed date is red", sig([{ id: "a", dealId: "d-bestec", status: "open", assignee: "u-shreya", due: PAST }]) === "red",
    sig([{ id: "a", dealId: "d-bestec", status: "open", assignee: "u-shreya", due: PAST }]));
  check("nothing promised at all is amber", sig([]) === "amber", sig([]));
  check("work with nobody's name on it is amber, not green",
    sig([{ id: "a", dealId: "d-bestec", status: "open", assignee: "", due: SOON }]) === "amber",
    sig([{ id: "a", dealId: "d-bestec", status: "open", assignee: "", due: SOON }]));
  check("a lost deal is red whatever is on it",
    sig(committed, { ...deal, lost: true }) === "red", sig(committed, { ...deal, lost: true }));

  // Every task done and nothing owed: settled, not a failure.
  check("all done and nothing owed is not red",
    sig([{ id: "a", dealId: "d-bestec", status: "done", assignee: "u-shreya", due: PAST }]) !== "red",
    sig([{ id: "a", dealId: "d-bestec", status: "done", assignee: "u-shreya", due: PAST }]));

  check("no commit state at all → amber, never a crash",
    dealSignal(deal, null) === "amber" && dealSignal(null, null) === "amber", "safe");
}

/* 14 — deleting a task that has children.

   The bug this pins down did not look like a delete bug. `branched_from`
   is a self-FK with `on delete set null`, so removing a parent nulls its
   children in the database — and the browser, still holding them pointed
   at the dead id, re-sent them on the next whole-array upsert. The FK
   rejected the batch, so NOTHING saved: not the delete, not a tick, not a
   due date. And it kept failing on every save after that, because local
   state never stopped naming the id. One click ended writing for the
   session, with a red save flag and no explanation. */
{
  const P = { id: "t-parent", dealId: "deal-ups", status: "open" };
  const C = { id: "t-child",  dealId: "deal-ups", status: "open", branchedFrom: "t-parent" };
  const D = { id: "t-done",   dealId: "deal-ups", status: "done", branchedFrom: "t-parent" };
  const U = { id: "t-other",  dealId: "deal-ups", status: "open", branchedFrom: "t-elsewhere" };
  const all = [P, C, D, U];

  const left = detachChildren(all, "t-parent");
  check("the deleted task is gone", !left.some((t) => t.id === "t-parent"), left.map((t) => t.id));
  check("everything else survives", left.length === 3, left.length);

  check("THE BUG: no survivor still names the deleted parent",
    !left.some((t) => t.branchedFrom === "t-parent"),
    left.filter((t) => t.branchedFrom === "t-parent"));
  check("…a finished child is cut loose too — it is upserted in the same batch",
    left.find((t) => t.id === "t-done").branchedFrom === null,
    left.find((t) => t.id === "t-done"));

  check("a child of someone ELSE is left alone",
    left.find((t) => t.id === "t-other").branchedFrom === "t-elsewhere",
    left.find((t) => t.id === "t-other"));

  check("the input array is not mutated",
    C.branchedFrom === "t-parent" && all.length === 4, [C.branchedFrom, all.length]);

  // A cut-loose child is a root on its own terms, not one that merely looks
  // like a root because the parent it still names is missing from the list.
  check("the child is now a genuine top-level task",
    !left.find((t) => t.id === "t-child").branchedFrom, left.find((t) => t.id === "t-child"));

  check("deleting a childless task changes nothing else",
    detachChildren(all, "t-other").length === 3
      && detachChildren(all, "t-other").every((t) => t.branchedFrom === C.branchedFrom || t.branchedFrom === undefined || t.branchedFrom === "t-elsewhere" || t.branchedFrom === "t-parent"),
    detachChildren(all, "t-other"));

  check("an unknown id removes nothing", detachChildren(all, "nope").length === 4, detachChildren(all, "nope").length);
  check("no list, no crash", detachChildren(null, "t-parent").length === 0, "safe");
}

for (const [state, name, got] of results) {
  console.log((state === "PASS" ? "  ✓ " : "  ✗ ") + name + (got ? "   → " + got : ""));
}
console.log("\n" + pass + " passed, " + fail + " failed\n");
process.exit(fail ? 1 : 0);
