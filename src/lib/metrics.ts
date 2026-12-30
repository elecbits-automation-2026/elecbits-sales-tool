/* ─── THE DASHBOARD'S ARITHMETIC, IN ONE PLACE ─────────────────────────────
   Before this file the tool computed numbers in five unrelated places that
   did not share definitions — the Performance module's actualsForId, the
   pipeline board's value sums, ResourcesView's effOf, scope.ts's
   nextStepState, and api/digest.js's roll-up. Three mutually contradictory
   definitions of "won" already shipped: stage === "po" on the board and in
   Resources, a deal_moves row with to === "po" in the KPI actuals, and a
   temperature_moves row with to_temp === "won" written by the Won modal.

   A dashboard is the one screen where those disagreements become visible
   side by side, so it gets ONE definition of each fact, written here, pure,
   and tested. Nothing in this file touches React, Supabase or the network:
   it takes the arrays the workspace already holds and returns numbers.

   THE RULES THIS FILE KEEPS, each one a bug that already happened somewhere:

   1. WON is stage === "po". Not temperature — the database forbids the value
      "won" in that column (supabase/24-rfq-links.sql:22), so counting it
      there returns zero forever.
   2. LOST is the `lost` boolean. A lost deal KEEPS its old stage, so a stage
      bucket that does not exclude it counts it twice.
   3. ATTRIBUTION is ownerId. Visibility is dealPeople/onDealAny. Crediting a
      deal to both its primary and its secondary owner makes the team total
      exceed the pipeline total.
   4. The four money figures — pipeline value, quotation value, confirmed
      order value and invoiced revenue — are FOUR FUNCTIONS, never summed
      together. Two of them have no data source yet and say so by returning
      null rather than 0, so a card can show "not captured" instead of "₹0".
   5. A deal's value is MUTABLE and is never snapshotted, so revenue in a past
      period is today's value counted against that period's win date. Stated
      here because every consumer inherits it.                               */

/* ── ISO date helpers ─────────────────────────────────────────────────────
   Dates are "YYYY-MM-DD" strings throughout, compared lexically, which is
   why every range in this file is inclusive at both ends. Timestamps from
   the database are ISO datetimes; .slice(0, 10) is the whole conversion. */

/* B7. WHICH CALENDAR DAY A TIMESTAMP BELONGS TO.

   Two answers were wrong before this. Slicing the ISO string takes the UTC
   day, so a PO keyed at 00:30 IST on 1 April carried "2026-03-31T19:00:00Z"
   and landed in the PREVIOUS financial year — whether revenue hit the right
   FY depended on the hour somebody typed it. Using the BROWSER's day instead
   fixes that in Pune and breaks it in Pittsburgh: the same win would move a
   day when a colleague opened the same dashboard abroad, and two people would
   read different revenue off the same database.

   Elecbits keeps one set of books, in India. So the business day is IST,
   fixed, for every reader in every timezone. India has observed no daylight
   saving since 1945, so a constant +05:30 is exact rather than an
   approximation — no timezone table, no drift, and the same number on every
   screen.

   A bare "YYYY-MM-DD" is already a calendar day and is returned untouched:
   re-parsing it would introduce the very shift this exists to remove. */
export const IST_OFFSET_MIN = 330;                       // +05:30, no DST, ever

export const isoDay = (d: Date): string =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** The IST calendar day an instant falls on, as "YYYY-MM-DD". */
export const day = (iso: any): string => {
  const raw = String(iso || "");
  if (!raw) return "";
  if (DATE_ONLY.test(raw)) return raw;              // already a calendar day
  const head = raw.slice(0, 10);
  if (!/[T ]/.test(raw)) return head;               // not a timestamp we know
  const t = new Date(raw);
  if (isNaN(t.getTime())) return head;              // unparseable — fall back
  return new Date(t.getTime() + IST_OFFSET_MIN * 60000).toISOString().slice(0, 10);
};

/** Today, in IST — so "this month" means the same month for every reader. */
export const todayIST = (): string => day(new Date().toISOString());

const mk = (y: number, m: number, d: number) => isoDay(new Date(y, m, d));
const parse = (s: string) => {
  const [y, m, d] = day(s).split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
};
export const addDays = (iso: string, n: number) => {
  const t = parse(iso); t.setDate(t.getDate() + n); return isoDay(t);
};
export const inRange = (iso: any, from: string, to: string): boolean => {
  const d = day(iso);
  return !!d && d >= from && d <= to;
};

