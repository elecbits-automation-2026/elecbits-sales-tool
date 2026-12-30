#!/usr/bin/env node
// The dashboard's arithmetic — run: npm run test:metrics
//
// Every assertion here is a number somebody could read off a card and act on.
// The cases are the ones the codebase already got wrong somewhere: a won deal
// counted by temperature (always zero), a lost deal still sitting in a stage
// bucket, a deal credited to both its owners so the team beats the pipeline,
// an attainment of 0% against a target nobody set, and a "+100%" growth from
// a base of nothing.
//
// The Schneider UPS dongle is in here on purpose: it is the deal that has
// been read wrong on screen twice this month.

import {
  day, isoDay, addDays, inRange, fyOf, fyRange, periodOf, prevPeriod, growth,
  isWon, isLost, isOpen, phaseOfDeal, PHASE_KEYS, wonAt, lostAt, leadAt,
  cycleDays, ageDays, pipelineValue, wonValue, quotationValue, invoicedValue,
  funnel, stageConversion, ageing, expectedClosures, lostDeals,
  perPerson, conversionRate, targetFor, attainment, activityActuals,
  undatedWins, wonByCorrection, phaseDurations, phaseDwell,
} from "../src/lib/metrics.ts";

let pass = 0, fail = 0;
const results = [];
const check = (name, cond, got) => {
  if (cond) { pass++; results.push(["PASS", name, ""]); }
  else { fail++; results.push(["FAIL", name, JSON.stringify(got)]); }
};

/* ── 1. periods ───────────────────────────────────────────────────────── */
{
  check("fy starts in April — 31 Mar is the OLD fy", fyOf("2027-03-31") === "FY26-27", fyOf("2027-03-31"));
  check("…and 1 Apr is the new one", fyOf("2027-04-01") === "FY27-28", fyOf("2027-04-01"));
  check("fy names its start year", fyOf("2026-12-17") === "FY26-27", fyOf("2026-12-17"));
  const r = fyRange("FY26-27");
  check("fy range is 1 Apr to 31 Mar", r.from === "2026-04-01" && r.to === "2027-03-31", r);

  const m = periodOf("month", "2026-12-17");
  check("month window covers the whole month", m.from === "2026-12-01" && m.to === "2026-12-31", m);
  const q = periodOf("quarter", "2026-12-17");
  check("Dec is Q4 of the calendar year", q.from === "2026-10-01" && q.to === "2026-12-31", q);
  const w = periodOf("week", "2026-12-17"); // a Thursday
  check("weeks start Monday", w.from === "2026-12-14" && w.to === "2026-12-20", w);
  const wSun = periodOf("week", "2026-12-20"); // Sunday
  check("Sunday belongs to the week that STARTED Monday", wSun.from === "2026-12-14", wSun);

  const c = periodOf("custom", undefined, { from: "2026-12-31", to: "2026-12-01" });
  check("a backwards custom range is swapped, not emptied", c.from === "2026-12-01" && c.to === "2026-12-31", c);

  check("previous month of Jan is Dec of last year",
    prevPeriod(periodOf("month", "2027-01-10")).from === "2026-12-01",
    prevPeriod(periodOf("month", "2027-01-10")));
  check("previous quarter of Q1 is Q4 of last year",
    prevPeriod(periodOf("quarter", "2027-01-10")).from === "2026-10-01",
    prevPeriod(periodOf("quarter", "2027-01-10")));
  const pc = prevPeriod(periodOf("custom", undefined, { from: "2026-12-10", to: "2026-12-19" }));
  check("previous custom range is the same length, immediately before",
    pc.from === "2026-11-30" && pc.to === "2026-12-09", pc);

  check("growth from nothing is not a percentage", growth(5, 0) === null, growth(5, 0));
  check("growth is a fraction, not a percent", growth(150, 100) === 0.5, growth(150, 100));
  check("a fall is negative", growth(50, 100) === -0.5, growth(50, 100));

  /* Written with LOCAL offsets on purpose. The old version of this test used
     "2026-12-31T23:00:00Z" and asserted it was inside December — true only
     because day() used to slice the UTC date. Under IST that instant is
     1 January 04:30 and belongs to January, which is the whole point of the
     B7 fix: a bare-Z timestamp near midnight is a different day depending on
     where you are standing, so a test must not pin one answer for both. */
  check("inRange is inclusive at both ends",
    inRange("2026-12-01T09:00:00+05:30", "2026-12-01", "2026-12-31")
    && inRange("2026-12-31T23:00:00+05:30", "2026-12-01", "2026-12-31")
    && !inRange("2026-11-30", "2026-12-01", "2026-12-31"), "ok");
  check("a timestamp that crosses midnight locally belongs to the local day",
    !inRange("2026-12-31T23:00:00+05:30", "2027-01-01", "2027-01-31")
    && inRange("2027-01-01T00:30:00+05:30", "2027-01-01", "2027-01-31"), "ok");
  check("a missing date is in no range", !inRange("", "2026-01-01", "2030-01-01"), "ok");
}

