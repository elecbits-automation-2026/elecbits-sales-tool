#!/usr/bin/env node
// Phase qualification criteria — run: npm run test:phases
//
// Every assertion here decides whether a salesperson is asked a question they
// have already answered, or waved past one nobody answered. The cases that
// matter most are the DELIBERATE GAPS: three criteria have no probe because
// the answer lives in prose, and a later "helpful" probe slipped into one of
// them would silently wave deals through. Those are asserted as gaps.

import {
  PHASE_ORDER, PHASE_ENTRY, CRITERION_BY_ID, rfqRankOf,
  entryFor, exitFor, criteriaFor, splitCriteria, isForward, deterministicIds,
} from "../src/lib/phases.ts";

let pass = 0, fail = 0;
const results = [];
const check = (name, cond, got) => {
  if (cond) { pass++; results.push(["PASS", name, ""]); }
  else { fail++; results.push(["FAIL", name, JSON.stringify(got)]); }
};
const ids = (list) => list.map((c) => c.id);

/* ── 1. the table itself ──────────────────────────────────────────────── */
{
  check("cold requires nothing — a deal is born cold", PHASE_ENTRY.cold.length === 0, PHASE_ENTRY.cold);
  check("every criterion has a need, an ask and an id",
    Object.values(CRITERION_BY_ID).every((c) => c.id && c.need && c.ask), "see table");
  check("every criterion id is namespaced to its phase",
    Object.values(CRITERION_BY_ID).every((c) => c.id.startsWith(c.phase + ".")), "see table");
  check("no duplicate ids", new Set(Object.keys(CRITERION_BY_ID)).size === Object.keys(CRITERION_BY_ID).length, "ok");
  /* The six phases are PHASES in App.tsx. This feature adds none and removes
     none — if that ever changes, this is the test that says so. */
  check("the phase set is unchanged: cold warm rfq hot won (+lost)",
    PHASE_ORDER.join(",") === "cold,warm,rfq,hot,won" && Array.isArray(PHASE_ENTRY.lost),
    PHASE_ORDER);
}

/* ── 2. entry / exit cannot drift ─────────────────────────────────────── */
{
  // exit(p) is DEFINED as the union of entry of everything after p. Assert the
  // identity rather than a hand-written second list.
  for (const p of PHASE_ORDER) {
    const after = PHASE_ORDER.slice(PHASE_ORDER.indexOf(p) + 1);
    const want = after.flatMap((q) => (PHASE_ENTRY[q] || []).map((c) => c.id));
    check("exit(" + p + ") === union of entry after it",
      ids(exitFor(p)).join("|") === want.join("|"), { got: ids(exitFor(p)), want });
  }
  check("entry(hot) accumulates warm and rfq",
    ids(entryFor("hot")).includes("warm.client_response") && ids(entryFor("hot")).includes("rfq.input_received"),
    ids(entryFor("hot")));
}

/* ── 3. what a move must clear ────────────────────────────────────────── */
{
  check("cold→warm asks only the warm criteria",
    ids(criteriaFor("cold", "warm")).every((i) => i.startsWith("warm.")), ids(criteriaFor("cold", "warm")));
  // The non-sequential case the brief asks for: a jump must still clear the
  // phases it leapt, or it is a skipped step rather than a legitimate jump.
  const jump = ids(criteriaFor("cold", "hot"));
  check("cold→hot clears warm, rfq AND hot — nothing is skipped",
    jump.some((i) => i.startsWith("warm.")) && jump.some((i) => i.startsWith("rfq."))
      && jump.some((i) => i.startsWith("hot.")), jump);
  check("cold→hot asks each criterion once", new Set(jump).size === jump.length, jump);
  check("warm→hot does not re-ask the warm criteria",
    !ids(criteriaFor("warm", "hot")).some((i) => i.startsWith("warm.")), ids(criteriaFor("warm", "hot")));
  check("a backward move asks for nothing",
    criteriaFor("hot", "warm").length === 0, ids(criteriaFor("hot", "warm")));
  check("isForward reads the order", isForward("cold", "hot") && !isForward("hot", "cold"), "ok");
}