/* ── PERIODS ──────────────────────────────────────────────────────────────
   The app had exactly one period before this: monthKey(), the current
   calendar month as a string prefix. Everything the dashboard filters by —
   day, week, month, quarter, calendar year, Indian financial year and a
   custom range — is built here so the label the user reads and the window
   the arithmetic uses can never drift apart.

   The Indian financial year runs April to March: FY26-27 is 1 Apr 2026 to
   31 Mar 2027. Named for its START year, which is how Elecbits writes it. */

export const FY_START_MONTH = 4;

export type Period = { key: string; kind: string; label: string; from: string; to: string };

/** "FY26-27" for any date inside that financial year. */
export function fyOf(iso: any): string {
  const d = parse(day(iso) || todayIST());
  const start = d.getMonth() + 1 >= FY_START_MONTH ? d.getFullYear() : d.getFullYear() - 1;
  return "FY" + String(start % 100).padStart(2, "0") + "-" + String((start + 1) % 100).padStart(2, "0");
}

/** The window of a financial year named the way fyOf names it. */
export function fyRange(fyKey: string): { from: string; to: string } {
  const m = /^FY(\d{2})-(\d{2})$/.exec(String(fyKey || ""));
  const start = m ? 2000 + Number(m[1]) : new Date().getFullYear();
  return { from: mk(start, FY_START_MONTH - 1, 1), to: mk(start + 1, FY_START_MONTH - 1, 0) };
}

/* Monday-first weeks: the scrum week and the sales week both start Monday,
   and getDay() calls Sunday 0, so Sunday has to come back six days not zero. */
const weekStart = (d: Date) => {
  const t = new Date(d);
  t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
  return t;
};

/**
 * The window for a named period, anchored on a date (default today).
 * `custom` supplies both ends itself and is passed through unchanged, so a
 * user-picked range is a period like any other and every downstream function
 * stays unaware of which kind it is looking at.
 */
export function periodOf(kind: string, anchorISO?: string, custom?: { from?: string; to?: string }): Period {
  const a = parse(day(anchorISO) || todayIST());
  const [y, m] = [a.getFullYear(), a.getMonth()];
  const P = (key: string, label: string, from: string, to: string): Period => ({ key, kind, label, from, to });
  switch (kind) {
    case "day":
      return P(isoDay(a), "Today", isoDay(a), isoDay(a));
    case "week": {
      const s = weekStart(a);
      return P("W" + isoDay(s), "This week", isoDay(s), addDays(isoDay(s), 6));
    }
    case "quarter": {
      const q = Math.floor(m / 3);
      return P(y + "-Q" + (q + 1), "Q" + (q + 1) + " " + y, mk(y, q * 3, 1), mk(y, q * 3 + 3, 0));
    }
    case "year":
      return P(String(y), String(y), mk(y, 0, 1), mk(y, 11, 31));
    case "fy": {
      const key = fyOf(isoDay(a));
      const r = fyRange(key);
      return P(key, key, r.from, r.to);
    }
    case "custom": {
      const from = day(custom && custom.from) || isoDay(a);
      const to = day(custom && custom.to) || from;
      /* Backwards ranges are swapped rather than refused: a date picker makes
         it far too easy to set the end before the start, and an empty result
         reads as "no data" when it actually means "impossible window". */
      const [lo, hi] = from <= to ? [from, to] : [to, from];
      return P("custom:" + lo + ":" + hi, lo === hi ? lo : lo + " → " + hi, lo, hi);
    }
    case "month":
    default:
      return { key: y + "-" + String(m + 1).padStart(2, "0"), kind: "month",
        label: a.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
        from: mk(y, m, 1), to: mk(y, m + 1, 0) };
  }
}

/**
 * The equivalent window one step back, for growth comparisons. A quarter's
 * predecessor is the previous quarter, not "90 days ago"; a custom range's is
 * the same number of days immediately before it, which is the only reading of
 * "previous" an arbitrary window has.
 */
export function prevPeriod(p: Period): Period {
  const a = parse(p.from);
  switch (p.kind) {
    case "day":    return periodOf("day", addDays(p.from, -1));
    case "week":   return periodOf("week", addDays(p.from, -7));
    case "quarter":return periodOf("quarter", mk(a.getFullYear(), a.getMonth() - 3, 1));
    case "year":   return periodOf("year", mk(a.getFullYear() - 1, 0, 1));
    case "fy":     return periodOf("fy", addDays(p.from, -1));
    case "custom": {
      const len = Math.round((parse(p.to).getTime() - a.getTime()) / 86400000) + 1;
      return periodOf("custom", undefined, { from: addDays(p.from, -len), to: addDays(p.from, -1) });
    }
    default:       return periodOf("month", mk(a.getFullYear(), a.getMonth() - 1, 1));
  }
}