/* ── the fixtures ─────────────────────────────────────────────────────── */
const AMIT = "p-amit", GARVIT = "p-garvit", NIKHIL = "p-nikhil";

// Won in December. The PO move is what dates it, NOT updatedAt.
const upsDongle = {
  id: "d-ups", ownerId: AMIT, secondaryOwnerId: GARVIT, companyId: "org-schneider",
  value: 1850000, stage: "po", lost: false, temperature: "hot",
  createdAt: "2026-09-26T04:00:00Z", updatedAt: "2026-12-16T11:00:00Z",
  history: [
    { to: "lead", at: "2026-09-26T04:00:00Z", by: AMIT },
    { to: "po", at: "2026-12-10T06:00:00Z", by: AMIT, summary: "CLOSED WON. PO #4471" },
  ],
  tempHistory: [
    { from: "cold", to: "warm", at: "2026-10-02T04:00:00Z" },
    { from: "warm", to: "rfq", at: "2026-10-20T04:00:00Z" },
    { from: "rfq", to: "hot", at: "2026-12-01T04:00:00Z" },
    { from: "hot", to: "won", at: "2026-12-10T06:00:00Z" },
  ],
};
// Lost in December — and note the stage was never changed off "negotiation".
const panelPC = {
  id: "d-panel", ownerId: AMIT, companyId: "org-vertex",
  value: 900000, stage: "negotiation", lost: true, temperature: "hot",
  createdAt: "2026-07-01T04:00:00Z", updatedAt: "2026-12-05T04:00:00Z",
  history: [
    { to: "lead", at: "2026-07-01T04:00:00Z", by: AMIT },
    { to: "lost", at: "2026-12-05T04:00:00Z", by: AMIT, summary: "Shelved for the FY" },
  ],
  tempHistory: [{ from: "cold", to: "warm", at: "2026-07-20T04:00:00Z" }],
};
// Open, hot, stale.
const gateway = {
  id: "d-gate", ownerId: GARVIT, companyId: "org-orbit",
  value: 450000, stage: "lead", lost: false, temperature: "hot",
  createdAt: "2026-11-01T04:00:00Z", updatedAt: "2026-11-20T04:00:00Z",
  nextStepDue: "2027-01-05",
  history: [{ to: "lead", at: "2026-11-01T04:00:00Z", by: GARVIT }],
  tempHistory: [{ from: "cold", to: "hot", at: "2026-11-10T04:00:00Z" }],
};
// Open, cold, brand new, no history at all (an imported row).
const meter = {
  id: "d-meter", ownerId: GARVIT, companyId: "org-acme",
  value: 120000, stage: "lead", lost: false, temperature: "cold",
  createdAt: "2026-12-15T04:00:00Z", updatedAt: "2026-12-15T04:00:00Z",
};
// Won LAST financial year — must not appear in this year's booked value.
const oldWin = {
  id: "d-old", ownerId: NIKHIL, companyId: "org-acme",
  value: 5000000, stage: "po", lost: false, temperature: "hot",
  createdAt: "2025-05-01T04:00:00Z", updatedAt: "2026-12-01T04:00:00Z",
  history: [
    { to: "lead", at: "2025-05-01T04:00:00Z", by: NIKHIL },
    { to: "po", at: "2025-11-20T04:00:00Z", by: NIKHIL },
  ],
};
const ALL = [upsDongle, panelPC, gateway, meter, oldWin];
const DEC = periodOf("month", "2026-12-17");
const TODAY = "2026-12-17";

/* ── 2. one definition of each fact ───────────────────────────────────── */
{
  check("won is stage po, not temperature", isWon(upsDongle), isWon(upsDongle));
  check("THE BUG: a won deal whose temperature is 'hot' is still won, not hot",
    phaseOfDeal(upsDongle) === "won", phaseOfDeal(upsDongle));
  check("THE BUG: a lost deal keeps stage 'negotiation' but is NOT in that bucket",
    phaseOfDeal(panelPC) === "lost", phaseOfDeal(panelPC));
  check("…and a lost deal is not won and not open",
    !isWon(panelPC) && !isOpen(panelPC) && isLost(panelPC), "ok");
  check("an open deal is neither won nor lost", isOpen(gateway) && !isWon(gateway) && !isLost(gateway), "ok");
  check("every deal lands in exactly one phase",
    ALL.every((d) => PHASE_KEYS.filter((k) => phaseOfDeal(d) === k).length === 1), "ok");

  check("won date is the PO move, not updatedAt", day(wonAt(upsDongle)) === "2026-12-10", wonAt(upsDongle));
  check("an open deal has no won date", wonAt(gateway) === "", wonAt(gateway));
  check("lost date is the lost move", day(lostAt(panelPC)) === "2026-12-05", lostAt(panelPC));
  check("a won deal has no lost date", lostAt(upsDongle) === "", lostAt(upsDongle));
  check("lead date is the lead move", day(leadAt(upsDongle)) === "2026-09-26", leadAt(upsDongle));
  check("a deal with no history falls back to createdAt", day(leadAt(meter)) === "2026-12-15", leadAt(meter));

  check("cycle is creation to win", cycleDays(upsDongle) === 75, cycleDays(upsDongle));
  check("an open deal has NO cycle — not zero", cycleDays(gateway) === null, cycleDays(gateway));
  check("a lost deal has no cycle either", cycleDays(panelPC) === null, cycleDays(panelPC));

  check("age is days since the last move", ageDays(gateway, TODAY) === 46, ageDays(gateway, TODAY));
  check("age never goes negative", ageDays({ createdAt: "2027-06-01T00:00:00Z" }, TODAY) === 0, "ok");
}