/* ── 4. the probes — asking only what the record cannot answer ─────────── */
const bare = { deal: { id: "d1" }, touches: [], commitments: [], tasks: [], atts: [] };

{
  // An empty deal satisfies nothing. 56 of 66 production deals look like this.
  const s = splitCriteria("cold", "hot", bare);
  check("an empty cold deal satisfies nothing", s.met.length === 0, ids(s.met));
  check("...so every criterion is asked", s.unmet.length === criteriaFor("cold", "hot").length, ids(s.unmet));

  // An inbound touch is a client response.
  const replied = { ...bare, touches: [{ direction: "in", kind: "email" }] };
  check("an inbound touch satisfies warm.client_response",
    ids(splitCriteria("cold", "warm", replied).met).includes("warm.client_response"), "ok");
  check("an OUTBOUND touch does not",
    !ids(splitCriteria("cold", "warm", { ...bare, touches: [{ direction: "out" }] }).met)
      .includes("warm.client_response"), "ok");
  check("a commitment the CLIENT made satisfies it",
    ids(splitCriteria("cold", "warm", { ...bare, commitments: [{ side: "them" }] }).met)
      .includes("warm.client_response"), "ok");
  check("a commitment WE made does not",
    !ids(splitCriteria("cold", "warm", { ...bare, commitments: [{ side: "us" }] }).met)
      .includes("warm.client_response"), "ok");

  // A named stakeholder must be THIS project's, not the company default.
  check("a project contact satisfies warm.named_stakeholder",
    ids(splitCriteria("cold", "warm", { ...bare, contact: { name: "Gopinath", inherited: false } }).met)
      .includes("warm.named_stakeholder"), "ok");
  check("an INHERITED company contact does not",
    !ids(splitCriteria("cold", "warm", { ...bare, contact: { name: "Gopinath", inherited: true } }).met)
      .includes("warm.named_stakeholder"), "ok");

  // A requirement outline needs real text, not a stub.
  check("a long context satisfies warm.requirement_outline",
    ids(splitCriteria("cold", "warm", { ...bare, context: "x".repeat(81) }).met)
      .includes("warm.requirement_outline"), "ok");
  check("a short context does not",
    !ids(splitCriteria("cold", "warm", { ...bare, context: "wifi dongle" }).met)
      .includes("warm.requirement_outline"), "ok");
}

/* ── 5. the RFQ ladder, which must match rfqRank in App.tsx exactly ────── */
{
  check("rfqRankOf: no link is -1", rfqRankOf(null) === -1, rfqRankOf(null));
  check("rfqRankOf: created 1", rfqRankOf({ status: "created" }) === 1, "ok");
  check("rfqRankOf: opened 2", rfqRankOf({ status: "opened" }) === 2, "ok");
  check("rfqRankOf: answered 3", rfqRankOf({ status: "opened", response: { _answered: 2 } }) === 3, "ok");
  check("rfqRankOf: submitted 4", rfqRankOf({ status: "submitted" }) === 4, "ok");
  check("rfqRankOf: sanction 5", rfqRankOf({ status: "submitted", response: { _sanction: true } }) === 5, "ok");
  check("rfqRankOf: closed beats everything at 0",
    rfqRankOf({ status: "closed", response: { _sanction: true, _answered: 9 } }) === 0, "ok");

  const sent = { ...bare, rfqLink: { status: "created" } };
  check("a sent link satisfies rfq.requirement_gathering",
    ids(splitCriteria("warm", "rfq", sent).met).includes("rfq.requirement_gathering"), "ok");
  check("...but not rfq.input_received — nothing has come back",
    ids(splitCriteria("warm", "rfq", sent).unmet).includes("rfq.input_received"), "ok");
  const answered = { ...bare, rfqLink: { status: "opened", response: { _answered: 3 } } };
  check("an answered link satisfies input_received",
    ids(splitCriteria("warm", "rfq", answered).met).includes("rfq.input_received"), "ok");
  const closed = { ...bare, rfqLink: { status: "closed" } };
  check("a CLOSED link satisfies neither — rank 0 is dead, not progress",
    splitCriteria("warm", "rfq", closed).met.length === 0, ids(splitCriteria("warm", "rfq", closed).met));
}