/** Growth as a fraction. null when the base period is zero — a rise from
    nothing is not "+100%", it is not a percentage at all. */
export function growth(now: number, before: number): number | null {
  if (!before) return null;
  return (now - before) / before;
}

/* ── ONE DEFINITION OF EACH DEAL FACT ─────────────────────────────────────── */

export type Deal = {
  id: string; did?: string; ownerId?: string; secondaryOwnerId?: string | null; companyId?: string;
  value?: number; stage?: string; temperature?: string; lost?: boolean;
  lostInfo?: { summary?: string } | null;
  createdAt?: string; updatedAt?: string; product?: string;
  history?: Array<{ from?: any; to?: string; at?: string; by?: string; summary?: string }>;
  tempHistory?: Array<{
    from?: any; to?: string; at?: string; by?: string; why?: string;
    /* 38-phase-provenance.sql. `decided` answers WHO decided (ai | human |
       ai_confirmed); `kind` answers WHAT THE MOVE WAS. They are orthogonal: a
       correction can be AI-assisted and a conversion can be waved through, so
       one column could never carry both. `retract` separates "it cooled" from
       "it was never there" — only the second un-reaches a phase.
       Absent on the 20 rows written before the migration; absent reads as
       'conversion', which is the status quo those rows are already counted as. */
    kind?: string; retract?: boolean;
  }>;
  nextStepDue?: string;
};

export const isWon = (d: Deal): boolean => !!d && !d.lost && d.stage === "po";
export const isLost = (d: Deal): boolean => !!d && !!d.lost;
export const isOpen = (d: Deal): boolean => !!d && !d.lost && d.stage !== "po";

/** The six buckets the pipeline board actually draws, in board order. */
export const PHASE_KEYS = ["cold", "warm", "rfq", "hot", "won", "lost"] as const;

/** Identical in meaning to phaseOf() in App.tsx — lost wins over won wins
    over temperature — so a deal is never in two columns at once. */
export function phaseOfDeal(d: Deal): string {
  if (!d) return "cold";
  if (d.lost) return "lost";
  if (d.stage === "po") return "won";
  return d.temperature || "cold";
}

const lastMoveTo = (d: Deal, to: string): string => {
  let at = "";
  for (const h of (d && d.history) || []) if (h && h.to === to && h.at) at = h.at;
  return at;
};

/**
 * When a deal was won. deals has no won_at column; updated_at is bumped by
 * every later edit, so it is not a win date. The deal_moves row written in
 * the same breath as the win is (src/App.tsx:2914). LAST such row, not first:
 * a deal moved out of po and back in again was won on the later date.
 */
export const wonAt = (d: Deal): string => (isWon(d) ? day(lastMoveTo(d, "po")) : "");

/* A1b, SECOND PASS. The first attempt at this fell back to updated_at when the
   move row was missing, so that a win would not vanish from the booked totals.
   That was the wrong trade and the review was right to call it: updated_at is
   bumped by ANY later edit, so a deal won in March and edited in December was
   being booked as a December win — in the wrong month, the wrong quarter and
   the wrong financial year, with nothing on screen saying the date was a
   guess. A missing number is a visible gap; a confident wrong one is not.
   For revenue, the gap is the safer failure, and it is the one this file's
   own rules already choose everywhere else.

   So wonAt is exact or nothing. What changed instead is that the omission is
   now DISCLOSED rather than silent: undatedWins() hands the UI the deals it
   could not date, and the card says how many it left out. */

/** Won deals that carry no "po" move row, so they cannot be dated and are
    therefore absent from every windowed figure. The UI says how many. */
export const undatedWins = (deals: Deal[]): Deal[] =>
  (deals || []).filter((d) => isWon(d) && !wonAt(d));


/** When a deal was lost. The only lost timestamp in the system — marking a
    deal lost writes no temperature_moves row at all. */
export const lostAt = (d: Deal): string => (isLost(d) ? day(lastMoveTo(d, "lost")) : "");

/**
 * When the deal came into existence. The "lead" move is written at creation
 * by all four creation sites, but imported rows may have no history at all,
 * so createdAt is the fallback. Note createdAt is written by the BROWSER on
 * every sync, not by a database default — a wrong client clock rewrites it.
 */
export function leadAt(d: Deal): string {
  /* day() for the same reason as wonAt/lostAt: every date this file hands out
     is a local calendar day, so none of them can be compared to each other
     wrongly. */
  for (const h of (d && d.history) || []) if (h && h.to === "lead" && h.at) return day(h.at);
  return day(d && d.createdAt) || "";
}