/* ── 3. the four money figures stay apart ─────────────────────────────── */
{
  check("pipeline value counts only open deals",
    pipelineValue(ALL) === 450000 + 120000, pipelineValue(ALL));
  check("…so it excludes the won deal's 18.5L", pipelineValue(ALL) !== 1850000 + 570000, pipelineValue(ALL));
  check("booked value is dated by the WIN, so December sees only the dongle",
    wonValue(ALL, DEC.from, DEC.to) === 1850000, wonValue(ALL, DEC.from, DEC.to));
  check("THE BUG: last year's 50L win is not in this December",
    wonValue(ALL, DEC.from, DEC.to) !== 6850000, wonValue(ALL, DEC.from, DEC.to));
  const fy = periodOf("fy", TODAY);
  check("this FY's booked value includes Dec but not Nov-2025",
    wonValue(ALL, fy.from, fy.to) === 1850000, wonValue(ALL, fy.from, fy.to));
  check("quotation value is NOT captured — null, never 0", quotationValue() === null, quotationValue());
  check("invoiced revenue is NOT captured — null, never 0", invoicedValue() === null, invoicedValue());
}

/* ── 4. funnel ────────────────────────────────────────────────────────── */
{
  const f = funnel(ALL);
  const by = Object.fromEntries(f.map((r) => [r.phase, r]));
  check("funnel has the six board phases in board order",
    f.map((r) => r.phase).join(",") === "cold,warm,rfq,hot,won,lost", f.map((r) => r.phase));
  check("the two wins sit in won", by.won.count === 2, by.won);
  check("the loss sits in lost, not in negotiation", by.lost.count === 1, by.lost);
  check("the open hot deal is the only hot one", by.hot.count === 1 && by.hot.ids[0] === "d-gate", by.hot);
  check("counts add up to every deal",
    f.reduce((s, r) => s + r.count, 0) === ALL.length, f.reduce((s, r) => s + r.count, 0));
  check("every column carries its ids for drill-down",
    f.every((r) => r.ids.length === r.count), f.map((r) => [r.phase, r.ids.length, r.count]));
  check("an empty set still returns six zeroed rows",
    funnel([]).length === 6 && funnel([]).every((r) => r.count === 0 && r.ids.length === 0), funnel([]));
}

/* ── 5. conversion ────────────────────────────────────────────────────── */
{
  const c = stageConversion(ALL);
  check("conversion walks cold→warm→rfq→hot→won",
    c.map((r) => r.from + ">" + r.to).join(" ") === "cold>warm warm>rfq rfq>hot hot>won", c);
  check("every deal has reached cold", c[0].reached === ALL.length, c[0]);
  check("a deal with no temp history still counts at its current phase",
    stageConversion([meter])[0].reached === 1, stageConversion([meter]));
  check("a rate with no denominator is null, not zero",
    stageConversion([]).every((r) => r.rate === null), stageConversion([]));
  check("THE BUG: no step can exceed 100% — a deal won with no phase history still counts as having passed through",
    c.every((r) => r.rate == null || r.rate <= 1), c.map((r) => [r.from + ">" + r.to, r.rate]));
  check("…specifically: a win recorded with NO temperature history still counts at hot",
    stageConversion([oldWin]).find((r) => r.from === "hot").reached === 1,
    stageConversion([oldWin]));
  check("reached never increases as the funnel narrows",
    c.every((r, i) => i === 0 || c[i - 1].reached >= r.reached), c.map((r) => r.reached));
  check("conversion rate divides wins by DECIDED deals, not by all deals",
    conversionRate(ALL, DEC.from, DEC.to) === 0.5, conversionRate(ALL, DEC.from, DEC.to));
  check("THE BUG: adding a fresh lead does not move the conversion rate",
    conversionRate([...ALL, { id: "x", ownerId: AMIT, stage: "lead", createdAt: "2026-12-16T00:00:00Z" }], DEC.from, DEC.to) === 0.5,
    conversionRate([...ALL, { id: "x", stage: "lead" }], DEC.from, DEC.to));
  check("nothing decided means no rate at all", conversionRate([gateway], DEC.from, DEC.to) === null,
    conversionRate([gateway], DEC.from, DEC.to));
}

