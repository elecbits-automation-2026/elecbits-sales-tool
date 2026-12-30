/* ═══════════════════════════════════════════════════════════════════════════
   PHASE QUALIFICATION — what each phase requires, as data rather than prose.

   Before this file the whole rulebook was one line inside the AI prompt:
   "cold→warm: what did the client actually respond to? · warm→rfq: … · →hot: …"
   That line could not be shown to a user, could not say what was missing, had
   nothing to say about a non-sequential jump, and could not be tested.

   Three consumers, one source, so they cannot drift:
     1. the AI prompt — the unmet criteria become the questions to ask, and the
        satisfied ones become "already established, do not ask"
     2. the red panel — the unmet criteria become the list of what is missing
     3. the server — the deterministic probes are re-checked in SQL before a
        transition is written (supabase/38-phase-provenance.sql)

   NO PHASE IS ADDED, REMOVED OR REDEFINED. The six keys and their meanings are
   PHASES in src/App.tsx; the `need` text below is transcribed from PHASES and
   TEMP_CRITERIA, which are the definitions the team already works to.

   A probe returning TRUE means the record ALREADY proves the criterion, so the
   user is never asked for something the tool can see. A probe is deliberately
   absent where the answer lives in prose and nowhere in this schema: guessing
   there would be worse than asking. Pre-satisfaction is a floor, not a ceiling.
   ═══════════════════════════════════════════════════════════════════════════ */

export const PHASE_ORDER = ["cold", "warm", "rfq", "hot", "won"] as const;
/** Evidence a user can attach. Mirrors the kinds the brief names. */
export const EVIDENCE_KINDS = ["email", "mom", "rfq", "quote", "loa", "po"] as const;

export type Att = { name?: string; kind?: string; mime?: string };

export type PhaseCtx = {
  deal: any;
  company?: any;
  tasks?: any[];
  touches?: any[];        // org_activities, kind !== 'note' (loadTouches)
  commitments?: any[];    // loadCommitments
  rfqLink?: any;          // the freshest link for this deal, or null
  contact?: any;          // dealContact(...) result, may carry .inherited
  research?: string;
  context?: string;       // deals.context — the project's own background
  atts?: Att[];           // what the user has attached in THIS gate
};

export type Criterion = {
  id: string;
  phase: string;
  /** One sentence. Feeds the prompt AND the "what is missing" panel. */
  need: string;
  /** The question to put when it is unmet. */
  ask: string;
  /** Evidence that would settle it, for the attachment hint. */
  evidence: string[];
  /** True when the record already proves it. Absent = always ask. */
  probe?: (c: PhaseCtx) => boolean;
};

/* ── helpers the probes share ─────────────────────────────────────────────── */

const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const txt = (v: any): string => String(v == null ? "" : v);

/** The client said something back, in any channel we log. */
const hasInbound = (c: PhaseCtx): boolean =>
  arr(c.touches).some((t) => t && t.direction === "in")
  || arr(c.commitments).some((m) => m && m.side && m.side !== "us");

/** An attachment of a given kind, by declared kind or by filename. */
const hasAtt = (c: PhaseCtx, kind: string): boolean =>
  arr(c.atts).some((a) => {
    if (!a) return false;
    if (txt(a.kind).toLowerCase() === kind) return true;
    return new RegExp(kind, "i").test(txt(a.name));
  });

/** How far an RFQ link has got. Mirrors rfqRank in src/App.tsx:2944 exactly —
    0 closed · 5 sanction applied · 4 submitted · 3 answered · 2 opened · 1 created.
    Duplicated deliberately: this module must stay importable by a node test
    script and by the AI prompt without pulling in 13,000 lines of App.tsx. A
    test asserts the two agree. */
export function rfqRankOf(l: any): number {
  if (!l) return -1;
  const r = l.response || {};
  if (l.status === "closed") return 0;
  if (r._sanction) return 5;
  if (l.status === "submitted") return 4;
  if ((Number(r._answered) || 0) > 0) return 3;
  if (l.status === "opened") return 2;
  return 1;
}

/* ── the criteria ─────────────────────────────────────────────────────────── */