/** Days from creation to win. null for anything not won, and null for a win
    that carries no move row — rather than a cycle measured from a date that
    is not the win date. undatedWins() counts those. */
export function cycleDays(d: Deal): number | null {
  const w = wonAt(d), l = leadAt(d);
  if (!w || !l) return null;
  const n = Math.round((parse(w).getTime() - parse(l).getTime()) / 86400000);
  return n < 0 ? 0 : n;
}

/** Days since the last stage move — the same definition dealStaleDays uses,
    restated here so the engine has no import from App.tsx. */
export function ageDays(d: Deal, todayISO?: string): number {
  const hist = (d && d.history) || [];
  const last = hist.length ? hist[hist.length - 1].at : (d && d.createdAt);
  if (!last) return 0;
  const n = Math.round((parse(day(todayISO) || todayIST()).getTime() - parse(last).getTime()) / 86400000);
  return n < 0 ? 0 : n;
}

/* ── THE FOUR MONEY FIGURES, KEPT APART ───────────────────────────────────
   Returning null, not 0, for the two that have no data source is the whole
   point: a card can then say "not captured yet" instead of printing a
   confident ₹0 that a reader will take for a real total. */

/** Open pipeline: value of deals that are neither won nor lost. */
export const pipelineValue = (deals: Deal[]): number =>
  (deals || []).filter(isOpen).reduce((s, d) => s + Number(d.value || 0), 0);

/** Booked value: deals won inside the window, by their win date. */
export const wonValue = (deals: Deal[], from: string, to: string): number =>
  (deals || []).filter((d) => isWon(d) && inRange(wonAt(d), from, to))
    .reduce((s, d) => s + Number(d.value || 0), 0);

/** Quotation value. No quotation record exists in this database — not one
    row, ever — so there is no number to return and none is invented. */
export const quotationValue = (): null => null;

/** Invoiced revenue. No invoice amount exists anywhere in core or sales. */
export const invoicedValue = (): null => null;

/* ── FUNNEL ───────────────────────────────────────────────────────────────── */

export type FunnelRow = { phase: string; count: number; value: number; ids: string[] };

/** Count and value per board phase, plus the ids behind each so a column is
    clickable straight through to its records. */
export function funnel(deals: Deal[]): FunnelRow[] {
  const by: Record<string, FunnelRow> = {};
  for (const k of PHASE_KEYS) by[k] = { phase: k, count: 0, value: 0, ids: [] };
  for (const d of deals || []) {
    /* A falsy row is skipped rather than bucketed. phaseOfDeal() answers
       "cold" for null so that a caller asking about one row gets a usable
       string, which means the bucket lookup below SUCCEEDS for null and the
       value read would throw. Guard here, not there. */
    if (!d) continue;
    const row = by[phaseOfDeal(d)];
    if (!row) continue;
    row.count++; row.value += Number(d.value || 0); row.ids.push(d.id);
  }
  return PHASE_KEYS.map((k) => by[k]);
}

/**
 * How many deals EVER reached each phase, and what share of those went on to
 * the next one. Entry events come from tempHistory (temperature_moves), which
 * is written on every phase move; "cold" is counted from existence rather
 * than entry, because a deal is born cold without a move recording it.
 *
 * This is the honest conversion the data supports. The ten declared pipeline
 * stages cannot support one: eight of them are never written, so eight of
 * nine rates would have a zero denominator.
 */