/* ── 6. ageing and expected closures ──────────────────────────────────── */
{
  const a = ageing(ALL, TODAY);
  check("ageing buckets only OPEN deals",
    a.reduce((s, r) => s + r.count, 0) === 2, a);
  check("the 2-day-old meter is in 0-3 days", a[0].ids.includes("d-meter"), a[0]);
  check("the 46-day-old gateway is in 31-90 days", a[3].ids.includes("d-gate"), a[3]);

  const tasksByDeal = { "d-meter": ["2027-02-20"] };
  const e = expectedClosures(ALL, tasksByDeal, TODAY);
  check("a next-step due inside 30 days lands in d30", e.d30.ids.includes("d-gate"), e.d30);
  check("a task due in ~65 days lands in d90", e.d90.ids.includes("d-meter"), e.d90);
  check("THE HONEST BIT: a deal with no date is counted as undated, not guessed into a bucket",
    expectedClosures([{ id: "d-x", stage: "lead", value: 1 }], {}, TODAY).undated.count === 1,
    expectedClosures([{ id: "d-x", stage: "lead", value: 1 }], {}, TODAY));
  check("won and lost deals are never 'expected to close'",
    e.d30.count + e.d60.count + e.d90.count + e.undated.count === 2, e);
}

/* ── 7. lost deals ────────────────────────────────────────────────────── */
{
  const l = lostDeals(ALL, DEC.from, DEC.to);
  check("December's losses are listed", l.length === 1 && l[0].id === "d-panel", l.map((d) => d.id));
  check("a won deal is never in the loss list", !lostDeals(ALL, "2020-01-01", "2030-01-01").some(isWon), "ok");
}

/* ── 8. per-person attribution ────────────────────────────────────────── */
{
  const p = perPerson(ALL, [AMIT, GARVIT, NIKHIL], DEC.from, DEC.to);
  check("a deal is owned by its ownerId", p[AMIT].owned === 2, p[AMIT]);
  check("THE BUG: the secondary owner is counted as supporting, NOT as owner",
    p[GARVIT].supporting === 1 && p[GARVIT].owned === 2, { sup: p[GARVIT].supporting, owned: p[GARVIT].owned });
  check("THE BUG: owned values sum to the whole book, never more",
    p[AMIT].ownedValue + p[GARVIT].ownedValue + p[NIKHIL].ownedValue
      === ALL.reduce((s, d) => s + d.value, 0),
    [p[AMIT].ownedValue, p[GARVIT].ownedValue, p[NIKHIL].ownedValue]);
  check("December wins are credited to the owner", p[AMIT].won === 1 && p[AMIT].wonValue === 1850000, p[AMIT]);
  check("last year's win is not in this month's column", p[NIKHIL].won === 0, p[NIKHIL]);
  check("open value excludes won and lost", p[GARVIT].openValue === 570000, p[GARVIT]);
  check("average cycle is over WON deals only", p[AMIT].cycleDays === 75, p[AMIT].cycleDays);
  check("no wins means no average cycle, not zero", p[GARVIT].cycleDays === null, p[GARVIT].cycleDays);
  check("win rate is won / decided", p[AMIT].winRate === 0.5, p[AMIT].winRate);
  check("nothing decided means no win rate", p[GARVIT].winRate === null, p[GARVIT].winRate);
  check("a person with no deals still gets a row of zeroes",
    p[NIKHIL].owned === 1 && perPerson(ALL, ["p-nobody"], DEC.from, DEC.to)["p-nobody"].owned === 0, "ok");
  check("leads counts deals CREATED in the window", p[GARVIT].leads === 1, p[GARVIT].leads);
}

/* ── 9. targets ───────────────────────────────────────────────────────── */
{
  const standing = { [AMIT]: { pos: 4, revenue: 2000000 } };
  const byPeriod = { "2026-12": { [AMIT]: { pos: 6 } } };
  check("a period target wins over the standing one",
    targetFor(byPeriod, standing, AMIT, "2026-12", "pos").value === 6,
    targetFor(byPeriod, standing, AMIT, "2026-12", "pos"));
  check("…and says it came from the period",
    targetFor(byPeriod, standing, AMIT, "2026-12", "pos").source === "period", "ok");
  check("a metric with no period row falls back to standing, and says so",
    targetFor(byPeriod, standing, AMIT, "2026-12", "revenue").source === "standing"
      && targetFor(byPeriod, standing, AMIT, "2026-12", "revenue").value === 2000000, "ok");
  check("a period nobody set falls back to standing",
    targetFor(byPeriod, standing, AMIT, "2027-03", "pos").value === 4, "ok");
  check("no target anywhere reports none, with zero",
    targetFor(byPeriod, standing, GARVIT, "2026-12", "pos").source === "none"
      && targetFor(byPeriod, standing, GARVIT, "2026-12", "pos").value === 0, "ok");
  check("a zero target is treated as unset, not as a target of zero",
    targetFor({}, { [AMIT]: { pos: 0 } }, AMIT, "2026-12", "pos").source === "none", "ok");

  check("THE BUG: attainment against a target nobody set is null, not 0%",
    attainment(3, 0) === null, attainment(3, 0));
  check("attainment is a fraction", attainment(3, 6) === 0.5, attainment(3, 6));
  check("over-attainment is allowed past 1", attainment(9, 6) === 1.5, attainment(9, 6));
}

