# Product Evolution & Enhancement Register

Every defect and enhancement of consequence: what it was, why it happened, how it was fixed, and
how the fix was verified. Newest first.

A defect is only closed here once its **class** has been checked, not just its instance. The
entry below is the reason that rule exists.

---

## PEER-0001 · The phase gate could not tell one of a client's projects from another

| | |
|---|---|
| **Raised** | 2026-12-30, from production use |
| **Severity** | Major — wrong-project questions on a customer-facing AI surface |
| **Area** | AI prompts · phase transitions |
| **Status** | **Instance fixed and verified. Class open — see PEER-0002.** |

### What was reported

Moving one project of a client that has many, the phase gate asked the salesperson to confirm
*which* of that client's projects it was looking at, naming a different one.

### Root cause

`phaseMoveSystem` passed the client name, the deal **code**, the phase and the value — and nothing
about what the project *is*. No product name, no project background, no contact.

For a client with two dozen live projects that is not enough to tell them apart, and the model was
simultaneously shown a company-wide Drive folder and company-level research covering all of them.
Asking which project it meant was the correct response to what it had been given.

The evidence feed was not at fault: `dealEvidence` already filtered touches and tasks through
`belongsToDeal`, and a leak test confirmed no sibling project appeared anywhere in the prompt.

### Resolution — PR #109

Used `dealIdentity(d, comp, contacts)`, which four other deal-level prompts already used and
which exists for exactly this. It names the project and its product, quotes the project's own
background, says when it came on the board, names its contact, and closes by stating that the
client may have other projects and that the answer must be about this one only. The gate was the
single deal-level prompt that did not use it.

Two supporting changes, because the ambiguity had more than one source:

- The Drive step now states that a client's folder is shared across that client's projects, that
  anything belonging to another project is not this project's history, and that it must never ask
  the salesperson which project they meant.
- Company research was being fed in beside the project's own record, where it reads as that
  project's history. It is now labelled as background on the client as a whole.

### Verification

By intercepting the prompt actually sent to `/api/claude`, against a fixture matching the reported
deal: it names the product, quotes the project background, names the contact, carries both scoping
warnings and the Drive instruction, still carries the qualification criteria and the deal code —
and mentions no sibling project. Confirmed on the deployed bundle, and confirmed in use by the
reporter.

### Why it was not caught before release

**Every test fixture had one project per client.** A defect about confusing sibling projects
cannot appear where no siblings exist. The fixtures now include a multi-project client.

### Related

Two other defects in the same feature were found and fixed the same week:

- **Phase surfaces rendered invisible** (PR #108). The picker, gate and correction modal were
  nested inside the Deal Room's `overflow-hidden` panel; a `fixed` child escapes an ancestor's
  overflow only while no ancestor establishes a containing block, and `<main class="… fade">`
  animates a `transform`. The backdrop painted while the panel was clipped away — a dimmed, dead
  screen. All three now render through a portal to `document.body`. Found in the same pass:
  Escape closed every modal at once, and the AI call had no deadline. Both fixed.
- **A missing migration dependency** (PR #106). `sales.move_phase` calls
  `sales.auth_person_id()`, which ships in an unapplied migration, so every call failed and the
  app fell back to the client-side write path *silently* — the fallback matches `/does not exist/`.
  Caught only because the verification query enumerated the functions it expected to find. The
  sandbox had pre-created the function, so it was kinder than production; it no longer does.

---

## PEER-0002 · The same defect class in four more surfaces

| | |
|---|---|
| **Raised** | 2026-12-30, by the platform-wide audit requested after PEER-0001 |
| **Severity** | Major |
| **Area** | AI prompts · task closure · deal copilot · phase criteria |
| **Status** | **Reported, awaiting approval to fix. Nothing implemented.** |

PEER-0001 fixed one prompt. An audit of all 15 AI prompts and their evidence feeds — five
independent lenses, each finding put to a separate reviewer told to refute it — found the same
class live elsewhere. Summary; the full report accompanies this entry.

| | Defect | Severity |
|---|---|---|
| D-1 | Task Completion Evaluation never receives the deal — `briefSystem` and `verdictSystem` know only the client | Major |
| D-2 | Deal Copilot and the Task Realigner re-implement `belongsToDeal` inline without its sole-deal guard, so they read, re-date, retitle and **delete** company-level tasks from any sibling project's room | Major |
| D-3 | The phase gate's criteria probes are fed company-wide touches and commitments, so a sibling project's inbound mail silently marks a requirement "already established" — client-side **and** in `sales.phase_criteria_met` | Major |
| D-4 | `dealEvidence` filters touches and tasks by deal but **not commitments** | Major |
| D-5 | The closure Drive check searches the client's whole folder, so a sibling project's file satisfies the evidence | Major |
| D-6 | Company-level research satisfies a project's own requirement criterion | Minor |
| D-7 | `dealIdentity` is nearly silent for a project with no product and no context | Minor |
| D-8 | Deal Copilot presents company research as the project's background, unlabelled | Minor |
| D-9 | No regression test can catch any of this: the prompt builders live inside `App.tsx` and cannot be imported by a test | Major (process) |

D-3 and D-6 were introduced by the phase-qualification work of the preceding week and are mine.

### The lesson being recorded

Two defects in two weeks shared one cause, and it was not in the code:

> **A fixture with one project per client cannot reveal a bug about confusing sibling projects.**

The durable fix is **D-9** — lift the prompt builders out of `App.tsx` so a test can call them,
then assert against a two-project-client fixture that every deal-scoped prompt names its own
project, never names the sibling, and carries the "other projects" warning, driven from a derived
list rather than a hand-maintained one. Without it, the next prompt added will repeat this.