export function stageConversion(deals: Deal[]): Array<{ from: string; to: string; reached: number; advanced: number; rate: number | null; corrected: number }> {
  const ORDER = ["cold", "warm", "rfq", "hot", "won"];
  /* TWO sets, not one filtered set.

     `reached` — ever in this phase or beyond, however it got there. An
     administrative correction IS included: if a deal really is Hot, the
     denominator of "Hot → Closed Won" must say so, or the correction would
     make the next genuine win divide by a number that excludes it.

     `converted` — got there by selling. Corrections are excluded.

     A single `continue` on the move loop does NOT work, and the attempt is
     the trap here: the current-phase backfill below and the monotonic fold at
     the end would re-add the same id to the same Set, so a forward correction
     would still read as an advance through every phase it leapt. The backfill
     has to be conditional on the deal having no move history at all — which
     is the legacy case it was written for in the first place. */
  const reached: Record<string, Set<string>> = {};
  const converted: Record<string, Set<string>> = {};
  for (const k of ORDER) { reached[k] = new Set(); converted[k] = new Set(); }

  for (const d of deals || []) {
    if (!d) continue;
    const moves = (d.tempHistory || []).filter(Boolean)
      .slice().sort((a, b) => (String(a.at || "") < String(b.at || "") ? -1 : 1));

    /* Per deal first, then merged. `retract` has to be able to UNDO an earlier
       mark for this deal, and it cannot do that against a shared Set. */
    const mine = new Set<string>(["cold"]);
    const sold = new Set<string>(["cold"]);
    for (const m of moves) {
      const to = String(m.to || "");
      if (!reached[to]) continue;                 // 'lost' is not a funnel step
      if (m.retract) {
        /* "It was never in that phase." Everything above the phase it is being
           corrected down to stops being true for this deal. A regression
           (retract false) leaves the marks: the deal really was Hot, and then
           it cooled. */
        const at = ORDER.indexOf(to);
        for (let k = at + 1; k < ORDER.length; k++) { mine.delete(ORDER[k]); sold.delete(ORDER[k]); }
      }
      mine.add(to);
      if (m.kind !== "correction") sold.add(to);
    }

    /* The legacy backfill, now conditional. Written for rows imported before
       temperature_moves existed, which have no history at all — not for deals
       whose history says the phase was reached by correction. */
    const cur = phaseOfDeal(d);
    if (reached[cur]) mine.add(cur);
    if (isWon(d)) mine.add("won");
    if (!moves.length) {
      if (converted[cur]) sold.add(cur);
      if (isWon(d)) sold.add("won");
    }

    for (const k of mine) reached[k].add(d.id as string);
    for (const k of sold) converted[k].add(d.id as string);
  }

  /* A funnel step must stay monotonic — it is what stopped "Hot → Closed Won"
     reading 200% when a deal was won with no phase history. Fold both sets, so
     a rate above 1 remains impossible by construction. */
  for (let i = ORDER.length - 2; i >= 0; i--) {
    for (const id of reached[ORDER[i + 1]]) reached[ORDER[i]].add(id);
    for (const id of converted[ORDER[i + 1]]) converted[ORDER[i]].add(id);
  }

  const out = [];
  for (let i = 0; i < ORDER.length - 1; i++) {
    const from = ORDER[i], to = ORDER[i + 1];
    /* Denominator: everyone who was ever at `from` or beyond. Numerator: of
       those, the ones who SOLD their way to `to`. The intersection matters —
       a deal corrected straight into `to` is in converted[to] only if it also
       sold its way there, which by construction it did not. */
    const a = reached[from].size;
    let advanced = 0;
    for (const id of converted[to]) if (reached[from].has(id)) advanced++;
    let corrected = 0;
    for (const id of reached[to]) if (!converted[to].has(id)) corrected++;
    out.push({ from, to, reached: a, advanced, rate: a ? advanced / a : null, corrected });
  }
  return out;
}

/** True when a deal is won ONLY because an admin corrected it there. The
    newest `won` entry decides: a deal corrected into won and later genuinely
    re-won is a real win. Used to keep corrections out of win RATIOS while
    leaving the PO's value in the money figures — a real PO is real revenue,
    and suppressing it would make revenue disagree with the board. */
export function wonByCorrection(d: Deal): boolean {
  if (!isWon(d)) return false;
  const wins = (d.tempHistory || []).filter((m) => m && m.to === "won");
  if (!wins.length) return false;
  const last = wins.slice().sort((a, b) => (String(a.at || "") < String(b.at || "") ? -1 : 1))[wins.length - 1];
  return !!last && last.kind === "correction";
}

/* ── TIME IN EACH PHASE ────────────────────────────────────────────────────
   Lifted from tempVelocity in src/App.tsx, which computed this inline for one
   card and could not be tested. Same arithmetic, with two changes: the clock
   is injectable so a test is deterministic, and a phase the deal was never
   observed in is reported as null rather than as 0 days.

   That distinction is the whole point here. A deal corrected cold → hot spent
   no observed time in warm or rfq, and reporting "0 days in Warm" would read
   as "it flew through" when the truth is "it was never recorded there". */
export type PhaseDuration = { phase: string; days: number | null; observed: boolean };