/* ── 10. the engine never throws on junk ──────────────────────────────── */
{
  const junk = [null, undefined, {}, { id: "z" }, { id: "y", history: null, tempHistory: null }];
  check("no deals, no crash", funnel(null).length === 6 && pipelineValue(null) === 0, "ok");
  check("junk rows do not crash the funnel", funnel(junk).length === 6, "ok");
  check("junk rows do not crash per-person",
    Object.keys(perPerson(junk, [AMIT], "2020-01-01", "2030-01-01")).length === 1, "ok");
  check("junk rows do not crash conversion", stageConversion(junk).length === 4, "ok");
  check("junk rows do not crash ageing", ageing(junk, TODAY).length === 5, "ok");
  check("a deal with no value counts as zero rupees",
    pipelineValue([{ id: "n", stage: "lead" }]) === 0, "ok");
}

/* ── 11. the three KPIs that used to be permanently zero ──────────────── */
{
  const touches = [
    { author: AMIT,   kind: "meeting", at: "2026-12-03T05:00:00Z" },
    { author: AMIT,   kind: "visit",   at: "2026-12-11T05:00:00Z" },
    { author: AMIT,   kind: "call",    at: "2026-12-04T05:00:00Z" },
    { author: AMIT,   kind: "meeting", at: "2026-11-28T05:00:00Z" },
    { author: GARVIT, kind: "meeting", at: "2026-12-09T05:00:00Z" },
    null,
  ];
  const links = [
    { createdBy: AMIT,   createdAt: "2026-12-02T05:00:00Z", offer: [{ kind: "lld" }] },
    { createdBy: AMIT,   createdAt: "2026-12-08T05:00:00Z", offer: [{ kind: "quote" }, { kind: "lld" }] },
    { createdBy: AMIT,   createdAt: "2026-11-02T05:00:00Z", offer: [{ kind: "quote" }] },
    { createdBy: GARVIT, createdAt: "2026-12-12T05:00:00Z", offer: [] },
    null,
  ];
  const a = activityActuals(AMIT, touches, links, "2026-12");

  check("THE FIX: meetings now come from the touch log, not from dead stage moves",
    a.meetings === 2, a);
  check("a visit counts as a meeting, as the old metric intended", a.meetings === 2, a.meetings);
  check("a call is not a meeting", a.meetings !== 3, a.meetings);
  check("last month's meeting is not in this month", a.meetings === 2, a.meetings);
  check("RFQs raised = rfq_links created by this person this month", a.rfqs === 2, a.rfqs);
  check("quotes sent = only the links that actually carried a price", a.quotes === 1, a.quotes);
  check("a link with no offer raises an RFQ but sends no quote",
    activityActuals(GARVIT, touches, links, "2026-12").rfqs === 1
      && activityActuals(GARVIT, touches, links, "2026-12").quotes === 0,
    activityActuals(GARVIT, touches, links, "2026-12"));
  check("somebody else's work is never in your column",
    activityActuals("p-nobody", touches, links, "2026-12").meetings === 0, "ok");
  check("THE OLD BUG, pinned: with no touches and no links the three read zero — which is what every salesperson saw",
    JSON.stringify(activityActuals(AMIT, [], [], "2026-12")) === JSON.stringify({ meetings: 0, rfqs: 0, quotes: 0 }), "ok");
  check("null rows do not crash it", activityActuals(AMIT, [null], [null], "2026-12").rfqs === 0, "ok");
  check("no arrays at all, no crash",
    activityActuals(AMIT, null, null, "2026-12").meetings === 0, "ok");
}