/* ── 6. attachments as evidence ───────────────────────────────────────── */
{
  const po = { ...bare, atts: [{ name: "PO-4417.pdf", kind: "po" }] };
  check("a PO satisfies won.po_reference",
    ids(splitCriteria("hot", "won", po).met).includes("won.po_reference"), "ok");
  check("a PO does NOT satisfy won.po_value — our estimate is not the PO",
    ids(splitCriteria("hot", "won", po).unmet).includes("won.po_value"), "ok");
  check("an attachment is matched by filename too",
    ids(splitCriteria("warm", "rfq", { ...bare, atts: [{ name: "client rfq sheet.pdf" }] }).met)
      .includes("rfq.requirement_gathering"), "ok");
  check("a quotation satisfies hot.quote_or_pricing",
    ids(splitCriteria("rfq", "hot", { ...bare, atts: [{ kind: "quote" }] }).met)
      .includes("hot.quote_or_pricing"), "ok");
}

/* ── 7. THE DELIBERATE GAPS ───────────────────────────────────────────── */
{
  // These three have no probe because the answer is prose. If someone adds a
  // probe that guesses them, these fail — which is the point.
  for (const id of ["hot.commercial_signal", "hot.decision_timeline", "won.agreed_scope"]) {
    check("deliberate gap: " + id + " has no probe", !CRITERION_BY_ID[id].probe, id);
  }
  // However rich the record, a commercial signal is still asked.
  const rich = {
    deal: { id: "d1", value: 9000000 },
    touches: Array.from({ length: 40 }, () => ({ direction: "in", kind: "call" })),
    commitments: [{ side: "them" }], tasks: Array.from({ length: 20 }, () => ({ status: "done" })),
    rfqLink: { status: "submitted", response: { _sanction: true } },
    contact: { name: "Gopinath", inherited: false }, context: "x".repeat(400),
    atts: [{ kind: "quote" }],
  };
  const s = splitCriteria("cold", "hot", rich);
  check("a very rich record still cannot auto-satisfy hot.commercial_signal",
    ids(s.unmet).includes("hot.commercial_signal"), ids(s.unmet));
  check("...nor hot.decision_timeline", ids(s.unmet).includes("hot.decision_timeline"), ids(s.unmet));
  check("but it does clear everything a probe CAN settle",
    ids(s.met).includes("warm.client_response") && ids(s.met).includes("warm.named_stakeholder")
      && ids(s.met).includes("rfq.requirement_gathering") && ids(s.met).includes("rfq.input_received")
      && ids(s.met).includes("hot.quote_or_pricing"), ids(s.met));
  check("so the gate asks exactly the two prose questions",
    s.unmet.length === 2, ids(s.unmet));
}

/* ── 8. the server-checkable subset ───────────────────────────────────── */
{
  const det = deterministicIds();
  check("the deterministic subset is exactly the probed criteria",
    det.every((i) => !!CRITERION_BY_ID[i].probe)
      && Object.values(CRITERION_BY_ID).filter((c) => c.probe).length === det.length, det);
  check("the prose criteria are NOT claimed as server-checkable",
    !det.includes("hot.commercial_signal") && !det.includes("hot.decision_timeline")
      && !det.includes("won.agreed_scope") && !det.includes("won.po_value"), det);
}

/* ── 9. a probe that throws must not pass the gate ────────────────────── */
{
  const poison = { deal: null, get touches() { throw new Error("boom"); } };
  let threw = false;
  try { splitCriteria("cold", "warm", poison); } catch (e) { threw = true; }
  check("a throwing probe does not crash the gate", !threw, "ok");
  check("...and the criterion counts as UNMET, never as satisfied",
    ids(splitCriteria("cold", "warm", poison).unmet).includes("warm.client_response"), "ok");
}

for (const [state, name, got] of results) {
  console.log((state === "PASS" ? "  ✓ " : "  ✗ ") + name + (got ? "   → " + got : ""));
}
console.log("\n" + pass + " passed, " + fail + " failed\n");
process.exit(fail ? 1 : 0);