export function phaseDurations(d: Deal, todayISO?: string): PhaseDuration[] {
  const LIVE = ["cold", "warm", "rfq", "hot"];
  const ms: Record<string, number> = { cold: 0, warm: 0, rfq: 0, hot: 0 };
  const seen: Record<string, boolean> = { cold: true, warm: false, rfq: false, hot: false };
  const moves = (d && d.tempHistory ? d.tempHistory : []).filter(Boolean)
    .slice().sort((a, b) => (String(a.at || "") < String(b.at || "") ? -1 : 1));
  const stamp = (v: any, fallback: number) => {
    const t = new Date(String(v || "")).getTime();
    return Number.isFinite(t) ? t : fallback;
  };
  const now = todayISO ? stamp(todayISO + "T23:59:59", Date.now()) : Date.now();
  let cur = "cold";
  let curAt = stamp(d && d.createdAt, now);
  let curCorrected = false;
  for (const m of moves) {
    const t = stamp(m.at, curAt);
    if (ms[cur] !== undefined && !curCorrected) ms[cur] += Math.max(0, t - curAt);
    cur = String(m.to || "");
    curAt = t;
    /* A segment that STARTS with a correction was never observed: the deal was
       filed elsewhere for the whole of it. Count the clock, not the phase. */
    curCorrected = m.kind === "correction";
    if (seen[cur] !== undefined && !curCorrected) seen[cur] = true;
  }
  const end = d && (d.lost || d.stage === "po") ? stamp(d.updatedAt, now) : now;
  if (ms[cur] !== undefined && !curCorrected) ms[cur] += Math.max(0, end - curAt);
  if (seen[cur] !== undefined && curCorrected) seen[cur] = true;   // it IS there now
  const days = (x: number) => Math.round(x / 86400000);
  return LIVE.map((k) => ({ phase: k, days: seen[k] ? days(ms[k]) : null, observed: !!seen[k] }));
}

/** Median observed days in each phase across a book of deals. Median, not
    mean: one deal parked in Cold for two years would otherwise set the number
    for every phase. Phases nobody was observed in report null and say how many
    deals were skipped, rather than averaging a zero nobody measured. */