/* ── 12. THE ELEVEN DEFECTS FOUND IN REVIEW ────────────────────────────────
   One section per fix. Each of these FAILED against the code as it stood
   before the review; that was checked, not assumed. */
{
  /* B7 — a timestamp is dated by the LOCAL calendar day, not the UTC one.
     India is UTC+5:30, so anything keyed between 00:00 and 05:30 IST carries
     the PREVIOUS UTC date. A PO at 00:30 IST on 1 April was landing in last
     financial year. These assertions only mean something in a +0530 run, so
     they are written to hold either way and the IST case is asserted only
     when the runner is actually in IST. */
  /* The business day is IST for every reader, so these hold in EVERY runner
     timezone — that is the point. Run the suite under TZ=America/Los_Angeles
     and the numbers must not move. */
  const early = "2026-03-31T19:00:00Z";            // = 1 Apr 00:30 IST
  check("B7: 00:30 IST on 1 Apr is dated 1 Apr, not 31 Mar",
    day(early) === "2026-04-01", day(early));
  const po = { id: "x", stage: "po", value: 100, history: [{ to: "po", at: early }] };
  const fy = fyRange("FY26-27");
  check("B7: that PO is booked in the FY it was actually won in",
    wonValue([po], fy.from, fy.to) === 100, wonValue([po], fy.from, fy.to));
  check("B7: \u2026and NOT in the previous one",
    wonValue([po], fyRange("FY25-26").from, fyRange("FY25-26").to) === 0, "ok");
  check("B7: 18:29 IST on 31 Mar is still the OLD financial year",
    day("2026-03-31T12:59:00Z") === "2026-03-31", day("2026-03-31T12:59:00Z"));
  check("B7: a bare YYYY-MM-DD is returned untouched, never re-parsed",
    day("2026-04-01") === "2026-04-01", day("2026-04-01"));
  check("B7: an unparseable string still yields its first ten characters",
    day("not-a-date-at-all") === "not-a-date", day("not-a-date-at-all"));
  check("B7: empty stays empty", day("") === "" && day(null) === "" && day(undefined) === "", "ok");

  /* B8 — a period target deliberately set to 0 means "no target this
     period". Testing > 0 discarded it and silently restored the standing
     target, so zeroing a target did nothing. */
  const standing = { P1: { revenue: 2000000 } };
  const byPeriod = { "2026-12": { P1: { revenue: 0 } } };
  const t = targetFor(byPeriod, standing, "P1", "2026-12", "revenue");
  check("B8: a period target of 0 is honoured, not replaced by the standing one",
    t.value === 0 && t.source === "period", t);
  check("B8: attainment against that deliberate zero is null, not a false 0%",
    attainment(500000, t.value) === null, attainment(500000, t.value));
  check("B8: a MISSING period row still falls back to standing",
    targetFor({ "2026-12": { P1: {} } }, standing, "P1", "2026-12", "revenue").source === "standing", "ok");
  check("B8: a standing zero is still treated as unset, as every other screen reads it",
    targetFor({}, { P1: { revenue: 0 } }, "P1", "2026-12", "revenue").source === "none", "ok");

  /* B2 — a commitment that has already lapsed is not a forecast. */
  const today = "2026-12-17";
  const stale = { id: "s1", stage: "lead", value: 1000000, nextStepDue: "2024-01-05" };
  const soon  = { id: "s2", stage: "lead", value: 200000,  nextStepDue: "2026-12-20" };
  const far   = { id: "s3", stage: "lead", value: 300000,  nextStepDue: "2027-02-20" };
  const none  = { id: "s4", stage: "lead", value: 400000 };
  const c = expectedClosures([stale, soon, far, none], {}, today);
  check("B2: a next step overdue since 2024 is NOT expected in the next 30 days",
    c.d30.count === 1 && c.d30.ids[0] === "s2", c.d30);
  check("B2: it lands in its own overdue bucket instead",
    c.overdue.count === 1 && c.overdue.ids[0] === "s1" && c.overdue.value === 1000000, c.overdue);
  check("B2: the forward windows are unaffected",
    c.d60.count === 0 && c.d90.count === 1 && c.undated.count === 1, [c.d60, c.d90, c.undated]);
  check("B2: a commitment due TODAY is still a forecast, not overdue",
    expectedClosures([{ id: "t", stage: "lead", value: 1, nextStepDue: today }], {}, today).d30.count === 1, "ok");
  check("B2: every open deal is in exactly one bucket",
    c.overdue.count + c.d30.count + c.d60.count + c.d90.count + c.undated.count === 4, "ok");

  /* A1b — a won deal whose move row is missing cannot be dated. It is left
     OUT of the windowed figures rather than dated from updated_at, and the
     omission is disclosed instead of being silent. The first attempt at this
     fix did fall back to updated_at; that booked a March win as a December
     one, which is worse than not counting it. */
  const noRow = { id: "w1", stage: "po", value: 500000, history: [], updatedAt: "2026-12-10T09:00:00+05:30" };
  check("A1b: a win with no move row has NO win date — never updated_at",
    wonAt(noRow) === "", wonAt(noRow));
  check("A1b: so it is not booked into the month it was last edited in",
    wonValue([noRow], "2026-12-01", "2026-12-31") === 0, wonValue([noRow], "2026-12-01", "2026-12-31"));
  check("A1b: and it is not booked into any other window either",
    wonValue([noRow], "2020-01-01", "2030-12-31") === 0, "ok");
  check("A1b: but it IS disclosed, so the card can say what it left out",
    undatedWins([noRow]).length === 1 && undatedWins([noRow])[0].id === "w1", undatedWins([noRow]));
  check("A1b: its cycle time is null, not a number measured from the wrong date",
    cycleDays(noRow) === null, cycleDays(noRow));
  const withRow = { id: "w2", stage: "po", value: 1, history: [{ to: "po", at: "2026-12-05T10:00:00+05:30" }], updatedAt: "2026-12-16T10:00:00+05:30" };
  check("A1b: a win WITH a move row is dated by the move, not by updated_at",
    wonAt(withRow) === "2026-12-05", wonAt(withRow));
  check("A1b: …and is not reported as undated",
    undatedWins([withRow]).length === 0, "ok");
  check("A1b: an open deal is never an undated win",
    undatedWins([{ id: "o", stage: "lead", updatedAt: "2026-12-10T09:00:00+05:30" }]).length === 0, "ok");
  check("A1b: a lost deal that once reached po is not an undated win either",
    undatedWins([{ id: "l", stage: "po", lost: true }]).length === 0, "ok");

  /* B3 — attribution is ownerId. A deal must never be credited twice. */
  const shared = { id: "d1", stage: "po", value: 1850000, ownerId: "AMIT", secondaryOwnerId: "GARVIT",
    history: [{ to: "po", at: "2026-12-10T10:00:00+05:30" }] };
  const rows = perPerson([shared], ["AMIT", "GARVIT"], "2026-12-01", "2026-12-31");
  check("B3: the owner gets the whole value",
    rows.AMIT.wonValue === 1850000 && rows.AMIT.won === 1, rows.AMIT);
  check("B3: the secondary owner gets none of it",
    rows.GARVIT.wonValue === 0 && rows.GARVIT.won === 0, rows.GARVIT);
  check("B3: the secondary owner IS credited as supporting",
    rows.GARVIT.supporting === 1, rows.GARVIT.supporting);
  check("B3: the two people together do not exceed the book",
    rows.AMIT.wonValue + rows.GARVIT.wonValue === 1850000, "ok");
}