export const PHASE_ENTRY: Record<string, Criterion[]> = {
  /* A deal is born cold. Nothing to prove. */
  cold: [],

  warm: [
    {
      id: "warm.client_response",
      phase: "warm",
      need: "The client has responded with intent — not a polite acknowledgement.",
      ask: "What did the client actually say or do, and when? Name the person.",
      evidence: ["email", "mom"],
      probe: (c) => hasInbound(c),
    },
    {
      id: "warm.named_stakeholder",
      phase: "warm",
      need: "A named person on the client side is engaged on THIS project.",
      ask: "Who at the client is driving this, and what is their role?",
      evidence: ["email", "mom"],
      // An inherited contact is the company's default, not this project's
      // person, so it does not settle the question.
      probe: (c) => !!c.contact && !c.contact.inherited && !!txt(c.contact.name).trim(),
    },
    {
      id: "warm.requirement_outline",
      phase: "warm",
      need: "We know in outline what they want built.",
      ask: "In one or two lines, what are they asking us to build?",
      evidence: ["email", "mom"],
      probe: (c) => txt(c.context).trim().length > 80 || txt(c.research).trim().length > 80,
    },
  ],

  rfq: [
    {
      id: "rfq.requirement_gathering",
      phase: "rfq",
      need: "The requirement is being gathered formally — an RFQ link is out, or a written requirement exists.",
      ask: "Has the RFQ link gone out, or do you have their requirement in writing?",
      evidence: ["rfq", "email"],
      probe: (c) => rfqRankOf(c.rfqLink) >= 1 || hasAtt(c, "rfq"),
    },
    {
      id: "rfq.input_received",
      phase: "rfq",
      need: "The client has started giving us their input.",
      ask: "What have they filled in or sent back so far?",
      evidence: ["rfq", "email"],
      probe: (c) =>
        rfqRankOf(c.rfqLink) >= 3
        || !!txt((c.rfqLink && c.rfqLink.response && c.rfqLink.response.need) || "").trim(),
    },
  ],

  hot: [
    {
      id: "hot.commercial_signal",
      phase: "hot",
      need: "The client is driving to commercials — pricing, timelines, negotiation or approvals in motion.",
      ask: "What commercial signal did the client give, and who gave it?",
      evidence: ["email", "mom", "quote"],
      // NO PROBE, on purpose. A commercial signal lives in what somebody said.
      // Nothing in this schema records it, and a probe that guessed from
      // activity volume would wave deals through on noise.
    },
    {
      id: "hot.quote_or_pricing",
      phase: "hot",
      need: "Pricing has been discussed or a quotation is out.",
      ask: "Has a price gone to them? What was quoted, and when?",
      evidence: ["quote", "email"],
      probe: (c) => hasAtt(c, "quote") || !!(c.rfqLink && c.rfqLink.offer && c.rfqLink.offer.kind === "quote"),
    },
    {
      id: "hot.decision_timeline",
      phase: "hot",
      need: "There is a decision timeline we did not invent.",
      ask: "By when do they say they will decide, and who said so?",
      evidence: ["email", "mom"],
      // NO PROBE: a date the client gave is prose. An open task with a due
      // date is OUR deadline, not theirs, and reading one as the other is how
      // a pipeline fills with imaginary urgency.
    },
  ],

  won: [
    {
      id: "won.po_reference",
      phase: "won",
      need: "The PO exists and can be referenced.",
      ask: "What is the PO number or reference?",
      evidence: ["po", "loa"],
      probe: (c) => hasAtt(c, "po") || hasAtt(c, "loa"),
    },
    {
      id: "won.po_value",
      phase: "won",
      need: "The PO value is known.",
      ask: "What is the PO value?",
      evidence: ["po"],
      // NO PROBE: deals.value is our estimate, not the PO. Treating the
      // estimate as the PO value is how a forecast becomes a booking.
    },
    {
      id: "won.agreed_scope",
      phase: "won",
      need: "What was agreed is on the record.",
      ask: "What exactly did we agree to deliver, and by when?",
      evidence: ["po", "loa", "mom"],
    },
  ],

  /* Lost keeps its existing post-mortem gate; it is not a qualification. */
  lost: [],
};

/* ── derived sets ─────────────────────────────────────────────────────────── */

const idx = (p: string): number => PHASE_ORDER.indexOf(p as any);

/** Every criterion a deal must satisfy to sit in `phase` — its own and, by
    construction, every earlier phase's. */
export function entryFor(phase: string): Criterion[] {
  const i = idx(phase);
  if (i < 0) return PHASE_ENTRY[phase] || [];
  const out: Criterion[] = [];
  for (let k = 0; k <= i; k++) out.push(...(PHASE_ENTRY[PHASE_ORDER[k]] || []));
  return out;
}

/** What LEAVING `phase` forwards requires: the union of everything after it.
    Not a second list — exit is defined from entry, so the two cannot drift.
    A unit test asserts the identity. */
export function exitFor(phase: string): Criterion[] {
  const i = idx(phase);
  if (i < 0) return [];
  const out: Criterion[] = [];
  for (let k = i + 1; k < PHASE_ORDER.length; k++) out.push(...(PHASE_ENTRY[PHASE_ORDER[k]] || []));
  return out;
}

/** The criteria a move from → to must clear: every phase strictly after
    `from` up to and including `to`, deduped. A cold→hot jump therefore asks
    the warm and rfq questions too — which is what makes a non-sequential
    transition legitimate rather than a skipped step. */
export function criteriaFor(from: string, to: string): Criterion[] {
  const a = idx(from), b = idx(to);
  if (b < 0) return [];
  const seen = new Set<string>();
  const out: Criterion[] = [];
  for (let k = Math.max(0, a + 1); k <= b; k++) {
    for (const c of PHASE_ENTRY[PHASE_ORDER[k]] || []) {
      if (seen.has(c.id)) continue;
      seen.add(c.id); out.push(c);
    }
  }
  return out;
}

export type Split = { met: Criterion[]; unmet: Criterion[] };

/** Split those criteria by what the record already proves. `met` never needs
    asking; `unmet` is the question list and the missing-requirements panel. */
export function splitCriteria(from: string, to: string, ctx: PhaseCtx): Split {
  const met: Criterion[] = [], unmet: Criterion[] = [];
  for (const c of criteriaFor(from, to)) {
    let ok = false;
    try { ok = !!(c.probe && c.probe(ctx)); } catch (e) { ok = false; }
    (ok ? met : unmet).push(c);
  }
  return { met, unmet };
}

/** Is this a forward move through the live phases? */
export function isForward(from: string, to: string): boolean {
  const a = idx(from), b = idx(to);
  return a >= 0 && b >= 0 && b > a;
}

/** The ids a server-side re-check can verify on its own. Everything else is a
    human or model judgement and is recorded as such, never as proof. */
export function deterministicIds(): string[] {
  const out: string[] = [];
  for (const k of PHASE_ORDER) for (const c of PHASE_ENTRY[k] || []) if (c.probe) out.push(c.id);
  return out;
}

/** Every criterion by id, for looking one up from a stored audit row. */
export const CRITERION_BY_ID: Record<string, Criterion> = (() => {
  const m: Record<string, Criterion> = {};
  for (const k of Object.keys(PHASE_ENTRY)) for (const c of PHASE_ENTRY[k]) m[c.id] = c;
  return m;
})();