export function phaseDwell(deals: Deal[], todayISO?: string): Array<{ phase: string; median: number | null; n: number; unobserved: number }> {
  const LIVE = ["cold", "warm", "rfq", "hot"];
  const buckets: Record<string, number[]> = { cold: [], warm: [], rfq: [], hot: [] };
  const skipped: Record<string, number> = { cold: 0, warm: 0, rfq: 0, hot: 0 };
  for (const d of deals || []) {
    if (!d) continue;
    for (const row of phaseDurations(d, todayISO)) {
      if (row.observed && row.days != null) buckets[row.phase].push(row.days);
      else skipped[row.phase]++;
    }
  }
  return LIVE.map((k) => {
    const xs = buckets[k].slice().sort((a, b) => a - b);
    const mid = xs.length ? (xs.length % 2 ? xs[(xs.length - 1) / 2]
      : Math.round((xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2)) : null;
    return { phase: k, median: mid, n: xs.length, unobserved: skipped[k] };
  });
}

/** Open deals bucketed by how long since anything moved. The thresholds are
    the app's own STALE_AMBER/STALE_RED, so a deal the board calls stale is
    stale here too. */
export function ageing(deals: Deal[], todayISO?: string): Array<{ bucket: string; count: number; value: number; ids: string[] }> {
  const B = [
    { bucket: "0-3 days", max: 3 }, { bucket: "4-7 days", max: 7 },
    { bucket: "8-30 days", max: 30 }, { bucket: "31-90 days", max: 90 },
    { bucket: "90+ days", max: Infinity },
  ].map((b) => ({ ...b, count: 0, value: 0, ids: [] as string[] }));
  for (const d of (deals || []).filter(isOpen)) {
    const age = ageDays(d, todayISO);
    const b = B.find((x) => age <= x.max) || B[B.length - 1];
    b.count++; b.value += Number(d.value || 0); b.ids.push(d.id);
  }
  return B.map(({ bucket, count, value, ids }) => ({ bucket, count, value, ids }));
}

/**
 * Deals expected to close in the next 30 / 60 / 90 days.
 *
 * There is no expected_close column on a deal. The nearest honest signal is
 * the soonest thing somebody has actually committed to: the deal's next-step
 * due date, or the earliest due date among its open tasks. A deal with
 * neither is NOT guessed into a bucket — it is returned in `undated`, which
 * the view shows as its own count so the number reads as "what we know"
 * rather than "all of it".
 */
export function expectedClosures(
  deals: Deal[], tasksByDeal: Record<string, string[]>, todayISO?: string
): { overdue: FunnelRow; d30: FunnelRow; d60: FunnelRow; d90: FunnelRow; undated: FunnelRow } {
  const today = day(todayISO) || todayIST();
  const mkRow = (phase: string): FunnelRow => ({ phase, count: 0, value: 0, ids: [] });
  const out = {
    overdue: mkRow("overdue"),
    d30: mkRow("30"), d60: mkRow("60"), d90: mkRow("90"), undated: mkRow("undated"),
  };
  for (const d of (deals || []).filter(isOpen)) {
    const dues = [day(d.nextStepDue), ...((tasksByDeal && tasksByDeal[d.id]) || []).map(day)]
      .filter((x) => !!x).sort();
    const due = dues[0];
    /* B2. The 30-day test had no LOWER bound, so every commitment that had
       already lapsed — a next step due in 2024 — was reported as expected to
       close inside the next month. A date in the past is not a forecast; it
       is a thing somebody has stopped doing. It gets its own bucket and is
       kept out of the forward windows entirely. */
    const row = !due ? out.undated
      : due < today ? out.overdue
      : due <= addDays(today, 30) ? out.d30
      : due <= addDays(today, 60) ? out.d60
      : due <= addDays(today, 90) ? out.d90
      : null;
    if (!row) continue;
    row.count++; row.value += Number(d.value || 0); row.ids.push(d.id);
  }
  return out;
}

/**
 * Why deals were lost. The post-mortem is free prose in lost_note and
 * AI-chosen keys in deal_moves.facts, neither of which groups — so this
 * returns the deals themselves with their note, not a category chart. A
 * reason taxonomy would need a new column and someone to choose the list.
 */
export function lostDeals(deals: Deal[], from: string, to: string): Deal[] {
  return (deals || []).filter((d) => isLost(d) && inRange(lostAt(d) || d.updatedAt, from, to))
    .sort((a, b) => (lostAt(a) < lostAt(b) ? 1 : -1));
}

/* ── PER-PERSON ────────────────────────────────────────────────────────────
   Attribution is ownerId and nothing else. A deal whose secondary owner is
   this person appears in `supporting`, counted but never added to the same
   total, because adding both is how a team total comes to exceed the
   pipeline total it is meant to break down.                                */

export type PersonRow = {
  id: string; owned: number; ownedValue: number;
  won: number; wonValue: number; lost: number;
  open: number; openValue: number;
  leads: number; supporting: number;
  cycleDays: number | null; winRate: number | null;
  /* Wins the deal only has because an admin corrected it into Won. Kept out of
     `won` and therefore out of winRate — a correction is not a sale — but its
     value still lands in `wonValue`, because a real PO is real revenue and
     hiding it would make this row disagree with the booked total. Disclosed
     rather than silently dropped. */
  correctedWins: number;
};

export function perPerson(deals: Deal[], personIds: string[], from: string, to: string): Record<string, PersonRow> {
  const out: Record<string, PersonRow> = {};
  for (const id of personIds || []) out[id] = {
    id, owned: 0, ownedValue: 0, won: 0, wonValue: 0, lost: 0,
    open: 0, openValue: 0, leads: 0, supporting: 0, cycleDays: null, winRate: null,
    correctedWins: 0,
  };
  const cycles: Record<string, number[]> = {};
  for (const d of deals || []) {
    if (!d) continue;
    const r = out[d.ownerId || ""];
    if (d.secondaryOwnerId && out[d.secondaryOwnerId]) out[d.secondaryOwnerId].supporting++;
    if (!r) continue;
    r.owned++; r.ownedValue += Number(d.value || 0);
    if (inRange(leadAt(d), from, to)) r.leads++;
    if (isOpen(d)) { r.open++; r.openValue += Number(d.value || 0); }
    if (isWon(d) && inRange(wonAt(d), from, to)) {
      /* Money always; the count only for a sale. A corrected win contributes
         no cycle time either — the "cycle" would be the gap until somebody
         noticed the filing was wrong, which is not a sales cycle. */
      r.wonValue += Number(d.value || 0);
      if (wonByCorrection(d)) {
        r.correctedWins++;
      } else {
        r.won++;
        const c = cycleDays(d);
        if (c != null) (cycles[r.id] = cycles[r.id] || []).push(c);
      }
    }
    if (isLost(d) && inRange(lostAt(d) || d.updatedAt, from, to)) r.lost++;
  }
  for (const id of Object.keys(out)) {
    const r = out[id];
    const cs = cycles[id] || [];
    r.cycleDays = cs.length ? Math.round(cs.reduce((s, x) => s + x, 0) / cs.length) : null;
    const decided = r.won + r.lost;
    r.winRate = decided ? r.won / decided : null;
  }
  return out;
}

/**
 * Conversion rate over a window: wins divided by DECIDED deals, not by every
 * deal that exists. Dividing by all deals makes the rate fall every time
 * somebody adds a lead, which is the opposite of what the number is for.
 * null when nothing closed either way — an undefined rate, not zero.
 */
export function conversionRate(deals: Deal[], from: string, to: string): number | null {
  let won = 0, lost = 0;
  for (const d of deals || []) {
    if (!d) continue;
    /* A corrected win leaves BOTH sides of the ratio. Excluding it from the
       numerator alone would push the rate DOWN — the opposite error, and a
       deal nobody sold or lost belongs in neither half. */
    if (isWon(d) && inRange(wonAt(d), from, to)) { if (!wonByCorrection(d)) won++; }
    else if (isLost(d) && inRange(lostAt(d) || d.updatedAt, from, to)) lost++;
  }
  return won + lost ? won / (won + lost) : null;
}

/* ── TARGETS ───────────────────────────────────────────────────────────────
   sales.targets is keyed (person_id, period, metric) and the app has only
   ever written the literal period "default" — one standing target per person
   applied to every month. Period rows are additive: the unique key already
   allows them, so "2027-01" and "FY26-27" rows need no migration.

   A period's target is its own row if one exists, otherwise the standing
   row, and the caller is told which it got so the UI can say so. Silently
   falling back would show a monthly target against a year of achievement. */

export function targetFor(
  byPeriod: Record<string, Record<string, Record<string, number>>>,
  standing: Record<string, Record<string, number>>,
  personId: string, periodKey: string, metric: string
): { value: number; source: "period" | "standing" | "none" } {
  /* B8. A period row holding 0 means "no target this period", set on purpose.
     Testing > 0 discarded it and fell through to the standing target, so
     zeroing a target silently restored the old one. Presence of the key is
     the test; only a MISSING row falls back. The standing set keeps the > 0
     test, because that is how every other screen has always read it. */
  const p = byPeriod && byPeriod[periodKey] && byPeriod[periodKey][personId];
  if (p && p[metric] != null && !isNaN(Number(p[metric]))) {
    return { value: Number(p[metric]), source: "period" };
  }
  const s = standing && standing[personId];
  if (s && s[metric] != null && Number(s[metric]) > 0) return { value: Number(s[metric]), source: "standing" };
  return { value: 0, source: "none" };
}

/** Attainment against a target. null when there is no target — an attainment
    of "0%" against a target nobody set is a false accusation. */
export function attainment(actual: number, target: number): number | null {
  if (!target) return null;
  return actual / target;
}

/* ── THE THREE KPI METRICS THAT USED TO BE STRUCTURALLY ZERO ───────────────
   Meetings held, RFQs raised and Quotes sent counted stage moves into
   first_meeting / physical_meeting / rfq / quote_lld. Nothing in the
   application has ever written those values — every write to deals.stage is
   "lead" or "po" — so all three read 0 for everyone, forever, and dragged
   each person's pace below the 0.6 alarm against targets that could not be
   met. They are counted here from the records the team actually creates.

   This lives in the engine rather than inside actualsForId so it can be
   tested: App.tsx cannot be imported by a node script.

   `monthPrefix` is "YYYY-MM" — the same string-prefix month the KPI module
   has always bucketed by, kept identical so the fix changes WHERE the number
   comes from and not WHICH month it lands in.                              */

export type Touch = { author?: string; kind?: string; at?: string };
export type RfqLink = { createdBy?: string; createdAt?: string; offer?: Array<{ kind?: string }> };

export function activityActuals(
  userId: string, touches: Touch[], rfqLinks: RfqLink[], monthPrefix: string
): { meetings: number; rfqs: number; quotes: number } {
  const inM = (iso: any) => !!iso && String(iso).slice(0, 7) === monthPrefix;
  const out = { meetings: 0, rfqs: 0, quotes: 0 };
  for (const t of touches || []) {
    /* A visit counts as a meeting. The old metric counted moves to BOTH
       first_meeting and physical_meeting, so folding visit in with meeting
       keeps the metric meaning what its label says. */
    if (t && t.author === userId && inM(t.at) && (t.kind === "meeting" || t.kind === "visit")) out.meetings++;
  }
  for (const l of rfqLinks || []) {
    if (!l || l.createdBy !== userId || !inM(l.createdAt)) continue;
    out.rfqs++;
    /* A link can gather a requirement AND carry a price. Those are two acts
       on one row, so it counts once in each — these are counts of activity,
       never sums of money, so nothing is double counted in rupees. */
    if ((l.offer || []).some((o) => o && o.kind === "quote")) out.quotes++;
  }
  return out;
}