/* ── C. PHASE PROVENANCE ───────────────────────────────────────────────────
   An administrative correction says where a deal IS. It must never say that
   the deal ADVANCED. 56 of 66 production deals sit in Cold with no history,
   so a correction sweep is the expected first use of this feature — and
   before this block, every one of those corrections would have read as a
   conversion through every phase it leapt.                                 */
{
  const at = (iso) => iso + "T10:00:00+05:30";
  const mk = (id, temp, hist) => ({ id, stage: "lead", value: 100000, ownerId: "A",
    createdAt: at("2026-01-01"), updatedAt: at("2026-12-01"), temperature: temp, tempHistory: hist });

  /* C1 — the headline case. An admin corrects a cold deal to hot: the deal IS
     hot, but it converted nothing. */
  const corrected = mk("c1", "hot", [
    { from: "cold", to: "hot", at: at("2026-12-20"), kind: "correction", why: "was always hot" },
  ]);
  const cc = stageConversion([corrected]);
  const step = (rows, f) => rows.find((r) => r.from === f);
  check("C1: a corrected deal counts as REACHING hot",
    step(cc, "hot").reached === 1, cc);
  check("C1: ...but advances nothing out of cold",
    step(cc, "cold").advanced === 0, step(cc, "cold"));
  check("C1: ...nor out of warm or rfq",
    step(cc, "warm").advanced === 0 && step(cc, "rfq").advanced === 0, cc);
  check("C1: every leapt step reports the correction instead",
    step(cc, "cold").corrected === 1 && step(cc, "warm").corrected === 1
      && step(cc, "rfq").corrected === 1, cc);
  check("C1: cold→warm rate is 0%, not 100%",
    step(cc, "cold").rate === 0, step(cc, "cold").rate);

  /* C2 — THE REGRESSION FENCE. The same move as a genuine conversion must
     count exactly as it did before this change. If C1 and C2 ever agree,
     provenance has stopped working. */
  const sold = mk("c2", "hot", [
    { from: "cold", to: "warm", at: at("2026-03-01"), kind: "conversion" },
    { from: "warm", to: "rfq", at: at("2026-06-01"), kind: "conversion" },
    { from: "rfq", to: "hot", at: at("2026-09-01"), kind: "conversion" },
  ]);
  const sc = stageConversion([sold]);
  check("C2: a genuine climb advances every step",
    step(sc, "cold").advanced === 1 && step(sc, "warm").advanced === 1
      && step(sc, "rfq").advanced === 1, sc);
  check("C2: and reports no corrections", sc.every((r) => r.corrected === 0), sc);

  /* C3 — a move with NO kind at all. The 20 rows written before the migration
     have none; they must keep counting as they do today, or last quarter's
     numbers change the day the column lands. */
  const legacy = mk("c3", "warm", [{ from: "cold", to: "warm", at: at("2026-05-01") }]);
  check("C3: a pre-migration row with no kind still counts as a conversion",
    step(stageConversion([legacy]), "cold").advanced === 1, stageConversion([legacy]));

  /* C4 — a deal with no history at all keeps the legacy backfill. */
  const bare = { id: "c4", stage: "lead", temperature: "rfq", ownerId: "A", createdAt: at("2026-01-01") };
  check("C4: a deal with no history is still credited from its current phase",
    step(stageConversion([bare]), "warm").advanced === 1, stageConversion([bare]));

  /* C5 — retraction. "It was never Hot" removes the mark; "it cooled" keeps it. */
  const retracted = mk("c5", "warm", [
    { from: "cold", to: "hot", at: at("2026-03-01"), kind: "conversion" },
    { from: "hot", to: "warm", at: at("2026-12-01"), kind: "correction", retract: true },
  ]);
  const rc = stageConversion([retracted]);
  check("C5: a retraction un-reaches the phase it says was never true",
    step(rc, "rfq").reached === 0, rc);
  check("C5: ...and no rate exceeds 1",
    rc.every((r) => r.rate === null || r.rate <= 1), rc);

  const cooled = mk("c6", "warm", [
    { from: "cold", to: "hot", at: at("2026-03-01"), kind: "conversion" },
    { from: "hot", to: "warm", at: at("2026-12-01"), kind: "regression", retract: false },
  ]);
  check("C6: a regression KEEPS 'ever reached hot' — the deal really was hot",
    step(stageConversion([cooled]), "rfq").reached === 1, stageConversion([cooled]));
  check("C6: a regression is not reported as a correction",
    stageConversion([cooled]).every((r) => r.corrected === 0), stageConversion([cooled]));

  /* C7 — the funnel is a SNAPSHOT and must move the instant a phase changes,
     correction or not. Snapshots honour corrections; flows ignore them. */
  const f = funnel([corrected]);
  check("C7: funnel counts a corrected deal in its new phase at once",
    f.find((r) => r.phase === "hot").count === 1, f);

  /* C8 — a win by correction leaves the ratios and stays in the money. */
  const wonSold = { id: "w1", stage: "po", value: 500000, ownerId: "A",
    history: [{ to: "po", at: at("2026-12-10") }],
    tempHistory: [{ to: "won", at: at("2026-12-10"), kind: "conversion" }] };
  const wonFixed = { id: "w2", stage: "po", value: 700000, ownerId: "A",
    history: [{ to: "po", at: at("2026-12-11") }],
    tempHistory: [{ to: "won", at: at("2026-12-11"), kind: "correction" }] };
  check("C8: wonByCorrection tells the two apart",
    !wonByCorrection(wonSold) && wonByCorrection(wonFixed), "ok");
  const rows = perPerson([wonSold, wonFixed], ["A"], "2026-12-01", "2026-12-31");
  check("C8: only the sold one counts as a win", rows.A.won === 1, rows.A);
  check("C8: the corrected one is disclosed, not dropped", rows.A.correctedWins === 1, rows.A);
  check("C8: BOTH POs are booked as revenue — a real PO is real money",
    rows.A.wonValue === 1200000, rows.A.wonValue);
  check("C8: winRate is computed from sales only",
    rows.A.winRate === 1, rows.A.winRate);
  check("C8: conversionRate excludes a corrected win from both halves",
    conversionRate([wonFixed], "2026-12-01", "2026-12-31") === null,
    conversionRate([wonFixed], "2026-12-01", "2026-12-31"));
  check("C8: ...while a genuine win still rates 100%",
    conversionRate([wonSold], "2026-12-01", "2026-12-31") === 1, "ok");

  /* C9 — a deal corrected into won and LATER genuinely re-won is a real win. */
  const reWon = { id: "w3", stage: "po", value: 300000, ownerId: "A",
    history: [{ to: "po", at: at("2026-12-20") }],
    tempHistory: [{ to: "won", at: at("2026-12-01"), kind: "correction" },
                  { to: "won", at: at("2026-12-20"), kind: "conversion" }] };
  check("C9: the NEWEST won entry decides", !wonByCorrection(reWon), "ok");

  /* ── phase duration ─────────────────────────────────────────────────── */

  /* C10 — a phase the deal was never observed in is null, never 0 days.
     "0 days in Warm" would read as "it flew through"; the truth is "it was
     never recorded there". */
  const dur = phaseDurations(corrected, "2026-12-30");
  const ph = (rowsIn, k) => rowsIn.find((r) => r.phase === k);
  check("C10: a leapt phase is unobserved, not zero",
    ph(dur, "warm").days === null && ph(dur, "warm").observed === false, dur);
  check("C10: the phase it actually sat in IS counted",
    ph(dur, "cold").observed === true && ph(dur, "cold").days > 300, ph(dur, "cold"));
  check("C10: and the corrected-into phase is marked present",
    ph(dur, "hot").observed === true, ph(dur, "hot"));

  /* C11 — behaviour matches the old tempVelocity on a plain climb. */
  const climb = phaseDurations(sold, "2026-12-30");
  check("C11: cold ran Jan→Mar, about 59 days",
    Math.abs(ph(climb, "cold").days - 59) <= 1, ph(climb, "cold"));
  check("C11: warm ran Mar→Jun, about 92 days",
    Math.abs(ph(climb, "warm").days - 92) <= 1, ph(climb, "warm"));
  check("C11: every live phase is observed on a full climb",
    climb.every((r) => r.observed), climb);
  check("C11: the clock is injectable, so the number is deterministic",
    phaseDurations(sold, "2026-12-30")[3].days === phaseDurations(sold, "2026-12-30")[3].days
      && ph(phaseDurations(sold, "2026-06-30"), "hot").days === 0, "ok");

  /* C12 — the book-level view discloses its own denominator. */
  const dwell = phaseDwell([sold, corrected], "2026-12-30");
  check("C12: warm reports one observed deal and one skipped",
    ph(dwell, "warm").n === 1 && ph(dwell, "warm").unobserved === 1, ph(dwell, "warm"));
  check("C12: a phase nobody was observed in reports null, not 0",
    phaseDwell([corrected], "2026-12-30").find((r) => r.phase === "rfq").median === null,
    phaseDwell([corrected], "2026-12-30"));
}

for (const [state, name, got] of results) {
  console.log((state === "PASS" ? "  ✓ " : "  ✗ ") + name + (got ? "   → " + got : ""));
}
console.log("\n" + pass + " passed, " + fail + " failed\n");
process.exit(fail ? 1 : 0);
