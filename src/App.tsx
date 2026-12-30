import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Building2, Columns, TrendingUp, BookOpen, Receipt, Settings, Plus, X, Search,
  Mic, MicOff, Send, Check, CheckCircle2, XCircle, AlertTriangle, AlertCircle,
  Clock, Flame, LogOut, Pencil, Trash2, Sparkles, Loader2, Copy, ChevronRight,
  ArrowRight, Users, GraduationCap, ClipboardList, Phone, FileText,
  Bot, Database, CalendarCheck2, Sun, Moon, ListTodo, FolderOpen, PencilRuler,
  ExternalLink, BadgeCheck, Rocket, Gauge, Lightbulb, Paperclip, Play, GitBranch, Video,
  Compass, ThumbsDown, LayoutDashboard, Target} from "lucide-react";
import { supabase } from "./lib/supabase";
import {
  loadWorkspace, syncUsers, syncCompanies, syncDeals, syncKpis, syncTrainings,
  syncWorklogs, syncKnowledge, syncExpenses, syncScrums, syncMemory, syncGates,
  syncTasks, syncLlds, syncQuestionSet, mintClientId, submitProjectRequest,
  loadChat, loadChatDates, saveChat, saveSession, loadAllIdeas,
  loadTouches, loadRecentTouches, loadAllTouches, saveTouch, deleteTouch, loadCommitments, saveCommitments,
  loadPeriodTargets, savePeriodTargets,
  deleteTask, deleteScrum, deleteDeal, mergeDeals,
  saveDealPlan, setTemperature, loadScrumSessions, upsertScrumSession,
  saveRfqLink, setRequestOvertake, deleteCompany, removeFromRoster, setCapacity, loadClientLog, loadAllClientLogs,
  mintSopClientId, loadIntakeDrafts, upsertIntakeSession, deleteIntakeSession, sopMigrationPresent,
  loadRfqLinks, loadRequests, loadContacts, saveContact, deleteContact, schemaGaps,
} from "./lib/data";
import { createPortal } from "react-dom";
import { registerClient, registerDeal, registerPeek, registerStatus } from "./lib/register";
import { belongsToDeal, soleDealId, matchDeal, dealContact, contactLine, nextStepState, dealSignal, onDeal, onDealAny, dealPeople, detachChildren } from "./lib/scope";
import {
  activityActuals, addDays, ageDays, ageing, attainment, conversionRate, day, expectedClosures,
  funnel, growth, inRange, isOpen, isWon, leadAt, lostAt, lostDeals, perPerson, todayIST, undatedWins,
  periodOf, phaseOfDeal, pipelineValue, prevPeriod, stageConversion, targetFor,
  wonAt, wonValue,
} from "./lib/metrics";
import { searchBrain, brainContext, brainStatus, brainLearn, brainFolders, setBrainFolder } from "./lib/brain";
import { splitCriteria, criteriaFor, rfqRankOf, isForward, CRITERION_BY_ID } from "./lib/phases";
import { signInOrUp, signOut, currentAuthEmail, bootstrapFirstAdmin } from "./lib/auth";
import {
  askClaude, askWithDrive, fileToBlock, whyNotAttachable, contentText, stripToolLines,
  extractMarkedJSON, withTimeout, setMemoryText, memoryTextFrom, DRIVE_TOOL_PROMPT,
} from "./lib/ai";
import * as drive from "./lib/drive";
import { driveFolderName } from "./lib/drive";
import * as fireflies from "./lib/fireflies";
import * as meet from "./lib/meet";
import * as recordings from "./lib/recordings";
import * as adminUsers from "./lib/adminUsers";
import {
  STAGES, stageIdx, stageName, DEFAULT_GATES, KPI_METRICS,
  COMPANY_FIELDS, REQ_FIELDS, STALE_AMBER, STALE_RED,
  STAGE_GUIDE, guideFor, entryGatesFor,
} from "./data/stages";
import {
  INDUSTRIES, ORG_SIZES, industryCodeOf, LLD_QUESTIONS, ROLES, roleLabel,
} from "./data/taxonomy";
import { SCRUM_PLACEHOLDER, isoDay, dayFor, fallbackScrum } from "./data/scrum";
import logoLight from "./assets/elecbits-logo.png";
import logoDark from "./assets/elecbits-logo-dark.png";
import markLight from "./assets/elecbits-mark.png";
import markDark from "./assets/elecbits-mark-dark.png";

/* ============================================================
   ELECBITS SALES OS
   Elecbits ODM PMS look-and-feel: clean slate-on-white canvas,
   blue accent, IBM Plex Mono readouts, light nav rail.
   LED status language kept — red = alarm = fix now.
   ============================================================ */

/* Official Elecbits wordmark. The artwork already contains the word
   "Elecbits", so never pair it with a separate text label.
   Each form ships in two files because the icon half is pure black: the light
   file would disappear on dark surfaces, so CSS (index.css) swaps in the
   white-icon file under [data-theme="dark"].
   variant="full" is the 5.4:1 lockup; variant="mark" is the circuit glyph
   alone, for tight spots (the mobile rail) where the wordmark would be too
   small to read. Sized by height — width follows the artwork's ratio. */
function Logo({ height = 28, variant = "full", className = "" }) {
  const isMark = variant === "mark";
  const style = { height, width: "auto" };
  return (
    <>
      <img src={isMark ? markLight : logoLight} alt="Elecbits" style={style}
        className={cls("eb-logo-light flex-none", className)} />
      <img src={isMark ? markDark : logoDark} alt="" aria-hidden="true" style={style}
        className={cls("eb-logo-dark flex-none", className)} />
    </>
  );
}

/* ---------- storage & auth ----------
   Phase 0 cut-over: data lives in the relational sales.* + core.* schemas of
   eb-core-database-1 (see supabase/01–03 SQL), loaded and synced through
   src/lib/data.ts. Login is Supabase Auth — an admin puts a person's email on
   the roster; their first sign-in creates the account and a DB trigger links
   it to their core.people row. */

/* Attachment chips + the paste/attach plumbing, one line to wire in. */
function AttachChips({ atts, setAtts }) {
  if (!atts.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mb-2">
      {atts.map((a, i) => (
        <span key={i} className="inline-flex items-center gap-1.5 text-xs bg-slate-100 text-slate-700 rounded-full px-2.5 py-1">
          {a.type === "image" ? "🖼" : "📄"} {a._name}
          <button onClick={() => setAtts(atts.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500"><X size={11} /></button>
        </span>
      ))}
    </div>
  );
}

const fmtTime = (ts) => { try { return new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };

/* ── Task briefs: what to ask before the work, and after it ────────────────
   The AI writes these once, at Start. When it is unreachable the local bank
   below answers instead — same shape, no network, so the flow never stalls.
   Ordering matters: `produce` is tested first, so "prepare the deck for the
   meeting" needs a file while "ask for a meeting" does not.               */
// Naming a document is not producing one: "call them about the PO" creates
// nothing. A file is only expected when a producing VERB meets an artifact
// noun, or an artifact noun stands alone with no talking verb around it.
// Stems, so "update/updating/updated" all match — hence no trailing \b.
const PRODUCE_VERB = /\b(prepar|creat|draft|writ|mak|build|produc|issu|generat|compil|updat|revis|finalis|finaliz|put together|work out)/i;
const ARTIFACT_NOUN = /\b(quote|quotation|proposal|costing|lld|bom|report|deck|presentation|slides|mom|minutes|invoice|contract|nda|agreement|datasheet|drawing|schematic|spec|specification|sheet|document|draft)\b/i;
const TALK_KINDS = [
  ["visit", /\b(visit|site visit|factory|plant|onsite|on-site)\b/i],
  ["meeting", /\b(meeting|meet\b|catch ?up|appointment|schedule|book a|slot)\b/i],
  ["call", /\b(call|phone|ring|dial|speak to|talk to)\b/i],
  ["followup", /\b(follow[ -]?up|chase|remind|nudge|check in|revert|confirm)\b/i],
  ["send", /\b(send|share|mail|email|forward|submit|circulate)\b/i],
  ["price", /\b(price|pricing|negotiat|discount|rate)\b/i],
];
// A meeting that HAPPENED leaves minutes or a transcript; one that is merely
// being arranged leaves nothing.
const ATTENDED_RE = /\b(attend|had a|had the|did the|conduct|held|hosted|after the|debrief|wrap ?up|took place|went to)/i;
const MEETINGISH_RE = /\b(meeting|call|demo|review|discussion|presentation|session|visit)\b/i;
const classifyTask = (s) => {
  const talk = TALK_KINDS.find(([, re]) => re.test(s));
  if (PRODUCE_VERB.test(s) && ARTIFACT_NOUN.test(s)) return ["produce", "file"];
  if (ATTENDED_RE.test(s) && MEETINGISH_RE.test(s)) return ["attended", "link"];
  if (talk) return [talk[0], "none"];             // arranging/chasing leaves nothing
  if (ARTIFACT_NOUN.test(s)) return ["produce", "file"];
  return ["generic", "none"];
};
/* The offline bank, used when the AI is unreachable. TWO close questions
   each, matching what the prompt now asks for: the first carries the
   substance, the second carries what is owed next. Where three used to ask
   "who / what came of it / what next", the first two are folded together —
   nobody answers "who did you meet" without saying what happened. */
const QUESTION_BANK = {
  produce: { prep: ["What exactly are you producing, and who is it for?", "What numbers or inputs do you need before you start?", "Where will you save it when it's done?"],
             close: ["What did you produce, what is it called, and what are the key numbers in it?", "Who has it now, and what do they do next?"] },
  visit: { prep: ["What is the purpose of this visit?", "Who are you meeting, and what are you carrying?", "What must you walk out with?"],
           close: ["Who did you meet, what did you see, and what came out of it?", "What is the next step, and by when?"] },
  meeting: { prep: ["What is this meeting actually about?", "What agenda or material will you take in?", "What outcome do you want to walk out with?"],
             close: ["Did they agree to meet, on what date, and what did you tell them it is about?", "What did you commit to send before it, and by when?"] },
  call: { prep: ["What is the one thing you need out of this call?", "What will they push back on, and what's your answer?", "What do you need in front of you before you dial?"],
          close: ["Who did you speak to, what did they say, and what was agreed or refused?", "What is the next step, and by when?"] },
  followup: { prep: ["What are you chasing, and when did you last ask?", "What deadline will you put on it?", "What happens if they don't respond this time?"],
              close: ["What did they come back with, and has the thing you were chasing moved?", "What is the next step, and by when?"] },
  send: { prep: ["What exactly are you sending, and to whom?", "Does anyone need to approve it first?", "What do you want them to do after reading it?"],
          close: ["What did you send, to whom, and when did it go out?", "What response are you expecting, and by when?"] },
  price: { prep: ["What is your target number, and your walk-away?", "How will you justify it?", "What can you trade instead of a discount?"],
           close: ["What number was discussed, how did they react, and what did you concede or hold?", "What is the next step, and by when?"] },
  attended: { prep: ["What must you walk out of this with?", "Who from their side will be in the room?", "What will you show or take in?"],
              close: ["Who attended from both sides, what was agreed, and what was pushed back on?", "What is the next step, and by when?"] },
  generic: { prep: ["What does 'done' look like for this?", "What do you need before you can start?", "Who else is involved?"],
             close: ["What exactly did you do, and what was the outcome?", "What happens next, and by when?"] },
};
const EVIDENCE_WHAT = {
  file: "the document you produced",
  link: "the minutes (MoM) in the company folder, or a Fireflies / Meet / recording link",
};
// Finds the company a piece of text is about — "Sunrise Company" resolves to
// "Sunrise Retail Tech", an Eb- ID resolves too. Ambiguity yields nothing:
// two companies sharing a first word is not a match.
const GENERIC_WORD = /^(the|a|an|our|for|and|of|to|company|client|customer|ltd|limited|pvt|private|inc|llp|technologies|tech|solutions|industries|india)$/i;
function matchCompany(text, companies) {
  const hay = " " + String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() + " ";
  if (!hay.trim() || !companies || !companies.length) return null;
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  // 1. an ID mentioned outright
  const byId = companies.find((c) => (c.cid && hay.includes(" " + norm(c.cid) + " ")) || (c.legacyCid && hay.includes(" " + norm(c.legacyCid) + " ")));
  if (byId) return byId;
  // 2. the full name appears
  const byName = companies.filter((c) => norm(c.name) && hay.includes(" " + norm(c.name) + " "));
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) return byName.sort((a, b) => norm(b.name).length - norm(a.name).length)[0];
  // 3. a distinctive leading word ("Sunrise", "Greenline")
  const byWord = companies.filter((c) => {
    const w = norm(c.name).split(" ").filter((x) => x.length > 3 && !GENERIC_WORD.test(x))[0];
    return w && hay.includes(" " + w + " ");
  });
  return byWord.length === 1 ? byWord[0] : null;
}

const fallbackBrief = (t) => {
  const [kind, ev] = classifyTask((t.title || "") + " " + (t.details || ""));
  return { kind, evidence: { kind: ev, what: EVIDENCE_WHAT[ev] || "" },
           prep: QUESTION_BANK[kind].prep, close: QUESTION_BANK[kind].close,
           tip: "", source: "fallback", at: nowTS() };
};
const cleanBrief = (b) => {
  const arr = (x, cap) => (Array.isArray(x) ? x : []).map((q) => String(q || "").trim()).filter(Boolean).slice(0, cap);
  /* TWO CLOSE QUESTIONS, PLUS AT MOST ONE THE MODEL JUDGED WORTH ASKING.
     The cap is enforced here and not merely asked for: a prompt that says
     "two, or three when it earns its place" is obeyed most of the time, and
     the times it is not are the times somebody closing six tasks gets
     eighteen boxes. Three is the ceiling; the prompt is what makes the
     third one earned rather than simply the third one generated.
     The ORDER is load-bearing — close[1] is always "what is owed now", and
     TaskCloseFlow builds the follow-up task out of that answer by index. */
  const prep = arr(b && b.prep, 4), close = arr(b && b.close, 3);
  if (prep.length < 2 || close.length < 2) return null;
  const raw = (b && b.evidence && b.evidence.kind) || (b && b.artifact && b.artifact.required ? "file" : "none");
  const kind = ["file", "link", "none"].includes(raw) ? raw : "none";
  return { kind: String((b && b.kind) || "").slice(0, 40),
           evidence: { kind, what: String((b && b.evidence && b.evidence.what) || (b && b.artifact && b.artifact.what) || EVIDENCE_WHAT[kind] || "").slice(0, 140) },
           prep, close, tip: String((b && b.tip) || "").slice(0, 160), source: "ai", at: nowTS() };
};

const briefSystem = (t, comp, who) => [
  "You are the task coach on the Elecbits Sales OS. A salesperson has just pressed Start on a task. You do two jobs, both in one reply.",
  "",
  "THE TASK",
  "Title: " + t.title,
  "Details: " + (t.details || "(none)"),
  comp ? "Company: " + comp.name + (comp.industry ? " — " + comp.industry : "") : "Company: (not linked)",
  "Owner: " + (who ? who.name : "unknown") + " · due " + (t.due || "no date") + " · today is " + todayStr(),
  "",
  "JOB 1 — decide what EVIDENCE this task leaves behind, if any.",
  "  kind 'file'  — the work creates a document: a quote, proposal, LLD, BOM, costing sheet, report, deck, invoice, PO, contract, NDA, drawing, spec.",
  "  kind 'link'  — the work HAPPENS and is recorded elsewhere: a meeting or call that took place, a demo, a client review. Ask for the minutes (MoM) saved in the company's Drive folder, OR a link — a Fireflies transcript, a Google Meet recording, a calendar invite.",
  "  kind 'none'  — nothing is produced: asking for a meeting, scheduling, chasing, a reminder, a quick confirmation.",
  "The distinction that matters: ARRANGING a meeting leaves nothing ('none'); ATTENDING one leaves minutes or a transcript ('link').",
  "Forcing someone to type a file name for a task that produced no document is the single worst thing you can do here. When unsure between file and none, choose none.",
  "",
  "JOB 2 — write the questions, about THIS task, in the salesperson's own language.",
  "prep: 2 to 4 questions asked BEFORE the work, that make them think about what they are walking into. Specific to this task and this company — never generic process questions.",
  "",
  "close: TWO questions always, and a THIRD only when it earns its place. The order is fixed — question 1 is always WHAT HAPPENED and question 2 is always WHAT IS OWED NOW — because the form builds the next task out of answer 2.",
  "  Question 1 — WHAT HAPPENED. The substance: who was spoken to, what they said, what was agreed or refused, the number quoted, what was produced and what is in it. Fold the specifics into one question so nothing is lost.",
  "  Question 2 — WHAT IS OWED NOW. The next step and its date, or what is being waited on and from whom. If this task moved nothing, that is the answer and it should be sayable.",
  "  Question 3 — OPTIONAL, AND YOURS TO JUDGE. Add one only if there is something about THIS task that the first two genuinely do not reach, and that the business would regret not knowing. Good third questions are specific and uncomfortable: the price or margin actually discussed, the competitor named in the room, the objection nobody answered, the technical risk that could sink the build, the decision-maker who was absent, the commitment made that the team has not budgeted for, the reason a date slipped.",
  "  The test for question 3 is brutal: if a competent colleague reading answers 1 and 2 would already know it, DO NOT ASK IT. If it could be asked of any task of this type, DO NOT ASK IT — that is a process question, not an intelligent one. Most tasks get two questions. A routine chase, a scheduling call, a quick confirmation: two. A pricing conversation, a technical review, a negotiation, a first meeting with a new client, a slipped deadline, a lost deal: a third is usually worth it.",
  "  Never make question 3 a catch-all: 'anything else?', 'any other notes?', 'any blockers?' are all forbidden — they are the questions people answer 'no' to without reading.",
  "Each must be answerable in a sentence or two by the person who did the work, and unanswerable by someone who did not. That is the test of relevance: if it could be answered without having done the task, it is the wrong question.",
  "Name the client, the person or the document in the wording where you can — 'What did Shiv say about the LLD timeline?' beats 'What was the outcome?'.",
  "",
  "Worked example. Task: 'Ask the account owner for a meeting to discuss price.'",
  "  good prep: What is this meeting actually about? · What agenda will you take in? · What will you show or present? · What outcome do you want to walk out with?",
  "  good close (exactly two): Did they agree to meet, on what date, and what did you tell them it is about? · What did you commit to send before it, and by when?",
  "  good third, on a different task — 'Negotiate the FMS-200 price with Shiv': What number did you actually land on, and what did you give away to get it?",
  "  bad close: What file did you produce? · Where is it stored? · Anything else? — the first two are collected by the form, the third is the catch-all that is never read.",
  "Rules: one sentence each, plain English, no numbering, no jargon. A prep question stays under 14 words; a close question may run to 22. Never ask for a file name or a Drive path — the form collects those itself, and attachments are optional.",
  "",
  "Reply with ONLY this line and nothing else. \"close\" must hold TWO strings, or THREE when the third earns its place:",
  "BRIEF_JSON {\"kind\":\"two-word label, e.g. meeting request / quote / client meeting\",\"evidence\":{\"kind\":\"file|link|none\",\"what\":\"what to hand over, e.g. the MoM or a Fireflies transcript link\"},\"prep\":[\"...\"],\"close\":[\"...\",\"...\"],\"tip\":\"one blunt sentence of advice, or empty\"}",
].filter(Boolean).join("\n");

const verdictSystem = (t, comp, brief, qa, file, path, link, driveCheck) => [
  "You are the closure gate on the Elecbits Sales OS. Judge whether this task was really done. Be strict about substance and relaxed about paperwork.",
  "",
  "TASK: " + t.title + (t.details ? " — " + t.details : ""),
  comp ? "COMPANY: " + comp.name : "COMPANY: (not linked)",
  "SUPPORTING MATERIAL THIS TASK MIGHT LEAVE (always OPTIONAL): " + (brief.evidence.kind === "none" ? "none — it produces an outcome, not a document"
    : brief.evidence.kind === "file" ? "a document — " + (brief.evidence.what || "the file produced")
    : "the minutes or a recording — " + (brief.evidence.what || "MoM in the folder, or a transcript link")),
  "",
  "THEIR ANSWERS",
  qa.map((x, i) => "Q" + (i + 1) + ": " + x.q + "\nA" + (i + 1) + ": " + (String(x.a || "").trim() || "(blank)")).join("\n"),
  brief.evidence.kind !== "none"
    ? "OPTIONAL MATERIAL THEY ATTACHED — none of it is required, and \"(none)\" is a perfectly good answer\nFile: " + (file.trim() || "(none)") + "\nStored at: " + (path.trim() || "(none)") + "\nLink: " + (link.trim() || "(none)")
      + (driveCheck ? "\nDRIVE CHECK: " + driveCheck : "")
    : "",
  "",
  "HOW TO JUDGE",
  "PASS when the answers name real things — a person, a date, a number, a decision, a next step. A single specific line is a pass; length is not the test.",
  "FAIL when answers are blank, evasive, or could have been written without doing the work: 'done', 'ok', 'hello', 'yes', 'spoke to them', 'as discussed'.",
  "A THIRD QUESTION, WHERE ONE WAS ASKED, IS OPTIONAL. Only Q1 and Q2 are required. A blank or thin A3 is NEVER a reason to fail, never lowers the score, and must not be mentioned in your reasons. Read it when it is there, ignore it when it is not.",
  "ATTACHMENTS ARE OPTIONAL, ALWAYS AND FOR EVERY KIND OF TASK. NEVER fail a task, and never lower its score, because no MoM, recording, transcript, file or Drive link was given. A written outcome that names real things IS the record. Do not ask for paperwork, do not suggest attaching anything, and do not mention a missing attachment in your reasons.",
  "The ONE exception is a false claim: when a DRIVE CHECK line says NOT FOUND, the file they NAMED is not in the folder they named — say so plainly and fail. Naming a file that does not exist is different from attaching nothing. When it says FOUND, treat the artifact as real. When it says COULD NOT CHECK, the tool could not look — that is OUR failure, not theirs: ignore it completely and never mention it.",
  "Do not demand more rigour than the task deserves. A five-minute phone task closes on two short lines.",
  "reasons: at most two sentences, second person, blunt. If you fail it, name the ONE thing that would fix it.",
  "",
  "Reply with ONLY: VERDICT_JSON {\"pass\":true,\"score\":7,\"reasons\":\"...\"}",
].filter(Boolean).join("\n");

/* ---------- speech ---------- */

function useSpeech(onText) {
  const [on, setOn] = useState(false);
  const recRef = useRef(null);
  const cbRef = useRef(onText);
  cbRef.current = onText;
  const SR = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  const stop = () => { try { if (recRef.current) recRef.current.stop(); } catch (e) {} recRef.current = null; setOn(false); };
  const start = () => {
    if (!SR) return;
    try {
      const r = new SR();
      r.continuous = true; r.interimResults = false; r.lang = "en-IN";
      r.onresult = (e) => {
        let t = "";
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript;
        if (t.trim()) cbRef.current(t.trim());
      };
      r.onend = () => setOn(false);
      r.onerror = () => setOn(false);
      recRef.current = r; r.start(); setOn(true);
    } catch (e) { setOn(false); }
  };
  useEffect(() => () => stop(), []);
  return { supported: !!SR, on, toggle: () => (on ? stop() : start()) };
}

/* ---------- utils ---------- */

// Entity ids are uuids now — the relational schema's primary keys.
const uid = () => crypto.randomUUID();
const pad4 = (n) => String(n).padStart(4, "0");
function localISO(d = new Date()) {
  const t = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return t.toISOString().slice(0, 10);
}
const todayStr = () => localISO();
const monthKey = () => localISO().slice(0, 7);
const nowTS = () => new Date().toISOString();
/* Local wall-clock HH:MM — the time a note was written, as the writer saw it. */
const nowHM = () => new Date().toTimeString().slice(0, 5);
const tsDaysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();
const dateDaysAgo = (n) => localISO(new Date(Date.now() - n * 86400000));
const fmtINR = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
/* ─── ONE DEFINITION OF A TASK ─────────────────────────────────────────────
   Fourteen places built this row by hand, each repeating the same nine
   housekeeping fields, and they had already drifted: the ones raised from a
   company — the New task dialog, the company chat, the account plan, email
   intake — hard-coded `dealId: ""`. Harmless on a client with one project;
   on Schneider with six, belongsToDeal correctly attaches such a task to
   none of them, so it lives in My Tasks and appears in no deal room at all.

   Every creator now comes through here. A task that means to be
   company-wide still passes no dealId — the difference is that it is now a
   choice someone made rather than a default nobody saw.                  */
function makeTask(t) {
  return {
    id: t.id || uid(),
    companyId: t.companyId || "",
    dealId: t.dealId || "",          // "" = company-wide, on purpose
    assignee: t.assignee || "",
    author: t.author || "",
    title: String(t.title || "").trim(),
    details: t.details || "",
    due: t.due ? String(t.due).slice(0, 10) : "",
    status: t.status || "open",
    source: t.source || "manual",
    createdAt: t.createdAt || nowTS(),
    windowStart: "", windowEnd: "", work: {}, ai: {},
    escalated: false,
    branchedFrom: t.branchedFrom || "",
    ...(t.scrumNoteId ? { scrumNoteId: t.scrumNoteId } : {}),
  };
}

/* A deal is worth nothing or something; it is never worth less than
   nothing. Negatives only ever arrive by accident — a number input takes a
   stray ↓ or a scroll and turns blank into -1 — and one of them poisons
   every pipeline total it is summed into. Clamped at every write. */
const dealValue = (v) => Math.max(0, Number(v) || 0);

const fmtINRc = (n) => {
  const v = Number(n || 0);
  if (v >= 10000000) return "₹" + (v / 10000000).toFixed(1).replace(/\.0$/, "") + "Cr";
  if (v >= 100000) return "₹" + (v / 100000).toFixed(1).replace(/\.0$/, "") + "L";
  if (v >= 1000) return "₹" + (v / 1000).toFixed(0) + "k";
  return "₹" + v;
};
function fmtDate(iso) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }); } catch (e) { return iso; }
}
function daysBetween(aISO, bISO) {
  try { return Math.max(0, Math.floor((new Date(bISO) - new Date(aISO)) / 86400000)); } catch (e) { return 0; }
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));

function nextSeq(items, field, prefix) {
  let mx = 0;
  items.forEach((it) => {
    const m = String(it[field] || "").match(/(\d+)$/);
    if (m) mx = Math.max(mx, parseInt(m[1], 10));
  });
  return prefix + pad4(mx + 1);
}

/* ── SOP v2.0 IDs (EbSOP_ProjectCreationandIDCreation_v2.0) ──────────────
   Client: EB-C-YY-nnnn — an independent family serial, reset each January,
   minted through sales.next_sop_id() and floored at the master register so
   the sheet stays the ID authority. Deal: the FULL parent + one suffix,
   EB-C-YY-nnnn-Dss — derived, never a fresh serial. Companies that predate
   the SOP keep their legacy IDs (Law: legacy IDs are recorded, never
   reused) and their deals keep the legacy EB-D- series. */
const SOP_CID_RE = /^EB-C-\d{2}-\d{4}$/;

function sopDealCode(company, deals) {
  const cid = String(company?.cid || "");
  if (!SOP_CID_RE.test(cid)) return nextSeq(deals, "did", "EB-D-");
  let mx = 0;
  deals.forEach((d) => {
    if (d.companyId !== company.id) return;
    const m = String(d.did || "").match(/-D(\d+)$/);
    if (m && String(d.did).startsWith(cid)) mx = Math.max(mx, parseInt(m[1], 10));
  });
  return cid + "-D" + String(mx + 1).padStart(2, "0");
}

/* The full mint: peek the register's max serial, then mint above it. A null
   peek means the sheet EXISTS but could not be read right now — minting
   blind there could issue a serial the register already gave another tool,
   so refuse and let the caller retry. Only a deployment with no register
   configured at all mints from the local counter alone. */
async function mintSopId(orgId, sizeCode) {
  const floor = await registerPeek("EB-C");
  if (floor == null) {
    // Mint from the local counter alone ONLY when the deployment positively
    // reports "no register configured". Errors and 401s are unknowns — and
    // minting on an unknown is how two tools issue the same serial.
    const st = await registerStatus();
    if (st && st.connected === false && !st.error) return mintSopClientId(orgId, 0, sizeCode || undefined);
    return null;
  }
  return mintSopClientId(orgId, floor, sizeCode || undefined);
}

/* "Once deal is created, the deal folder and information inside is created"
   — the information: a brief seeded from everything the record knows. */
function dealBriefText(company, deal, ownerName) {
  return [
    "# " + deal.did + " — " + company.name + (dealProduct(deal) ? " · " + dealProduct(deal) : ""),
    "",
    "Client ID: " + (company.cid || "—"),
    "Deal ID: " + deal.did,
    dealProduct(deal) ? "What it's for: " + dealProduct(deal) : "",
    "Opened: " + String(deal.createdAt || "").slice(0, 10) + " · Owner: " + (ownerName || "—"),
    "Estimated value: ₹" + (deal.value || 0),
    "",
    "## The client",
    "Industry: " + (company.industry || "—") + " · Size: " + (company.orgSize || "—") + " · City: " + (company.city || "—"),
    "Contact: " + (company.contactPerson || "—") + (company.designation ? " (" + company.designation + ")" : "") +
      (company.email ? " · " + company.email : "") + (company.phone ? " · " + company.phone : ""),
    company.website ? "Website: " + company.website : "",
    company.whatTheyDo ? "What they do: " + company.whatTheyDo : "",
    company.source ? "Source: " + company.source : "",
    "",
    "_Created by the Elecbits Sales OS. The live record is the deal room; this brief is the Drive copy._",
  ].filter((l) => l !== null).join("\n");
}

/* Deal paperwork, XoR-style and fire-and-forget: the Deals-tab register row
   first, then the deal folder inside the client folder with the brief
   inside, then the folder link back into the row. Never blocks the save.
   The caller gets ALL activity notes in ONE `onNote(notes)` call — one call,
   one state update, so no note overwrites another. The company's cid rides
   along whatever its vintage: a legacy id still names the client folder and
   still belongs in the register's Client ID column ("recorded, never
   reused"). */
function fileDealFootprint(company, deal, ownerName, onNote, skipFolder) {
  registerDeal({
    dealId: deal.did, clientId: company.cid || "",
    clientName: company.name,
    // The register's Deal Name column earns its keep when a client has
    // several: "Schneider Electric — EB-D-0008" twice tells nobody anything.
    dealName: company.name + " — " + (dealProduct(deal) || deal.did),
    status: "Open", value: deal.value || 0, currency: "INR", owner: ownerName || "",
    dateOpened: String(deal.createdAt || nowTS()).slice(0, 10),
    notes: "Opened from the Sales OS",
    brief: dealBriefText(company, deal, ownerName),
    skipFolder: !!skipFolder,
  }).then((r) => {
    if (!onNote || !r) return;
    const notes = [];
    if (r.error) notes.push("Deal filing failed (will need a retry): " + r.error);
    if (r.registered) notes.push("Master register: deal row added for " + deal.did + ".");
    if (r.folderLink) notes.push("Deal folder created: " + deal.did + (r.registered ? " (link filed in the register)" : ""));
    (r.warnings || []).forEach((w) => notes.push("Deal filing warning: " + w));
    if (notes.length) onNote(notes);
  }).catch(() => {});
}

function completeness(c) {
  const filled = REQ_FIELDS.filter((f) => String(c[f.k] || "").trim() !== "").length;
  return Math.round((filled / REQ_FIELDS.length) * 100);
}
function missingFields(c) {
  return REQ_FIELDS.filter((f) => String(c[f.k] || "").trim() === "").map((f) => f.label);
}

function dealStaleDays(deal) {
  const last = deal.history && deal.history.length ? deal.history[deal.history.length - 1].at : deal.createdAt;
  return daysBetween(last, nowTS());
}

function healthColor(h) { return h == null ? "slate" : h >= 85 ? "green" : h >= 60 ? "amber" : "red"; }
function ledClass(color) {
  return {
    green: "bg-green-500",
    amber: "bg-amber-500",
    red: "bg-red-600",
    slate: "bg-slate-400",
    blue: "bg-blue-500",
  }[color] || "bg-slate-400";
}

/* actuals for one user id (own activity only) */
/* ─── WHY THREE OF THESE METRICS USED TO BE PERMANENTLY ZERO ───────────────
   Meetings held, RFQs raised and Quotes sent counted STAGE MOVES into
   first_meeting / physical_meeting / rfq / quote_lld. No line of this
   codebase has ever written those values. Every write to deals.stage is
   "lead" (four creation sites) or "po" (two Closed-Won sites); the only
   generic stage mover, applyMove, is reachable only with to: "lost", which
   leaves stage untouched. So the three counters read 0 for every salesperson
   on every day — which also dragged kpiPace down and fired the "behind
   target" alarm at < 0.6 against targets that could not be met.

   They now count the acts themselves, from records the team genuinely
   creates:

     meetings  org_activities rows of kind meeting or visit, dated by
               occurred_at (when it happened, not when it was typed).
     rfqs      rfq_links raised — the client-facing requirement link.
     quotes    those rfq_links whose `offer` includes an entry of kind
               "quote", i.e. we put a price in front of the client.

   A link that both gathers a requirement and carries a quote counts once in
   each. That is two different acts recorded on one row, not double counting:
   these are counts of activity, never sums of money.

   Attribution stays as it was — the person who DID the thing (author_id,
   created_by, h.by), not the deal owner — so the change is to the source of
   each number, not to whose column it lands in. POs and revenue are
   untouched: they already counted a real event.                           */
function actualsForId(userId, companies, deals, mk, touches, rfqLinks) {
  const inM = (iso) => iso && iso.slice(0, 7) === mk;
  const myCompanies = companies.filter((c) => c.accountOwner === userId);
  const a = { companies: 0, meetings: 0, rfqs: 0, quotes: 0, pos: 0, revenue: 0, completeness: 0 };
  a.companies = companies.filter((c) => c.createdBy === userId && inM(c.createdAt)).length;
  deals.forEach((d) => {
    (d.history || []).forEach((h) => {
      if (h.by !== userId || !inM(h.at)) return;
      if (h.to === "po") { a.pos++; a.revenue += Number(d.value || 0); }
    });
  });
  Object.assign(a, activityActuals(userId, touches, rfqLinks, mk));
  a.completeness = myCompanies.length
    ? Math.round(myCompanies.reduce((s, c) => s + completeness(c), 0) / myCompanies.length)
    : 0;
  return a;
}

function teamOf(user, users) {
  if (!user) return [];
  if (user.role === "admin") return users.filter((u) => u.role === "agent" || u.role === "dept_head");
  if (user.role === "dept_head") return users.filter((u) => u.role === "agent" && u.dept === user.dept && u.active !== false);
  return [];
}

/* aggregated actuals: dept head = sum of own + team agents */
function actualsForUser(user, users, companies, deals, mk, touches, rfqLinks) {
  if (!user) return null;
  if (user.role === "dept_head") {
    const ids = [user.id, ...teamOf(user, users).map((u) => u.id)];
    const list = ids.map((id) => actualsForId(id, companies, deals, mk, touches, rfqLinks));
    const sum = { companies: 0, meetings: 0, rfqs: 0, quotes: 0, pos: 0, revenue: 0, completeness: 0 };
    list.forEach((a) => KPI_METRICS.forEach((m) => { sum[m.key] += a[m.key]; }));
    const owned = companies.filter((c) => ids.includes(c.accountOwner));
    sum.completeness = owned.length ? Math.round(owned.reduce((s, c) => s + completeness(c), 0) / owned.length) : 0;
    return sum;
  }
  return actualsForId(user.id, companies, deals, mk, touches, rfqLinks);
}

function kpiPace(user, users, companies, deals, kpis, touches, rfqLinks) {
  const t = kpis[user.id];
  if (!t) return null;
  const mk = monthKey();
  const a = actualsForUser(user, users, companies, deals, mk, touches, rfqLinks);
  const now = new Date();
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const frac = Math.max(0.05, now.getDate() / dim);
  const ratios = [];
  KPI_METRICS.forEach((m) => {
    const target = Number(t[m.key] || 0);
    if (target <= 0) return;
    const expected = m.pace ? target * frac : target;
    ratios.push(clamp01(a[m.key] / Math.max(0.0001, expected)));
  });
  if (!ratios.length) return null;
  return ratios.reduce((s, x) => s + x, 0) / ratios.length;
}

function trainingScore(userId, trainings) {
  const mine = trainings.filter((t) => t.assignedTo === userId);
  if (!mine.length) return { score: 1, overdue: [] };
  const done = mine.filter((t) => t.status === "done").length;
  const overdue = mine.filter((t) => t.status !== "done" && t.due && t.due < todayStr());
  return { score: done / mine.length, overdue };
}

function disciplineScore(userId, worklogs) {
  const expected = [];
  for (let i = 1; i <= 7; i++) {
    const d = new Date(Date.now() - i * 86400000);
    if (d.getDay() !== 0) expected.push(localISO(d)); // skip Sundays
  }
  const take = expected.slice(0, 6);
  if (!take.length) return { score: 1, missed: [] };
  const logged = take.filter((day) => worklogs.some((w) => w.userId === userId && w.date === day));
  const missed = take.filter((day) => !worklogs.some((w) => w.userId === userId && w.date === day));
  return { score: logged.length / take.length, missed };
}

function healthOf(user, data) {
  if (!user || user.role === "admin" || user.role === "finance") return null;
  const { users, companies, deals, kpis, trainings, worklogs, touches, rfq } = data;
  const k = kpiPace(user, users, companies, deals, kpis, touches, rfq);
  const t = trainingScore(user.id, trainings).score;
  const d = disciplineScore(user.id, worklogs).score;
  const kk = k == null ? 0.7 : k; // no targets set yet: neutral-ish
  return Math.round((kk * 0.5 + t * 0.25 + d * 0.25) * 100);
}

function fixNowItems(user, data) {
  if (!user) return [];
  const { users, companies, deals, kpis, trainings, worklogs, touches, rfq } = data;
  const items = [];
  const scopeIds = user.role === "dept_head" ? [user.id, ...teamOf(user, users).map((u) => u.id)] : [user.id];
  companies.filter((c) => scopeIds.includes(c.accountOwner) && completeness(c) < 70).forEach((c) => {
    items.push({ type: "company", tab: "companies", id: c.id, label: c.name + " — data " + completeness(c) + "% complete. Fill: " + missingFields(c).slice(0, 3).join(", ") + (missingFields(c).length > 3 ? "…" : "") });
  });
  deals.filter((d) => !d.lost && d.stage !== "po" && scopeIds.includes(d.ownerId) && dealStaleDays(d) >= STALE_RED).forEach((d) => {
    const c = companies.find((x) => x.id === d.companyId);
    items.push({ type: "deal", tab: "pipeline", id: d.id, label: (c ? c.name : d.did) + " — " + dealStaleDays(d) + " days stuck in " + stageName(d.stage) });
  });
  const y = new Date(Date.now() - 86400000);
  if (y.getDay() !== 0 && user.role === "agent") {
    const yd = localISO(y);
    if (!worklogs.some((w) => w.userId === user.id && w.date === yd)) items.push({ type: "log", tab: "performance", label: "Yesterday's work update is missing. Log it." });
  }
  trainingScore(user.id, trainings).overdue.forEach((t) => items.push({ type: "training", tab: "performance", label: "Training overdue: " + t.title + " (due " + fmtDate(t.due) + ")" }));
  if (user.role !== "admin" && user.role !== "finance") {
    const t = kpis[user.id];
    if (t) {
      const mk = monthKey();
      const a = actualsForUser(user, users, companies, deals, mk, touches, rfq);
      const now = new Date();
      const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      const frac = Math.max(0.05, now.getDate() / dim);
      KPI_METRICS.forEach((m) => {
        const target = Number(t[m.key] || 0);
        if (target <= 0) return;
        const expected = m.pace ? target * frac : target;
        if (a[m.key] / Math.max(0.0001, expected) < 0.6) {
          items.push({ type: "kpi", tab: "performance", label: m.label + " at " + (m.money ? fmtINRc(a[m.key]) : a[m.key] + (m.pct ? "%" : "")) + " vs pace target " + (m.money ? fmtINRc(Math.round(expected)) : Math.round(expected) + (m.pct ? "%" : "")) });
        }
      });
    }
  }
  if (user.role === "dept_head") {
    teamOf(user, users).forEach((ag) => {
      const h = healthOf(ag, data);
      if (h != null && h < 60) items.push({ type: "agent", tab: "performance", label: ag.name + " is RED at " + h + "% health — review today." });
    });
  }
  return items;
}

/* ---------- tiny UI atoms ---------- */

function cls(...a) { return a.filter(Boolean).join(" "); }

function Dot({ color, pulse }) {
  return <span className={cls("inline-block w-2 h-2 rounded-full flex-none", ledClass(color), pulse && "animate-pulse")} />;
}

function Btn({ children, onClick, kind = "ghost", size = "md", disabled, className, title }) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes = { sm: "text-xs px-2 py-1", md: "text-sm px-3 py-1.5", lg: "text-sm px-4 py-2" };
  const kinds = {
    primary: "bg-blue-600 text-white hover:bg-blue-700",
    dark: "bg-slate-900 text-white hover:bg-slate-700",
    danger: "bg-red-600 text-white hover:bg-red-700",
    ghost: "bg-white border border-slate-300 text-slate-700 hover:bg-slate-100",
    subtle: "bg-slate-100 text-slate-700 hover:bg-slate-200",
    success: "bg-green-600 text-white hover:bg-green-700",
  };
  return <button title={title} disabled={disabled} onClick={onClick} className={cls(base, sizes[size], kinds[kind], className)}>{children}</button>;
}

function Chip({ children, color = "slate", className }) {
  const map = {
    slate: "bg-slate-100 text-slate-600",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-green-50 text-green-700",
    blue: "bg-blue-50 text-blue-700",
    purple: "bg-purple-50 text-purple-700",
  };
  return <span className={cls("inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap", map[color], className)}>{children}</span>;
}

function Bar({ pct, color = "blue", className }) {
  const c = { blue: "bg-blue-500", green: "bg-green-500", amber: "bg-amber-500", red: "bg-red-600", slate: "bg-slate-400" }[color];
  return (
    <div className={cls("h-1.5 w-full rounded-full bg-slate-200 overflow-hidden", className)}>
      <div className={cls("h-full rounded-full transition-all", c)} style={{ width: Math.max(2, Math.min(100, pct)) + "%" }} />
    </div>
  );
}

function Modal({ title, onClose, children, wide, footer }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 overflow-y-auto" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className={cls("bg-white rounded-xl border border-slate-200 shadow-xl w-full my-8", wide ? "max-w-3xl" : "max-w-lg")}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"><X size={18} /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

/* `hint` and `req` are genuinely optional — defaulting them here rather than
   leaving them in the destructure means callers that pass neither, or only
   one, are not type errors. */
function Field({ label, children, hint = "", req = false }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-600 mb-1">{label}{req && <span className="text-red-600"> *</span>}</span>
      {children}
      {hint && <span className="block text-xs text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}

const inputCls = "w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500";
// A width utility passed by the caller must actually win: the base style's
// w-full is dropped whenever the caller sets its own w-*.
const inputBase = (extra) => /(^|\s)w-/.test(extra || "") ? inputCls.replace("w-full ", "") : inputCls;
function Input(props) { return <input {...props} className={cls(inputBase(props.className), props.className)} />; }
function TA(props) { return <textarea {...props} className={cls(inputBase(props.className), "min-h-16", props.className)} />; }
function Sel(props) { return <select {...props} className={cls(inputBase(props.className), props.className)} />; }

function Avatar({ name, size = "md" }) {
  const initials = (name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const s = size === "sm" ? "w-6 h-6 text-xs" : "w-8 h-8 text-xs";
  return <span className={cls("inline-flex items-center justify-center rounded-full bg-slate-900 text-slate-100 font-mono flex-none", s)}>{initials}</span>;
}

function Empty({ icon: Icon, title, sub, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 border border-dashed border-slate-300 rounded-lg bg-white">
      <Icon size={28} className="text-slate-300 mb-3" />
      <p className="font-medium text-slate-700">{title}</p>
      {sub && <p className="text-sm text-slate-500 mt-1 max-w-sm">{sub}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function SectionTitle({ children, right }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">{children}</h2>
      {right}
    </div>
  );
}

/* ============================================================
   ROOT APP
   ============================================================ */

export default function App() {
  const [loading, setLoading] = useState(true);
  const [saveErr, setSaveErr] = useState(false);
  // Columns the database does not have yet. Filled by the data layer when a
  // save falls back to dropping them; polled because that happens inside a
  // sync nothing here awaits.
  const [gaps, setGaps] = useState([]);
  useEffect(() => {
    const t = setInterval(() => {
      if (schemaGaps.size && gaps.length !== schemaGaps.size) setGaps([...schemaGaps]);
    }, 3000);
    return () => clearInterval(t);
  }, [gaps.length]);
  const [tab, setTab] = useState("pipeline");

  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [deals, setDeals] = useState([]);
  const [kpis, setKpis] = useState({});
  const [trainings, setTrainings] = useState([]);
  const [worklogs, setWorklogs] = useState([]);
  const [knowledge, setKnowledge] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [gates, setGates] = useState({});
  const [scrums, setScrums] = useState([]);
  const [memory, setMemory] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [llds, setLlds] = useState([]);
  const [questionSets, setQuestionSets] = useState({});
  const [requests, setRequests] = useState([]);
  const [rfq, setRfq] = useState([]);
  /* The client touch log, as rows. Already fetched by loadWorkspace and
     previously discarded — see the note on `touches` there. Read-only here:
     touches are written per-company through saveTouch, never as a whole
     array, so there is deliberately no saveTouches. */
  const [touches, setTouches] = useState([]);
  /* A2. The touch log feeds the Performance module's "Meetings held", so it
     cannot be a sign-in snapshot. Anything that WRITES a touch calls this —
     not anything that merely opens a screen: it is a full-table read, and
     hanging it off a tab open meant re-fetching the whole activity log every
     time somebody clicked through a company.

     The sequence guard is not theoretical. Log a touch and immediately log a
     second: two fetches are in flight, and if the first lands last it
     reinstates a list without the second touch in it — the row disappears
     from the KPI until the next reload. Only the newest response may win. */
  const touchSeq = useRef(0);
  const refreshTouches = useCallback(async () => {
    const mine = ++touchSeq.current;
    try {
      const fresh = await loadAllTouches();
      if (mine === touchSeq.current) setTouches(fresh);
    } catch (e) { /* keep what we have */ }
  }, []);
  const [corePeople, setCorePeople] = useState([]);
  const [contacts, setContacts] = useState([]);   // core.contacts — a client's people

  // Theme: default light; persisted per browser and applied to <html>.
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("sales:theme") === "dark" ? "dark" : "light"; } catch (e) { return "light"; }
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
    try { localStorage.setItem("sales:theme", theme); } catch (e) { /* ignore */ }
  }, [theme]);
  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  // Auth: Supabase session drives everything. authReady guards the first
  // paint; authEmail resolves the roster row (me) once the workspace loads.
  const [authReady, setAuthReady] = useState(false);
  const [authEmail, setAuthEmail] = useState(null);

  const [focusCompanyId, setFocusCompanyId] = useState(null);
  /* Which client My Tasks should open filtered to, when something sent you
     there. The Deal Room's "update in My Tasks" lands you on that deal's
     client rather than on the whole backlog — the point of the button is
     to reach one task quickly, and an unfiltered list of fifty is not that. */
  const [focusTaskCompanyId, setFocusTaskCompanyId] = useState("");
  const openTasksFor = (companyId) => { setFocusTaskCompanyId(companyId || ""); setTab("tasks"); };

  /* DEEP LINK FROM A MAIL. The daily digest names a project and then
     leaves you to find it — six Schneider deals in, that is a real cost.
     #deal/<id> opens the pipeline with that deal room already up.

     Read once into state rather than watched: the hash is a starting
     instruction, not a source of truth. Clearing it after means a refresh
     does not reopen a room you deliberately closed, and hashchange is
     still honoured so a second link from the same mail works without a
     reload. */
  const dealFromHash = () => {
    if (typeof window === "undefined") return null;
    const m = window.location.hash.match(/^#deal\/([0-9a-fA-F-]{10,})/);
    return m ? m[1] : null;
  };
  const [openDealId, setOpenDealId] = useState(dealFromHash);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onHash = () => { const d = dealFromHash(); if (d) { setTab("pipeline"); setOpenDealId(d); } };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // The room takes it from here; leaving it in the address bar would
  // reopen it on every refresh.
  const clearOpenDeal = () => {
    setOpenDealId(null);
    if (typeof window !== "undefined" && window.location.hash.startsWith("#deal/")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  };

  useEffect(() => {
    let alive = true;
    currentAuthEmail().then((email) => {
      if (!alive) return;
      setAuthEmail(email); setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      setAuthEmail(session?.user?.email?.toLowerCase() || null);
      setAuthReady(true);
    });
    return () => { alive = false; sub?.subscription?.unsubscribe(); };
  }, []);

  // Load the workspace from the relational schema once authenticated. On a
  // brand-new database the first signed-in person becomes admin (RPC), then
  // the load runs again.
  useEffect(() => {
    if (!authReady) return;
    if (!authEmail) { setLoading(false); return; }
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        let ws = await loadWorkspace();
        if (ws.users.length === 0) {
          await bootstrapFirstAdmin();
          ws = await loadWorkspace();
        }
        if (!alive) return;
        setUsers(ws.users); setCompanies(ws.companies); setDeals(ws.deals); setKpis(ws.kpis);
        setTrainings(ws.trainings); setWorklogs(ws.worklogs); setKnowledge(ws.knowledge);
        setExpenses(ws.expenses); setGates(ws.gates); setScrums(ws.scrums); setMemory(ws.memory);
        setTasks(ws.tasks || []); setLlds(ws.llds || []);
        setQuestionSets(ws.questionSets || {}); setRequests(ws.requests || []);
        setRfq(ws.rfq || []);
        setTouches(ws.touches || []);
        setCorePeople(ws.corePeople || []);
        setContacts(ws.contacts || []);
        setMemoryText(memoryTextFrom(ws.memory || []));
      } catch (e) { console.error("loadWorkspace failed", e); }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [authReady, authEmail]);

  // The client fills the RFQ in THEIR browser, so nothing pushes their
  // progress here — this is the app asking again. Every minute while the tab
  // is visible, and immediately whenever it regains focus (the salesperson
  // comes back from WhatsApp to see whether the form moved). Quiet: a failed
  // poll leaves the last known state alone rather than blanking the list.
  const [rfqCheckedAt, setRfqCheckedAt] = useState("");
  const [rfqNews, setRfqNews] = useState(null);   // {text} — a client just moved
  const rfqRef = useRef([]);
  const orgNameRef = useRef(new Map());
  const refreshRfq = useCallback(async () => {
    // Requests ride along: the form's last stage files a sanctioning
    // application from the client's browser, and a chip on the link is not
    // the same as the application appearing on the company page.
    const [fresh, reqs] = await Promise.all([loadRfqLinks(), loadRequests()]);
    if (fresh) {
      // A silent update is a missed update: the salesperson is usually on
      // some other tab when the client finally fills the form. Announce the
      // two moments worth interrupting for.
      const was = new Map(rfqRef.current.map((l) => [l.id, l]));
      const moved = fresh.filter((l) => {
        const b = was.get(l.id);
        if (!b) return false;                       // brand-new link: not news
        const sanctioned = !!(l.response || {})._sanction && !(b.response || {})._sanction;
        return sanctioned || (l.status === "submitted" && b.status !== "submitted");
      });
      if (moved.length) {
        const who = orgNameRef.current.get(moved[0].companyId) || "A client";
        const sanctioned = !!(moved[0].response || {})._sanction;
        setRfqNews({ text: moved.length > 1
          ? moved.length + " RFQ links just came back from clients."
          : who + (sanctioned ? " applied for project sanctioning." : " just submitted their RFQ.") });
      }
      rfqRef.current = fresh;
      setRfq(fresh); setRfqCheckedAt(nowTS());
    }
    if (reqs) setRequests(reqs);
    return fresh;
  }, []);
  useEffect(() => { rfqRef.current = rfq; }, [rfq]);
  useEffect(() => { orgNameRef.current = new Map(companies.map((c) => [c.id, c.name])); }, [companies]);
  useEffect(() => {
    if (!authEmail || loading) return;
    let alive = true;
    const tick = () => { if (alive && document.visibilityState === "visible") refreshRfq(); };
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    const id = setInterval(tick, 60000);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false; clearInterval(id);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authEmail, loading, refreshRfq]);

  // Save wrappers: state updates immediately; the sync persists to the
  // relational schema and flags the toast on failure.
  const flag = (p) => { p.then((okd) => { if (!okd) setSaveErr(true); }); };
  const saveUsers = (v) => { setUsers(v); flag(syncUsers(v)); };
  // saveCompanies accepts an updater function too: a callback that fires
  // seconds after render (Drive/register paperwork landing) must build its
  // list from CURRENT state, or it reverts every edit made in the interim
  // and re-syncs the stale rows over the database.
  const saveCompanies = (v) => {
    if (typeof v === "function") {
      setCompanies((prev) => {
        const next = v(prev);
        queueMicrotask(() => flag(syncCompanies(next)));
        return next;
      });
    } else { setCompanies(v); flag(syncCompanies(v)); }
  };
  const saveDeals = (v) => { setDeals(v); flag(syncDeals(v)); };
  const saveKpis = (v) => { setKpis(v); flag(syncKpis(v)); };
  const saveTrainings = (v) => { setTrainings(v); flag(syncTrainings(v)); };
  const saveWorklogs = (v) => { setWorklogs(v); flag(syncWorklogs(v)); };
  const saveKnowledge = (v) => { setKnowledge(v); flag(syncKnowledge(v)); };
  const saveExpenses = (v) => { setExpenses(v); flag(syncExpenses(v)); };
  const saveGates = (v) => { setGates(v); flag(syncGates(v)); };
  const saveScrums = (v) => { setScrums(v); flag(syncScrums(v)); };
  const saveMemory = (v) => { setMemory(v); setMemoryText(memoryTextFrom(v)); flag(syncMemory(v)); };
  const saveTasks = (v) => { setTasks(v); flag(syncTasks(v)); };
  const saveLlds = (v) => { setLlds(v); flag(syncLlds(v)); };
  const saveQuestionSet = (key, title, questions) => {
    setQuestionSets({ ...questionSets, [key]: { title, questions } });
    flag(syncQuestionSet(key, title, questions));
  };

  const me = (authEmail && users.find((u) => (u.email || "").toLowerCase() === authEmail && u.active !== false)) || null;
  const data = { users, companies, deals, kpis, trainings, worklogs, knowledge, expenses, gates, scrums, memory, tasks, llds, questionSets, requests, rfq, setRfq, touches, refreshTouches, refreshRfq, rfqCheckedAt, corePeople, contacts, setContacts };
  /* A3. healthOf and fixNowItems read `touches` and `rfq` now. `rfq` is
     replaced every 60s by refreshRfq and `touches` whenever one is logged,
     neither of which touches any of the original seven — so without these two
     deps the sidebar health badge and the Fix Now list served numbers that
     Performance > KPI, which recomputes inline, had already corrected. The two
     disagreed on the same screen. */
  const myHealth = useMemo(() => healthOf(me, data), [me, users, companies, deals, kpis, trainings, worklogs, touches, rfq]);
  const fixNow = useMemo(() => (me ? fixNowItems(me, data) : []), [me, users, companies, deals, kpis, trainings, worklogs, touches, rfq]);

  const logout = () => { signOut(); };

  // The public RFQ page: a client with a link needs no login and no app.
  const rfqToken = typeof window !== "undefined" && window.location.hash.startsWith("#rfq/")
    ? window.location.hash.slice(5).split(/[?&]/)[0] : "";
  if (rfqToken) return <RfqPublicPage token={rfqToken} />;

  if (!authReady) return <Splash />;
  if (!authEmail) return <Login />;
  if (loading) return <Splash />;
  if (!me) return <NoProfile email={authEmail} onLogout={logout} />;

  const goFix = (item) => { setTab(item.tab); if (item.type === "company") setFocusCompanyId(item.id); };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Clicking My Tasks in the nav means the whole list. Only arriving
          from a deal room carries that deal's client with it, so a
          deliberate nav click drops the filter rather than leaving someone
          staring at one client's tasks wondering where the rest went. */}
      <Sidebar me={me} tab={tab} onLogout={logout}
        setTab={(k) => { setFocusTaskCompanyId(""); setTab(k); }} />
      <div className="flex-1 min-w-0 flex flex-col">
        <Topbar me={me} health={myHealth} onAlarmClick={() => setTab("performance")} theme={theme} onToggleTheme={toggleTheme} />
        {fixNow.length > 0 && (
          <div className="bg-red-50 border-b border-red-200 px-4 md:px-6 py-2">
            <div className="flex items-start gap-2">
              <AlertTriangle size={16} className="text-red-600 mt-0.5 flex-none" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-red-700 uppercase tracking-wide">Fix this now — {fixNow.length} item{fixNow.length > 1 ? "s" : ""}</p>
                <ul className="mt-1 space-y-0.5">
                  {fixNow.slice(0, 3).map((it, i) => (
                    <li key={i}>
                      <button onClick={() => goFix(it)} className="text-sm text-red-800 hover:underline text-left">{it.label}</button>
                    </li>
                  ))}
                </ul>
                {fixNow.length > 3 && (
                  <button onClick={() => setTab("performance")} className="text-xs text-red-700 font-medium hover:underline mt-1">+{fixNow.length - 3} more in Performance</button>
                )}
              </div>
            </div>
          </div>
        )}
        <main key={tab} className="flex-1 min-w-0 p-4 md:p-6 overflow-x-hidden fade">
          {tab === "dashboard" && <DashboardView me={me} data={data} openCompany={(id) => { setTab("companies"); setFocusCompanyId(id); }} openDeal={(id) => { setTab("pipeline"); setOpenDealId(id); }} openTasks={openTasksFor} />}
          {tab === "companies" && <CompaniesView me={me} data={data} saveCompanies={saveCompanies} saveDeals={saveDeals} saveTasks={saveTasks} focusCompanyId={focusCompanyId} setFocusCompanyId={setFocusCompanyId} setTab={setTab} />}
          {tab === "pipeline" && <PipelineView me={me} data={data} saveDeals={saveDeals} saveCompanies={saveCompanies} saveTasks={saveTasks} openDealId={openDealId} clearOpenDeal={clearOpenDeal} openTasks={openTasksFor} openCompany={(id) => { setTab("companies"); setFocusCompanyId(id); }} />}
          {tab === "tasks" && <MyTasksView me={me} data={data} saveTasks={saveTasks} saveScrums={saveScrums} saveDeals={saveDeals} saveCompanies={saveCompanies} focusCompanyId={focusTaskCompanyId} openCompany={(id) => { setTab("companies"); setFocusCompanyId(id); }} openDeal={(id) => { setTab("pipeline"); setOpenDealId(id); }} />}
          {tab === "rfqs" && <RfqsView me={me} data={data} openCompany={(id) => { setTab("companies"); setFocusCompanyId(id); }} />}
          {tab === "chatlogs" && <WorkChatLogsView me={me} data={data} openCompany={(id) => { setTab("companies"); setFocusCompanyId(id); }} />}
          {tab === "resources" && <ResourcesView me={me} data={data} saveUsers={saveUsers} openCompany={(id) => { setTab("companies"); setFocusCompanyId(id); }} />}
          {tab === "performance" && <PerformanceView me={me} data={data} saveKpis={saveKpis} saveTrainings={saveTrainings} saveWorklogs={saveWorklogs} fixNow={fixNow} goFix={goFix} />}
          {tab === "expenses" && <ExpensesView me={me} data={data} saveExpenses={saveExpenses} />}
          {tab === "scrum" && <DailyScrumView me={me} data={data} saveScrums={saveScrums} saveTasks={saveTasks} />}
          {tab === "brain" && <KnowledgeView me={me} data={data} saveKnowledge={saveKnowledge} />}
          {tab === "assistant" && me.role === "admin" && <AssistantView me={me} data={data} saveTasks={saveTasks} saveCompanies={saveCompanies} saveDeals={saveDeals} saveMemory={saveMemory} saveScrums={saveScrums} />}
          {tab === "memory" && me.role === "admin" && <SystemMemoryView me={me} data={data} saveMemory={saveMemory} />}
          {tab === "admin" && me.role === "admin" && <AdminView me={me} data={data} saveUsers={saveUsers} saveGates={saveGates} saveQuestionSet={saveQuestionSet} />}
        </main>
        {saveErr && (
          <div className="fixed bottom-3 left-3 z-50 bg-red-600 text-white text-xs px-3 py-2 rounded-md shadow-lg flex items-center gap-2">
            <AlertCircle size={14} /> A save failed — check connection, then retry your last change.
            <button onClick={() => setSaveErr(false)} className="ml-1 opacity-80 hover:opacity-100"><X size={12} /></button>
          </div>
        )}
        {gaps.length > 0 && (
          <div className="fixed bottom-3 left-3 z-50 max-w-sm bg-amber-600 text-white text-xs px-3 py-2 rounded-md shadow-lg flex items-start gap-2">
            <AlertTriangle size={14} className="mt-px flex-none" />
            <span>
              <b>Saved, but not everything.</b> The database is missing columns this version writes, so those fields are being dropped:
              <span className="block mt-1 opacity-90">{gaps.join(" · ")}</span>
            </span>
            <button onClick={() => setGaps([])} className="ml-1 opacity-80 hover:opacity-100"><X size={12} /></button>
          </div>
        )}
        {rfqNews && (
          <div className="fixed bottom-3 right-3 z-50 bg-green-600 text-white text-xs px-3 py-2 rounded-md shadow-lg flex items-center gap-2">
            <CheckCircle2 size={14} /> {rfqNews.text}
            <button onClick={() => { setTab("rfqs"); setRfqNews(null); }} className="underline font-semibold">open RFQs</button>
            <button onClick={() => setRfqNews(null)} className="ml-1 opacity-80 hover:opacity-100"><X size={12} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- login ---------- */

/* Full-screen loading state, shown while auth/data resolve. */
function Splash() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-5">
      <Logo height={34} />
      <div className="flex items-center gap-3 text-slate-500 font-mono text-sm"><Loader2 className="animate-spin text-blue-600" size={18} /> loading sales os…</div>
    </div>
  );
}

/* Signed in, but this email has no active roster row in the Sales workspace. */
function NoProfile({ email, onLogout }) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md fade text-center">
        <div className="flex items-center justify-center mb-4"><Logo height={34} /></div>
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
          <AlertTriangle size={26} className="text-amber-500 mx-auto mb-3" />
          <p className="font-semibold text-slate-900">No workspace access</p>
          <p className="text-sm text-slate-500 mt-1.5">
            You're signed in as <span className="font-mono text-slate-700">{email}</span>, but this
            email isn't on the Sales OS roster. Ask an admin to add you (Admin → Add user), then sign in again.
          </p>
          <div className="mt-5"><Btn kind="ghost" onClick={onLogout}><LogOut size={14} /> Sign out</Btn></div>
        </div>
      </div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e) => {
    if (e) e.preventDefault();
    if (busy || !email.trim() || !password) return;
    setBusy(true); setErr("");
    // First sign-in with a roster email creates the account (the typed
    // password becomes theirs); after that it must match.
    const { ok, error } = await signInOrUp(email, password);
    if (!ok) { setErr(error || "Sign in failed."); setBusy(false); }
    // On success onAuthStateChange moves the app into the workspace.
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm fade">
        <div className="flex items-center justify-center mb-3">
          <Logo height={40} />
        </div>
        {/* The original line, whole again. The mb-8 lives here rather than
            on the logo block, so the spacing above the card holds whatever
            this says. */}
        <p className="text-center font-mono text-xs text-slate-500 mb-8">sales os · lead → po, nothing missed</p>
        <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
          <div>
            <p className="text-lg font-semibold text-slate-900">Sign in</p>
            <p className="text-xs text-slate-500 mt-0.5">Use your Elecbits work email. First sign-in sets your password.</p>
          </div>
          <Field label="Email">
            <Input type="email" autoFocus autoComplete="username" value={email}
              onChange={(e) => setEmail(e.target.value)} placeholder="you@elecbits.in" />
          </Field>
          <Field label="Password">
            <div className="relative">
              <Input type={show ? "text" : "password"} autoComplete="current-password" value={password}
                onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="pr-16" />
              <button type="button" onClick={() => setShow((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-slate-600 px-1">
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </Field>
          {err && <p className="text-xs text-red-600 flex items-center gap-1.5"><AlertCircle size={13} className="flex-none" /> {err}</p>}
          <button type="submit" disabled={busy || !email.trim() || !password}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 text-white font-semibold text-sm px-4 py-2.5 transition-colors hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />} {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="text-center text-xs text-slate-400 mt-8 leading-relaxed">
          Shared workspace — everyone signs in with their own account.<br />Voice input works best in Chrome or Edge.
        </p>
      </div>
    </div>
  );
}

/* ---------- shell ---------- */

// Grouped navigation, mirroring the PMS design's labelled sections. Groups and
// items are filtered by role so each person only sees what applies to them.
function navGroups(me) {
  const isAdmin = me.role === "admin";
  const groups = [
    { label: "Sell", items: [
      { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
      { key: "pipeline", label: "Pipeline", icon: Columns },
      { key: "companies", label: "Companies", icon: Building2 },
      { key: "rfqs", label: "RFQs", icon: FileText },
    ] },
    { label: "My day", items: [
      // Everyone, not just admins. The whole point is that an agent
      // mid-call can ask without finding someone to ask.
      { key: "brain", label: "Sales Brain", icon: Bot },
      { key: "tasks", label: "My Tasks", icon: ListTodo },
      { key: "scrum", label: "Daily Scrum", icon: CalendarCheck2 },
      { key: "performance", label: "Performance", icon: TrendingUp },
    ] },
    { label: "Team", items: [
      { key: "resources", label: "Resources", icon: Users },
      { key: "chatlogs", label: "Work Chat Logs", icon: BookOpen },
      { key: "expenses", label: "Expenses", icon: Receipt },
    ] },
  ];
  if (isAdmin) {
    groups.push({ label: "AI", items: [
      { key: "assistant", label: "Assistant", icon: Bot },
      { key: "memory", label: "System Memory", icon: Database },
    ] });
    groups.push({ label: "Admin", items: [
      { key: "admin", label: "Admin", icon: Settings },
    ] });
  }
  return groups;
}

function Sidebar({ me, tab, setTab, onLogout }) {
  const groups = navGroups(me);
  const flat = groups.flatMap((g) => g.items); // mobile rail is a single scroll row
  return (
    <>
      {/* DESKTOP RAIL — pinned.

          The pipeline board and the long list views run for several screens,
          and a nav that scrolls away with them means scrolling back to the
          top just to change tab.

          `self-start` is the part that is easy to miss. A flex item stretches
          to the container's full height by default, and the container is as
          tall as the page — so a stretched sticky element has nowhere to
          travel and never appears to stick. Shrink it to its own box, give it
          exactly one viewport of height, and `top-0` can do its job. */}
      <aside className="hidden md:flex md:sticky md:top-0 md:self-start md:h-screen z-20 w-56 flex-none bg-white border-r border-slate-200 text-slate-500 flex-col">
        <div className="flex-none px-4 py-5">
          <Logo height={26} />
          <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Sales OS</p>
        </div>
        {/* min-h-0 so a short laptop screen scrolls the nav rather than
            squeezing the person's name and the log-out button off the end. */}
        <nav className="flex-1 min-h-0 px-2 pb-3 space-y-4 overflow-y-auto">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">{g.label}</p>
              <div className="space-y-0.5">
                {g.items.map((it) => (
                  <button key={it.key} onClick={() => setTab(it.key)}
                    className={cls("w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium border border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
                      tab === it.key ? "bg-blue-50 text-blue-700 border-blue-100" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800")}>
                    <it.icon size={16} /> {it.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="flex-none p-3 border-t border-slate-200">
          <div className="flex items-center gap-2.5">
            <Avatar name={me.name} size="sm" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm text-slate-800 truncate">{me.name}</span>
              <span className="block text-xs text-slate-400">{roleLabel(me.role)}</span>
            </span>
            <button onClick={onLogout} title="Log out" className="text-slate-400 hover:text-red-600 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"><LogOut size={15} /></button>
          </div>
        </div>
      </aside>
      {/* MOBILE RAIL — pinned for the same reason. On a phone the rail IS the
          sidebar, and the views it has to get you out of are the longest
          ones. Above the desktop rail's z-index, below the z-50 modals. */}
      <div className="md:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1 overflow-x-auto">
        {/* Glyph only — the full lockup's wordmark is unreadable at rail height */}
        <span className="flex items-center pr-2.5 mr-1 border-r border-slate-200 flex-none">
          <Logo variant="mark" height={22} />
        </span>
        {flat.map((it) => (
          <button key={it.key} onClick={() => setTab(it.key)}
            className={cls("flex-none flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium",
              tab === it.key ? "bg-blue-50 text-blue-700" : "text-slate-500")}>
            <it.icon size={14} /> {it.label}
          </button>
        ))}
        <button onClick={onLogout} className="flex-none ml-auto text-slate-400 hover:text-red-600 px-2"><LogOut size={14} /></button>
      </div>
    </>
  );
}

function Topbar({ me, health, onAlarmClick, theme, onToggleTheme }) {
  const hc = healthColor(health);
  const alarm = health != null && health < 60;
  const themeBtn = (
    <button onClick={onToggleTheme} title={theme === "dark" ? "Switch to light" : "Switch to dark"}
      className={cls("flex items-center justify-center w-8 h-8 rounded-lg focus:outline-none focus-visible:ring-2",
        alarm ? "text-red-100 hover:bg-red-800 focus-visible:ring-white" : "text-slate-500 hover:bg-slate-100 focus-visible:ring-blue-500")}>
      {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
  return (
    <header className={cls("h-12 flex-none flex items-center justify-between px-4 md:px-6 border-b transition-colors",
      alarm ? "bg-red-700 border-red-800" : "bg-white border-slate-200")}>
      <div className={cls("text-sm font-medium", alarm ? "text-red-100" : "text-slate-500")}>
        {alarm ? "Performance alarm active" : "Workspace: Sales"}
      </div>
      <div className="flex items-center gap-2">
        {themeBtn}
        {health == null ? (
          <span className="flex items-center gap-2 text-xs font-mono text-slate-400"><Dot color="slate" /> OVERSIGHT MODE</span>
        ) : (
          <button onClick={onAlarmClick}
            className={cls("flex items-center gap-2 rounded-md px-2.5 py-1.5 focus:outline-none focus-visible:ring-2",
              alarm ? "bg-red-800 hover:bg-red-900 focus-visible:ring-white" : "bg-slate-100 hover:bg-slate-200 focus-visible:ring-blue-500")}>
            {alarm && <Flame size={14} className="text-amber-300" />}
            <Dot color={hc} pulse={alarm} />
            <span className={cls("font-mono text-sm tabular-nums", alarm ? "text-white" : "text-slate-800")}>{health}%</span>
            <span className={cls("text-xs font-semibold tracking-wide", alarm ? "text-red-100" : hc === "amber" ? "text-amber-600" : "text-green-600")}>
              {alarm ? "BEHIND — FIX NOW" : hc === "amber" ? "AT RISK" : "ON TRACK"}
            </span>
          </button>
        )}
      </div>
    </header>
  );
}

/* ============================================================
   COMPANIES
   ============================================================ */

function CompaniesView({ me, data, saveCompanies, saveDeals, saveTasks, focusCompanyId, setFocusCompanyId, setTab }) {
  const { users, companies, deals } = data;
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(null); // company object or "new"
  const [intake, setIntake] = useState(null);   // "new" | draft session object
  const [drafts, setDrafts] = useState([]);     // saved intake chats to resume
  useEffect(() => { loadIntakeDrafts().then(setDrafts); }, [intake]);
  const openId = focusCompanyId;
  const open = companies.find((c) => c.id === openId) || null;

  const [ownerF, setOwnerF] = useState("all");
  const [indF, setIndF] = useState("all");
  const [compF, setCompF] = useState("all");   // completeness band
  const [dealF, setDealF] = useState("all");   // open-deals presence
  const [sort, setSort] = useState("attention");
  const industries = [...new Set(companies.map((c) => c.industry).filter(Boolean))].sort();
  const peopleOn = (c) => {
    const ids = new Set();
    if (c.accountOwner) ids.add(c.accountOwner);
    // Both people on a live deal — "who is working this company" is exactly
    // the question the secondary was added to answer.
    deals.forEach((d) => { if (d.companyId === c.id && !d.lost) dealPeople(d).forEach((id) => ids.add(id)); });
    (data.tasks || []).forEach((t) => { if (t.companyId === c.id && t.status !== "done" && t.assignee) ids.add(t.assignee); });
    return [...ids].map((id) => users.find((u) => u.id === id)).filter(Boolean);
  };
  const visible = companies.filter((c) => {
    const s = (c.name + " " + c.cid + " " + (c.city || "") + " " + (c.contactPerson || "")).toLowerCase();
    if (!s.includes(q.toLowerCase())) return false;
    if (ownerF !== "all" && c.accountOwner !== ownerF) return false;
    if (indF !== "all" && c.industry !== indF) return false;
    const pct = completeness(c);
    if (compF === "red" && pct >= 70) return false;
    if (compF === "amber" && (pct < 70 || pct >= 90)) return false;
    if (compF === "green" && pct < 90) return false;
    const open = deals.some((d) => d.companyId === c.id && !d.lost && d.stage !== "po");
    if (dealF === "with" && !open) return false;
    if (dealF === "without" && open) return false;
    return true;
  }).sort((a, b) =>
    sort === "attention" ? completeness(a) - completeness(b)
    : sort === "potential" ? Number(b.potential || 0) - Number(a.potential || 0)
    : sort === "name" ? a.name.localeCompare(b.name)
    : String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

  const upsert = (c) => {
    const exists = companies.some((x) => x.id === c.id);
    const isNew = !exists;
    // _-prefixed keys are instructions for the creation pipeline, not fields
    // of the record — keep them out of the stored company.
    const { _dealValue, _dealProduct, _existingFolder, _skipFolder, ...clean } = c;
    const next = exists ? companies.map((x) => (x.id === c.id ? clean : x)) : [clean, ...companies];
    saveCompanies(next);
    setEditing(null);
    setFocusCompanyId(c.id);
    if (!isNew) return;
    // Onboarding, SOP v2.0 order: the org row FIRST (the mint stamps it, so
    // it must exist), then mint EB-C-YY-nnnn, then the master-register row,
    // THEN the client folder (Law 6: no register row, no folder), the folder
    // link filed back — and the first deal with its own paperwork. When the
    // mint fails, NOTHING goes to the register: the working cid is a
    // placeholder that exists nowhere, and filing it would pollute the ID
    // authority forever. MintIdModal re-runs the whole chain later.
    (async () => {
      let latest = { ...clean };
      const note = (text) => { latest = { ...latest, activity: [...(latest.activity || []), { at: nowTS(), by: me.id, text }] }; };
      await syncCompanies([clean]);   // the row the mint is about to stamp
      const cid = await mintSopId(clean.id, clean.orgSize);
      if (cid) {
        latest = { ...latest, cid, official: true };
        note("Official client ID minted: " + cid);
        const reg = await registerClient({
          clientId: cid, legacyId: latest.legacyCid || "",
          name: clean.name, sector: clean.industry || "", orgSize: clean.orgSize || "",
          addedBy: me.name, poc: clean.contactPerson || "", notes: clean.whatTheyDo || "",
          // Migration: adopt the filing this client already has rather than
          // creating a second, empty folder under the brand-new id.
          existingFolder: _existingFolder || "", skipFolder: !!_skipFolder,
        });
        if (reg?.error) note("Master register filing failed — use “mint official client ID” on the company page to retry: " + reg.error);
        if (reg?.registered) note("Master register: client row added for " + cid + ".");
        if (reg?.duplicate) note("Master register already holds " + cid + " — row kept as is.");
        if (reg?.folderLink) note(reg.adopted
          ? "Existing Drive folder attached: " + (reg.folderName || "the one you named") + " — filed against " + cid + "."
          : "Client folder created: " + cid + " — " + clean.name);
        (reg?.warnings || []).forEach((w) => note("Filing warning: " + w));
      } else {
        note("Official ID not minted (master register unreachable, or 30-sop-ids.sql not run) — the register row and client folder follow the mint. Use “mint official client ID” on the company page to retry.");
        // Day-one filing still needs somewhere to land: the plain Drive
        // folder under the working name, exactly as before the SOP port —
        // unless this is a migration and the filing already exists.
        if (!_existingFolder && !_skipFolder) {
          try {
            const r = await fetch("/api/drive?action=open&name=" + encodeURIComponent(driveFolderName(latest))).then((x) => x.json());
            if (r && r.id) note("Drive folder created: " + driveFolderName(latest));
          } catch (e) { /* Drive not configured — the folder can come later */ }
        }
      }
      saveCompanies(next.map((x) => (x.id === clean.id ? latest : x)));
      const val = Number(_dealValue || clean.potential || 0);
      const d = {
        id: uid(), did: sopDealCode(latest, deals), companyId: clean.id, ownerId: clean.accountOwner || me.id,
        value: val, stage: "lead", createdAt: nowTS(), updatedAt: nowTS(), lost: false,
        product: _dealProduct || "",
        temperature: "cold", tempHistory: [], plan: [], planLog: [],
        history: [{ from: null, to: "lead", at: nowTS(), by: me.id, summary: "Deal created with the company." }],
      };
      saveDeals([d, ...deals]);
      const ownerU = users.find((u) => u.id === d.ownerId);
      fileDealFootprint(latest, d, ownerU ? ownerU.name : me.name, (notes) => {
        saveCompanies((prev) => prev.map((x) => x.id === clean.id
          ? { ...x, activity: [...(x.activity || []), ...notes.map((text) => ({ at: nowTS(), by: me.id, text }))] } : x));
      }, _skipFolder);
    })();
  };

  if (open) {
    return <CompanyDetail me={me} company={open} data={data} saveCompanies={saveCompanies} saveDeals={saveDeals} saveTasks={saveTasks}
      onBack={() => setFocusCompanyId(null)} onEdit={() => setEditing(open)} editing={editing} setEditing={setEditing} upsert={upsert} setTab={setTab} />;
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-auto">Companies <span className="font-mono text-sm text-slate-400">({companies.length})</span></h1>
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input placeholder="Search name, ID, city…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8 w-56" />
        </div>
        <Btn kind="primary" onClick={() => setIntake("new")}><Plus size={15} /> Add company</Btn>
      </div>

      {drafts.length > 0 && (
        <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 mb-4">
          <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wide mb-2">Saved intake chats — pick up where you left off</p>
          <div className="flex flex-wrap gap-2">
            {drafts.map((s) => {
              const by = users.find((u) => u.id === s.personId);
              return (
                <div key={s.id} className="bg-white border border-amber-200 rounded-lg px-3 py-2 flex items-center gap-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{s.data?.name || "(company not named yet)"}</p>
                    <p className="text-[11px] text-slate-400">{by ? by.name + " · " : ""}{fmtDate(s.updatedAt)} · at “{s.state}”</p>
                  </div>
                  <Btn size="sm" kind="primary" onClick={() => setIntake(s)}>Resume</Btn>
                  <button title="Discard this draft" onClick={() => { deleteIntakeSession(s.id); setDrafts(drafts.filter((x) => x.id !== s.id)); }}
                    className="text-slate-300 hover:text-red-600"><Trash2 size={14} /></button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-3.5 mb-4 flex flex-wrap items-end gap-3">
        {[
          ["Owner", ownerF, setOwnerF, [["all", "All owners"], ...users.filter((u) => u.active !== false).map((u) => [u.id, u.name])], "w-40"],
          ["Industry", indF, setIndF, [["all", "All industries"], ...industries.map((i) => [i, i])], "w-44"],
          ["Data quality", compF, setCompF, [["all", "Any"], ["red", "Red — below 70%"], ["amber", "Amber — 70–89%"], ["green", "Green — 90%+"]], "w-40"],
          ["Open deals", dealF, setDealF, [["all", "Any"], ["with", "With open deals"], ["without", "No open deals"]], "w-40"],
        ].map(([label, val, set, opts, w]) => (
          <div key={label}>
            <p className="text-[11px] font-medium text-slate-400 mb-1">{label}</p>
            <Sel className={w} value={val} onChange={(e) => set(e.target.value)}>
              {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Sel>
          </div>
        ))}
        <div className="ml-auto">
          <p className="text-[11px] font-medium text-slate-400 mb-1">Sort</p>
          <Sel className="w-44" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="attention">Needs attention</option>
            <option value="potential">Potential ₹</option>
            <option value="name">Name</option>
            <option value="recent">Newest</option>
          </Sel>
        </div>
        <span className="text-xs text-slate-500 pb-2"><b className="text-slate-800 font-mono tabular-nums">{visible.length}</b> compan{visible.length === 1 ? "y" : "ies"}</span>
      </div>

      {visible.length === 0 ? (
        <Empty icon={Building2} title="No companies yet" sub="Every client starts here. Tell the intake chat whatever you know — it structures the record, and you can save progress at any point." action={<Btn kind="primary" onClick={() => setIntake("new")}><Plus size={15} /> Add company</Btn>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((c) => {
            const comp = completeness(c);
            const cc = comp >= 90 ? "green" : comp >= 70 ? "amber" : "red";
            const owner = users.find((u) => u.id === c.accountOwner);
            const liveDeals = deals.filter((d) => d.companyId === c.id && !d.lost);
            const activeDeals = liveDeals.length;
            return (
              <button key={c.id} onClick={() => setFocusCompanyId(c.id)}
                className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{c.name}</p>
                    <p className="font-mono text-xs text-slate-400">{c.cid}</p>
                  </div>
                  <Dot color={cc} />
                </div>
                <p className="text-xs text-slate-500 mt-2 truncate">{[c.city, c.industry].filter(Boolean).join(" · ") || "—"}</p>
                {/* What is actually running here. A client with three projects
                    read as one row of "3 deals" — the names are the point. */}
                {liveDeals.some((d) => dealProduct(d)) && (
                  <p className="text-[11px] text-slate-600 mt-1.5 truncate"
                     title={liveDeals.map((d) => dealProduct(d) || d.did).join(", ")}>
                    {liveDeals.map((d) => dealProduct(d) || d.did).join(" · ")}
                  </p>
                )}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-500">Data</span>
                    <span className={cls("font-mono tabular-nums", cc === "red" ? "text-red-600 font-semibold" : "text-slate-600")}>{comp}%</span>
                  </div>
                  <Bar pct={comp} color={cc} />
                </div>
                <div className="flex items-center justify-between mt-3">
                  <span className="flex items-center text-xs text-slate-500">
                    <span className="flex -space-x-1.5 mr-2">
                      {peopleOn(c).slice(0, 4).map((u) => <span key={u.id} title={u.name + (u.id === c.accountOwner ? " · owner" : "")} className="ring-2 ring-white rounded-full"><Avatar name={u.name} size="sm" /></span>)}
                    </span>
                    {owner ? owner.name : "Unassigned"}{peopleOn(c).length > 1 && <span className="text-slate-400 ml-1">+{peopleOn(c).length - 1}</span>}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{activeDeals} deal{activeDeals === 1 ? "" : "s"}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {editing && <CompanyModal me={me} data={data} company={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSave={upsert} />}
      {intake && <ClientIntakeChat me={me} data={data} draft={intake === "new" ? null : intake}
        onClose={() => setIntake(null)} onCreate={upsert}
        onUseForm={() => { setIntake(null); setEditing("new"); }} />}
    </div>
  );
}

function CompanyModal({ me, data, company, onClose, onSave }) {
  const { users, companies } = data;
  const [f, setF] = useState(() => company ? { ...company, custom: [...(company.custom || [])] } : {
    id: uid(), cid: nextSeq(companies, "cid", "EB-C-"), accountOwner: me.id, createdBy: me.id, createdAt: nowTS(),
    custom: [], activity: [{ at: nowTS(), by: me.id, text: "Company created." }],
    orgSize: "", _dealValue: "",   // onboarding: mint + first deal happen on save
  });
  const [err, setErr] = useState("");
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const setCustom = (i, k, v) => setF((p) => { const c = [...p.custom]; c[i] = { ...c[i], [k]: v }; return { ...p, custom: c }; });
  const canPickOwner = me.role === "admin" || me.role === "dept_head";
  const save = () => {
    if (!String(f.name || "").trim()) { setErr("Company name is required."); return; }
    if (!String(f.contactPerson || "").trim()) { setErr("Contact person is required."); return; }
    onSave({ ...f, custom: f.custom.filter((c) => String(c.k || "").trim() || String(c.v || "").trim()) });
  };
  return (
    <Modal wide title={company ? "Edit " + company.name : "Add company"} onClose={onClose}
      footer={<>
        <span className="mr-auto text-xs text-red-600">{err}</span>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" onClick={save}><Check size={15} /> Save company</Btn>
      </>}>
      <p className="text-xs text-slate-500 mb-3">Fields marked <span className="text-red-600">*</span> count towards data completeness. Missing data turns this account red.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        {COMPANY_FIELDS.map((fd) => (
          <div key={fd.k} className={fd.long ? "sm:col-span-2" : ""}>
            <Field label={fd.label} req={fd.req}>
              {fd.long
                ? <TA value={f[fd.k] || ""} onChange={(e) => set(fd.k, e.target.value)} />
                : <Input type={fd.num ? "number" : "text"} value={f[fd.k] || ""} onChange={(e) => set(fd.k, fd.num ? e.target.value.replace(/[^\d]/g, "") : e.target.value)} />}
            </Field>
          </div>
        ))}
        <Field label="Account owner">
          <Sel value={f.accountOwner} onChange={(e) => set("accountOwner", e.target.value)} disabled={!canPickOwner}>
            {!users.some((u) => u.id === f.accountOwner) && <option value={f.accountOwner || ""}>— pick the owner —</option>}
            {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Sel>
        </Field>
      </div>
      {!company && (
        <div className="mt-4 border border-blue-200 bg-blue-50/40 rounded-lg p-3">
          <Lbl>On save — the client ID, the register row, the folder and the first deal, in one go</Lbl>
          <div className="grid sm:grid-cols-2 gap-3 mt-2">
            <Field label="Company size (for the master register)">
              <Sel value={f.orgSize || ""} onChange={(e) => set("orgSize", e.target.value)}>
                <option value="">— unknown for now —</option>
                {ORG_SIZES.map(([k, l]) => <option key={k} value={k}>{k} — {l}</option>)}
              </Sel>
            </Field>
            <Field label="First deal value (₹)" hint="A deal is created on the board in Cold. Leave blank to use annual potential.">
              <Input type="number" value={f._dealValue || ""} onChange={(e) => set("_dealValue", e.target.value.replace(/[^\d]/g, ""))} />
            </Field>
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5">On save the official <span className="font-mono">EB-C-YY-nnnn</span> ID is minted (SOP v2.0), the row lands in the Eb-Master_Register, the client folder is created, and the first deal (<span className="font-mono">…-D01</span>) opens on the pipeline with its own folder and register row.</p>
        </div>
      )}
      <div className="mt-4">
        <SectionTitle right={<Btn size="sm" onClick={() => setF((p) => ({ ...p, custom: [...p.custom, { k: "", v: "" }] }))}><Plus size={13} /> Add field</Btn>}>
          Custom fields — every minute detail
        </SectionTitle>
        {f.custom.length === 0 && <p className="text-xs text-slate-400">Anything that doesn't fit above: GST no., plant locations, buying cycle, birthdays — add it here so it is never lost.</p>}
        <div className="space-y-2">
          {f.custom.map((c, i) => (
            <div key={i} className="flex gap-2">
              <Input placeholder="Field name" value={c.k} onChange={(e) => setCustom(i, "k", e.target.value)} className="w-44" />
              <Input placeholder="Value" value={c.v} onChange={(e) => setCustom(i, "v", e.target.value)} />
              <Btn size="sm" onClick={() => setF((p) => ({ ...p, custom: p.custom.filter((_, j) => j !== i) }))}><Trash2 size={13} /></Btn>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/* ============================================================
   CHAT-BASED CLIENT CREATION — the XoR intake, in-house.
   A scripted state machine (XoR lib/orchestrator.ts shape) with AI
   extraction on top: the salesperson pastes whatever they know, the
   AI structures it, chips settle sector and size, and the whole
   conversation persists to sales.intake_sessions after every
   exchange — "save the progress of the company, or save the chat,
   till whatever you know". Creation runs the full SOP pipeline:
   EB-C mint → register row → client folder → first deal + its
   paperwork (the same `upsert` the form used).
   ============================================================ */

const INTAKE_STEPS = ["company", "contact", "industry", "size", "details", "review"];

/* Migrating an existing lead: they already have a Drive folder, and the
   default find-or-create would put a second empty one under the brand-new
   EB-C id. Spotting either a pasted Drive link or the plain English claim
   lets the chat offer to attach what they have instead. */
const DRIVE_LINK_RE = /https?:\/\/(?:drive|docs)\.google\.com\/[^\s]+/i;
const HAS_FOLDER_RE = /\b(already|existing|exists?)\b[^.]{0,40}\bfolder\b|\bfolder\b[^.]{0,30}\b(already|exists?)\b/i;
const SKIP_FOLDER_RE = /\b(no|don'?t|do not|skip|without|bypass)\b[^.]{0,30}\bfolder\b/i;

const intakeExtractSystem = () => [
  "You extract structured client data for the Elecbits Sales OS client-intake chat. Today: " + todayStr() + ".",
  "From the user's message, pull whatever is actually present. Reply with ONLY one line, nothing else:",
  'INTAKE_JSON {"name":"","city":"","website":"","industry":"","whatTheyDo":"","contactPerson":"","designation":"","email":"","phone":"","orgSize":"","potential":0,"source":"","notes":"","product":""}',
  "Include ONLY the keys you found — omit anything not in the message. Never invent values.",
  "product is the ONE thing this particular deal is for, in two or three words — \"patient monitor\", \"BLDC controller\", \"solar inverter\". Not what the company does in general (that is whatTheyDo), and omitted entirely unless they named something specific.",
  "industry, if present, must be the closest match from: " + INDUSTRIES.map(([, l]) => l).join(", ") + ".",
  "orgSize, if guessable, one of: PL (proto-level startup), ML (mid-level startup), EL (enterprise), EM (EMS), GO (government), UN (unknown/individual).",
  "potential is a plain number in ₹ (lakh→×100000, cr→×10000000).",
].join("\n");

function ClientIntakeChat({ me, data, draft, onClose, onCreate, onUseForm }) {
  const { companies } = data;
  const [sess] = useState(() => draft ? { ...draft } : {
    id: uid(), personId: me.id, orgId: "", status: "draft", state: "company", data: {}, messages: [],
  });
  const [state, setState] = useState(sess.state || "company");
  const [f, setF] = useState(sess.data || {});
  const [msgs, setMsgs] = useState(() => (sess.messages && sess.messages.length) ? sess.messages : [
    { who: "bot", text: "New client — tell me everything you know in one go: company name, city, website, what they do, who you spoke to. I'll structure it, and whatever you don't know yet we simply save for later." },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const bodyRef = useRef(null);
  const fRef = useRef(f); fRef.current = f;
  const msgsRef = useRef(msgs); msgsRef.current = msgs;
  const stateRef = useRef(state); stateRef.current = state;

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, typing]);

  // Save-progress: every exchange writes the session; closing the tab
  // mid-thought loses nothing. Anyone on the roster can resume the draft.
  const persist = (over = {}) => {
    upsertIntakeSession({
      ...sess, state: over.state ?? stateRef.current, data: over.data ?? fRef.current,
      messages: over.messages ?? msgsRef.current, status: over.status || "draft", orgId: over.orgId ?? sess.orgId,
    });
  };

  // One place composes the exchange: the final message list is built NOW
  // (from the caller's own composed base, never a possibly-stale ref) and
  // persisted NOW — only the visual reveal waits for the typing beat. Close
  // the tab mid-beat and the draft is already whole.
  const say = (text, o = {}) => {
    const out = [...(o.base || msgsRef.current), { who: "bot", text }];
    if (o.state) setState(o.state);
    if (o.data) setF(o.data);
    persist({ messages: out, state: o.state, data: o.data });
    setTyping(true);
    setTimeout(() => { setTyping(false); setMsgs(out); }, 350);
  };

  const known = (d) => [
    d.name && "company: " + d.name, d.city && "city: " + d.city, d.website && "site: " + d.website,
    d.industry && "sector: " + d.industry, d.orgSize && "size: " + d.orgSize,
    d.contactPerson && "contact: " + d.contactPerson + (d.designation ? " (" + d.designation + ")" : ""),
    d.email && d.email, d.phone && d.phone,
    d.potential ? "potential ₹" + d.potential : "", d.source && "via " + d.source,
  ].filter(Boolean).join(" · ");

  const extract = async (text) => {
    try {
      const reply = await withTimeout(askClaude(intakeExtractSystem(), [{ role: "user", content: text.slice(0, 6000) }], { maxTokens: 300 }), 12000);
      const v = extractMarkedJSON(reply, "INTAKE_JSON");
      if (v && typeof v === "object") {
        const picked = {};
        for (const [k, val] of Object.entries(v)) {
          if (val === "" || val == null) continue;
          if (k === "potential") { const n = Number(val); if (n > 0) picked[k] = n; }
          else picked[k] = String(val);
        }
        return picked;
      }
    } catch (e) { /* the chat never stalls on the AI */ }
    return {};
  };

  const dupeOf = (name) => {
    const n = String(name || "").trim().toLowerCase();
    if (!n) return null;
    return companies.find((c) => c.name.trim().toLowerCase() === n)
        || companies.find((c) => c.name.trim().toLowerCase().startsWith(n.split(" ")[0]) && n.length > 3);
  };

  const askForState = (s, d) => {
    if (s === "contact") return "Who's the person there — name, designation, email or phone? One line is fine.";
    if (s === "industry") return "Which sector are they in? Pick below" + (d.industry ? " — I'd say " + d.industry + "." : ".");
    if (s === "size") return "And the org size?";
    if (s === "details") return "Last bits — rough deal potential in ₹, where this lead came from, anything worth noting. Or just say skip.";
    if (s === "folder") return "Good — paste the folder's Drive link (or its exact name) and I'll attach that one instead of creating a new one. Say “skip the folder” if you'd rather I left Drive alone entirely.";
    const filing = d._skipFolder
      ? "leave Drive alone (no folder)"
      : d._existingFolder
      ? "attach the folder you gave me instead of creating one"
      : "create the folder";
    return "Here's the record so far:\n" + (known(d) || "(nothing yet)")
      + "\n\nHit “Create client” and I'll mint the EB-C ID, file the master-register row, " + filing
      + " and open the first deal — or keep typing corrections and extra details.";
  };

  const advanceFrom = (s, d) => {
    // The next thing genuinely missing, not a fixed script: known answers
    // are never asked again (a paste often covers three steps at once).
    for (const step of INTAKE_STEPS) {
      if (step === "company" && !d.name) return "company";
      if (step === "contact" && !d.contactPerson && !d.email && !d.phone) return "contact";
      if (step === "industry" && !d.industry) return "industry";
      if (step === "size" && !d.orgSize) return "size";
      if (step === "details" && !d._detailsDone && !d.potential && !d.source) return "details";
    }
    return "review";
  };

  const handleText = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const echoed = [...msgsRef.current, { who: "me", text }];
    setMsgs(echoed);
    setBusy(true);   // chips included — nothing else may mutate f mid-extract
    const cur = stateRef.current;
    let d = { ...fRef.current };

    // Filing instructions are handled before the extractor sees the message:
    // "I already have the folder" is an instruction about Drive, not a fact
    // about the company, and the extractor would just drop it.
    const link = (text.match(DRIVE_LINK_RE) || [])[0];
    if (link) { d._existingFolder = link; d._skipFolder = false; }
    else if (SKIP_FOLDER_RE.test(text)) { d._skipFolder = true; d._existingFolder = ""; }
    else if (cur === "folder" && !/^skip\b/i.test(text)) { d._existingFolder = text; d._skipFolder = false; }
    const claimsFolder = !link && !d._existingFolder && !d._skipFolder && HAS_FOLDER_RE.test(text);
    if (claimsFolder) {
      // They told us it exists but not which one — ask, and don't let the
      // extractor turn the sentence into a note.
      setF(d);
      say(askForState("folder", d), { state: "folder", data: d, base: echoed });
      setBusy(false);
      return;
    }
    if (link || d._skipFolder || cur === "folder") {
      const where = d._skipFolder ? "No folder then — I'll leave Drive alone and just file the register row."
        : "Got it — I'll attach that folder instead of creating one.";
      const next = advanceFrom(cur === "folder" ? "details" : cur, d);
      say(where + "\n\n" + askForState(next, d), { state: next, data: d, base: echoed });
      setBusy(false);
      return;
    }

    if (cur === "details" && /^skip\b/i.test(text)) d._detailsDone = true;
    else {
      const picked = await extract(text);
      // Free text on a specific step still lands even when the AI is down.
      if (!Object.keys(picked).length) {
        if (cur === "company") picked.name = text;
        else if (cur === "contact") picked.contactPerson = text;
        else picked.notes = ((d.notes || "") + " " + text).trim();
      }
      if (cur === "details") d._detailsDone = true;
      d = { ...d, ...picked };
    }
    const dupe = cur === "company" && d.name ? dupeOf(d.name) : null;
    const next = advanceFrom(cur, d);
    const caught = known(d);
    const lead = dupe
      ? "Heads up — " + dupe.name + " (" + (dupe.cid || "no ID") + ") already exists in the book. If this is them, close this chat and open that record; if it's a different company, carry on.\n\n"
      : "";
    const got = caught ? "On file: " + caught + "\n\n" : "";
    say(lead + got + askForState(next, d), { state: next, data: d, base: echoed });
    setBusy(false);
  };

  const pickChip = (key, value, label) => {
    if (busy) return;   // a pick mid-extract would be wiped by the merge
    const echoed = [...msgsRef.current, { who: "me", text: label || value }];
    setMsgs(echoed);
    const d = { ...fRef.current, [key]: value };
    const next = advanceFrom(stateRef.current, d);
    say(askForState(next, d), { state: next, data: d, base: echoed });
  };

  const canCreate = String(f.name || "").trim() && (String(f.contactPerson || "").trim() || String(f.email || "").trim() || String(f.phone || "").trim());

  const create = async () => {
    if (!canCreate || busy) return;
    setBusy(true);
    const company = {
      id: uid(), cid: nextSeq(companies, "cid", "EB-C-"),
      name: String(f.name).trim(), city: f.city || "", website: f.website || "",
      industry: f.industry || "", whatTheyDo: f.whatTheyDo || "",
      contactPerson: f.contactPerson || "", designation: f.designation || "",
      email: f.email || "", phone: f.phone || "",
      orgSize: f.orgSize || "", potential: Number(f.potential || 0),
      source: f.source || "Intake chat", address: "", legacyCid: "",
      accountOwner: me.id, createdBy: me.id, createdAt: nowTS(), custom: [],
      activity: [{ at: nowTS(), by: me.id, text: "Client created through the intake chat." }],
      _dealValue: String(f.potential || ""),
      // The first deal's label, if they named what it is for.
      _dealProduct: String(f.product || "").slice(0, PRODUCT_MAX),
      // Filing instructions ride to the SOP pipeline, not to the DB: the
      // underscore keys are stripped by syncCompanies' explicit column list.
      _existingFolder: f._existingFolder || "", _skipFolder: !!f._skipFolder,
    };
    if (f.notes) company.custom = [{ k: "Intake notes", v: String(f.notes).trim() }];
    // intake_sessions.org_id references core.orgs — the org row must exist
    // BEFORE the session points at it, or the FK rejects the status flip and
    // a ghost draft survives every creation (resuming it would mint a
    // duplicate client). syncCompanies is an idempotent upsert; the later
    // saveCompanies re-upsert inside onCreate is harmless.
    const orgSaved = await syncCompanies([company]);
    await upsertIntakeSession({ ...sess, state: "review", data: fRef.current, messages: msgsRef.current, status: "created", orgId: orgSaved ? company.id : "" });
    onCreate(company);   // the SOP pipeline: mint → register → folder → deal
    onClose();
  };

  const saveAndClose = () => { persist(); onClose(); };

  return (
    <Modal wide title={"New client — chat" + (f.name ? " · " + f.name : "")} onClose={saveAndClose}
      footer={<>
        <button onClick={() => { persist(); onUseForm(); }} className="text-xs text-slate-400 hover:text-slate-600 mr-auto">use the classic form instead</button>
        <Btn onClick={saveAndClose}>Save progress & close</Btn>
        <Btn kind="primary" disabled={!canCreate || busy} onClick={create}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <BadgeCheck size={14} />} Create client
        </Btn>
      </>}>
      <div className="flex flex-col" style={{ height: "min(58vh, 520px)" }}>
        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
          {msgs.map((m, i) => (
            <div key={i} className={cls("flex", m.who === "me" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-[85%] rounded-2xl px-3.5 py-2 text-[13.5px] whitespace-pre-wrap leading-relaxed",
                m.who === "me" ? "bg-blue-600 text-white rounded-br-md" : "bg-slate-100 text-slate-800 rounded-bl-md")}>
                {m.text}
              </div>
            </div>
          ))}
          {typing && <div className="flex"><div className="bg-slate-100 rounded-2xl rounded-bl-md px-3.5 py-2 text-slate-400 text-sm">…</div></div>}
        </div>

        <div className="border-t border-slate-100 pt-2.5 mt-2">
          {state === "industry" && (
            <div className="flex flex-wrap gap-1.5 mb-2 max-h-28 overflow-y-auto">
              {INDUSTRIES.map(([n, l]) => (
                <button key={n} disabled={busy} onClick={() => pickChip("industry", l)}
                  className={cls("px-2 py-1 rounded-lg text-[11px] font-medium border disabled:opacity-50", f.industry === l ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300 hover:border-blue-400")}>{l}</button>
              ))}
            </div>
          )}
          {state === "size" && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {ORG_SIZES.map(([k, l]) => (
                <button key={k} disabled={busy} onClick={() => pickChip("orgSize", k, k + " — " + l)}
                  className={cls("px-2.5 py-1.5 rounded-lg text-xs font-medium border disabled:opacity-50", f.orgSize === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300 hover:border-blue-400")}>{k} — {l}</button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <TA value={input} onChange={(e) => setInput(e.target.value)} className="min-h-11 flex-1"
              placeholder={state === "company" ? "e.g. Sunrise Meditech, Pune — makes patient monitors, spoke to Dr. Rao (CTO), rao@sunrise.in" : "type here… (everything you add is saved as you go)"}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleText(); } }} />
            <Btn kind="primary" size="sm" disabled={!input.trim() || busy} onClick={handleText}>
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            </Btn>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function CompanyDetail({ me, company: c, data, saveCompanies, saveDeals, saveTasks, onBack, onEdit, editing, setEditing, upsert, setTab }) {
  const { users, deals, companies, tasks, requests } = data;
  const comp = completeness(c);
  const cc = comp >= 90 ? "green" : comp >= 70 ? "amber" : "red";
  const owner = users.find((u) => u.id === c.accountOwner);
  const myDeals = deals.filter((d) => d.companyId === c.id);
  const myTasks = (tasks || []).filter((t) => t.companyId === c.id && t.status !== "done");
  const myRequests = (requests || []).filter((r) => r.companyId === c.id);
  const [note, setNote] = useState("");
  const [newDeal, setNewDeal] = useState(false);
  const [minting, setMinting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [rfqing, setRfqing] = useState(false);
  const [, bump] = useState(0);
  const delCompany = async () => {
    const typed = window.prompt("This deletes " + c.name + " and its deals, tasks, RFQ links and history from the Sales OS. Type the company name to confirm:");
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== c.name.trim().toLowerCase()) { window.alert("Name didn't match — nothing deleted."); return; }
    const res = await deleteCompany(c.id);
    if (res === "failed") { window.alert("Could not delete — check the connection and try again."); return; }
    // Local state: the company and its sales footprint disappear everywhere.
    saveDeals(data.deals.filter((d) => d.companyId !== c.id));
    saveTasks(data.tasks.filter((t) => t.companyId !== c.id));
    if (data.setRfq) data.setRfq((data.rfq || []).filter((l) => l.companyId !== c.id));
    saveCompanies(data.companies.filter((x) => x.id !== c.id));
    onBack();
  };
  const [ctab, setCtab] = useState("overview");

  const onRequestSubmitted = (reqId, title) => {
    setApplying(false);
    const next = companies.map((x) => x.id === c.id ? { ...x, activity: [...(x.activity || []), { at: nowTS(), by: me.id, text: "Project-ID application submitted to ULM: " + title }] } : x);
    saveCompanies(next);
  };

  const addNote = () => {
    if (!note.trim()) return;
    const next = companies.map((x) => x.id === c.id ? { ...x, activity: [...(x.activity || []), { at: nowTS(), by: me.id, text: note.trim() }] } : x);
    saveCompanies(next); setNote("");
  };
  const createDeal = (value, ownerId, _companyId, product) => {
    const d = {
      id: uid(), did: sopDealCode(c, deals), companyId: c.id, ownerId, value: dealValue(value),
      product: product || "",
      stage: "lead", createdAt: nowTS(), updatedAt: nowTS(), lost: false,
      history: [{ from: null, to: "lead", at: nowTS(), by: me.id, summary: "Deal created." }],
    };
    saveDeals([d, ...deals]); setNewDeal(false); setTab("pipeline");
    const ownerU = users.find((u) => u.id === ownerId);
    fileDealFootprint(c, d, ownerU ? ownerU.name : me.name, (notes) => {
      saveCompanies((prev) => prev.map((x) => x.id === c.id
        ? { ...x, activity: [...(x.activity || []), ...notes.map((text) => ({ at: nowTS(), by: me.id, text }))] } : x));
    });
  };

  return (
    <div className="max-w-5xl mx-auto">
      <button onClick={onBack} className="text-sm text-slate-500 hover:text-slate-800 mb-3 inline-flex items-center gap-1">← All companies</button>
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 mr-auto">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold">{c.name}</h1>
              <Dot color={cc} />
            </div>
            <p className="font-mono text-xs text-slate-400 mt-0.5 flex items-center gap-2">
              {c.cid || "no ID yet"}
              {c.official
                ? <Chip color="green"><BadgeCheck size={11} /> official</Chip>
                : <button onClick={() => setMinting(true)} className="text-blue-600 hover:underline text-xs font-sans">mint official client ID →</button>}
              <span>· created {fmtDate(c.createdAt)}</span>
            </p>
          </div>
          <div className="text-right">
            <p className={cls("font-mono text-2xl tabular-nums", cc === "red" ? "text-red-600" : cc === "amber" ? "text-amber-600" : "text-green-600")}>{comp}%</p>
            <p className="text-xs text-slate-400">data complete</p>
          </div>
          {(me.role === "admin" || c.accountOwner === me.id) && (
            <button title="Delete this company" onClick={delCompany}
              className="text-slate-300 hover:text-red-600 p-1.5"><Trash2 size={15} /></button>
          )}
          <Btn onClick={() => setRfqing(true)}><Send size={14} /> RFQ link</Btn>
          <Btn onClick={onEdit}><Pencil size={14} /> Edit</Btn>
        </div>
        {myRequests.length > 0 && (
          <div className="mt-4 space-y-1.5">
            {myRequests.map((r) => (
              <div key={r.id} className={cls("rounded-md border px-3 py-2 text-sm flex items-center gap-2 flex-wrap",
                r.status === "accepted" ? "bg-green-50 border-green-200 text-green-800" : r.status === "rejected" ? "bg-red-50 border-red-200 text-red-800" : "bg-blue-50 border-blue-200 text-blue-800")}>
                <Rocket size={14} className="flex-none" />
                <span className="font-medium mr-auto">{r.title}</span>
                {/* Where it came from: an application the CLIENT filed at the
                    end of the RFQ chat looks identical to one raised in-app
                    unless we say so — and the token is how you trace it. */}
                {(r.requirement || {}).source === "rfq_public" && (
                  <Chip color="purple"><Send size={11} /> filed by the client · token {String(r.requirement.rfq_link || "").slice(0, 8)}</Chip>
                )}
                <Chip color={r.status === "accepted" ? "green" : r.status === "rejected" ? "red" : "blue"}>{r.status === "submitted" ? "awaiting ULM sanction" : r.status}</Chip>
                                {r.decisionNote && <span className="text-xs w-full">{r.decisionNote}</span>}
              </div>
            ))}
          </div>
        )}
        {comp < 100 && (
          <div className={cls("mt-4 rounded-md border px-3 py-2 text-sm flex items-start gap-2", cc === "red" ? "bg-red-50 border-red-200 text-red-800" : "bg-amber-50 border-amber-200 text-amber-800")}>
            <AlertTriangle size={15} className="mt-0.5 flex-none" />
            <span><span className="font-semibold">Missing:</span> {missingFields(c).join(", ")}. No excuses — fill these before the next stage move.</span>
          </div>
        )}
      </div>

      {/* the workspace tabs — the PMS project-section, for a company */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 mt-4 flex items-center gap-1 overflow-x-auto">
        {[["overview", "Overview", TrendingUp], ["research", "Research", Search], ["deals", "Deals", Columns], ["rfq", "RFQ", Send], ["comms", "Client Comms", Phone], ["ask", "Ask the AI", Bot]].map(([k, l, Ic]) => (
          <button key={k} onClick={() => setCtab(k)}
            className={cls("flex items-center gap-1.5 px-3.5 py-3 text-sm border-b-2 -mb-px whitespace-nowrap", ctab === k ? "border-blue-600 text-blue-700 font-semibold" : "border-transparent text-slate-500 font-medium hover:text-slate-700")}>
            <Ic size={15} /> {l}
            {k === "todos" && myTasks.length > 0 && <span className="font-mono text-[10px] bg-blue-50 text-blue-700 rounded-full px-1.5">{myTasks.length}</span>}
          </button>
        ))}
      </div>

      {ctab === "overview" && (<>
      <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
          {COMPANY_FIELDS.map((fd) => (
            <div key={fd.k} className={fd.long ? "sm:col-span-2 lg:col-span-3" : ""}>
              <p className="text-xs text-slate-400">{fd.label}</p>
              <p className={cls("text-sm mt-0.5", String(c[fd.k] || "").trim() ? "text-slate-800" : "text-red-500 italic")}>
                {fd.num && c[fd.k] ? fmtINR(c[fd.k]) : (String(c[fd.k] || "").trim() || "missing")}
              </p>
            </div>
          ))}
          <div>
            <p className="text-xs text-slate-400">Account owner</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              {owner && <Avatar name={owner.name} size="sm" />}
              {/* live-assignable: a company whose owner left the roster showed
                 "—" with no way to fix it from here */}
              <Sel className="w-44 text-sm py-1" value={owner ? owner.id : ""}
                onChange={(e) => e.target.value && saveCompanies(companies.map((x) => (x.id === c.id
                  ? { ...x, accountOwner: e.target.value, activity: [...(x.activity || []), { at: nowTS(), by: me.id, text: "Account owner set to " + ((users.find((u) => u.id === e.target.value) || {}).name || "?") + "." }] } : x)))}>
                {!owner && <option value="">— unassigned, pick —</option>}
                {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Sel>
            </div>
          </div>
        </div>
        {(c.custom || []).length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Custom fields</p>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
              {c.custom.map((cf, i) => (
                <div key={i} className="flex gap-2 text-sm"><span className="text-slate-400 flex-none">{cf.k}:</span><span className="text-slate-800">{cf.v}</span></div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <SectionTitle right={<Btn size="sm" kind="primary" onClick={() => setNewDeal(true)}><Plus size={13} /> New deal</Btn>}>Deals</SectionTitle>
          {myDeals.length === 0 ? <p className="text-sm text-slate-400">No deals yet. Start one to put this company on the board.</p> : (
            <div className="space-y-2">
              {myDeals.map((d) => {
                const o = users.find((u) => u.id === d.ownerId);
                return (
                  <button key={d.id} onClick={() => setTab("pipeline")} className="w-full text-left border border-slate-200 rounded-md px-3 py-2 hover:border-blue-500 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-400">{d.did}</span>
                      {d.lost ? <Chip color="red">Lost</Chip> : <Chip color="blue">{stageName(d.stage)}</Chip>}
                    </div>
                    <DealProduct deal={d} className="mt-0.5" />
                    <div className="flex items-center justify-between mt-1">
                      <span className="font-mono text-sm tabular-nums">{fmtINRc(d.value)}</span>
                      <span className="text-xs text-slate-500">{o ? o.name : ""}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <SectionTitle>Activity & history</SectionTitle>
          <div className="flex gap-2 mb-3">
            <Input placeholder="Add a note — call outcome, gossip, anything useful" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addNote()} />
            <Btn onClick={addNote}><Plus size={14} /></Btn>
          </div>
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {[...(c.activity || [])].reverse().map((a, i) => {
              const by = users.find((u) => u.id === a.by);
              return (
                <div key={i} className="text-sm border-l-2 border-slate-200 pl-3">
                  <p className="text-slate-800 whitespace-pre-wrap">{a.text}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{by ? by.name : "?"} · {fmtDate(a.at)}{fmtTime(a.at) ? " · " + fmtTime(a.at) : ""}</p>
                </div>
              );
            })}
            {(c.activity || []).length === 0 && <p className="text-sm text-slate-400">Nothing logged yet.</p>}
          </div>
        </div>
      </div>

      {/* ── RFQ links: requirement gathering, straight from the client ── */}
      <ContactsCard me={me} company={c} data={data} />
      {(data.rfq || []).some((l) => l.companyId === c.id) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
          <SectionTitle right={<Chip color="purple"><Send size={11} /> the client fills it, you read it</Chip>}>RFQ input status</SectionTitle>
          <div className="space-y-1.5">
            {(data.rfq || []).filter((l) => l.companyId === c.id).map((l) => <RfqLinkRow key={l.id} l={l} />)}
          </div>
        </div>
      )}

      {/* ── sanctioning: this company's requests to ULM, with live status ── */}
      {(data.requests || []).some((r) => r.companyId === c.id) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
          <SectionTitle right={<Chip color="blue"><Rocket size={11} /> sales.requests → core.intake → ULM</Chip>}>Sanctioning</SectionTitle>
          <div className="space-y-1.5">
            {(data.requests || []).filter((r) => r.companyId === c.id)
              .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1))
              .map((r) => (
                <div key={r.id} className="flex items-start gap-2 text-sm border border-slate-200 rounded-md px-3 py-2">
                  <Chip color={r.status === "accepted" ? "green" : r.status === "rejected" ? "red" : r.status === "submitted" ? "blue" : "slate"}>
                    {r.status === "submitted" ? "with ULM" : r.status}
                  </Chip>
                  <div className="min-w-0 mr-auto">
                    <p className="text-slate-800">{r.title}</p>
                    {((r.requirement || {}).unknowns || []).length > 0 && r.status === "submitted" &&
                      <p className="text-[11px] text-amber-700 mt-0.5">{r.requirement.unknowns.length} open question{r.requirement.unknowns.length === 1 ? "" : "s"} for the client travelled with it</p>}
                    {r.decisionNote && <p className="text-xs text-slate-500 mt-0.5">ULM: {r.decisionNote}</p>}
                  </div>
                  {r.projectId && <Chip color="green">project allocated</Chip>}
                  {["submitted", "accepted"].includes(r.status) && (
                    me.role === "admin"
                      ? <Sel className="w-36 text-xs" value={r.overtake || "pending"}
                          onChange={(e) => { const v = e.target.value; setRequestOvertake(r.id, v); r.overtake = v; bump((x) => x + 1); }}>
                          <option value="pending">overtake: pending</option>
                          <option value="full">full overtake</option>
                          <option value="semi">semi overtake</option>
                        </Sel>
                      : <Chip color={r.overtake === "full" ? "purple" : r.overtake === "semi" ? "blue" : "slate"}>
                          {r.overtake === "full" ? "full overtake" : r.overtake === "semi" ? "semi overtake" : "overtake: pending"}
                        </Chip>
                  )}
                  <span className="text-[11px] font-mono text-slate-400 flex-none">{fmtDate(r.submittedAt)}</span>
                </div>
              ))}
          </div>
        </div>
      )}

      </>)}

      {ctab === "comms" && <CommsTab me={me} company={c} data={data} saveTasks={saveTasks} saveCompanies={saveCompanies} saveDeals={saveDeals} />}

      {ctab === "research" && (
        <div className="mt-4 space-y-4">
          <ResearchCard me={me} company={c} data={data} saveCompanies={saveCompanies} />
          <div className="grid lg:grid-cols-2 gap-4 items-start">
            <DriveIntel me={me} company={c} data={data} saveCompanies={saveCompanies} />
            <DriveCard company={c} />
          </div>
        </div>
      )}

      {ctab === "deals" && <CompanyDealsTab me={me} company={c} data={data} saveDeals={saveDeals} saveTasks={saveTasks} onNew={() => setNewDeal(true)} />}

      {/* RFQ — shared or not; opened or not; filled how much; the answers */}
      {ctab === "rfq" && (() => {
        const links = (data.rfq || []).filter((l) => l.companyId === c.id)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        return (
          <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
            <SectionTitle right={<Btn size="sm" kind="primary" onClick={() => setRfqing(true)}><Send size={12} /> New RFQ link</Btn>}>
              RFQ forms shared with {c.name}
            </SectionTitle>
            {links.length === 0 && (
              <Empty icon={Send} title="No RFQ form shared yet" sub="Create the link and send it — the client fills a two-minute chat form, and every answer shows up here as they type." action={<Btn kind="primary" onClick={() => setRfqing(true)}><Send size={14} /> Create the link</Btn>} />
            )}
            <div className="space-y-3">
              {links.map((l) => {
                const p = l.response || {};
                const total = Number(p._total) || 9;
                const answered = l.status === "submitted" ? total : Math.min(Number(p._answered) || 0, total);
                const pct = Math.round((answered / total) * 100);
                // Five stages, not four: sanctioning is the form's last one,
                // and this tab is where the salesperson comes to see how far
                // the client got.
                const stageN = p._sanction ? 4 : l.status === "submitted" ? 3 : answered > 0 ? 2 : l.status === "opened" ? 1 : 0;
                const who = data.users.find((u) => u.id === l.createdBy);
                return (
                  <div key={l.id} className="border border-slate-200 rounded-xl p-4">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <p className="font-medium text-sm text-slate-900 mr-auto">
                        {l.contactName ? "Sent to " + l.contactName : (l.title || "RFQ form")}
                        <span className="font-mono text-[11px] text-slate-400 ml-2">{fmtDate(l.createdAt)}{who ? " · by " + who.name : ""}</span>
                      </p>
                      <Chip color={l.status === "submitted" ? "green" : stageN === 2 ? "amber" : l.status === "opened" ? "purple" : "blue"}>
                        {l.status === "submitted" ? "SUBMITTED" : stageN === 2 ? "FILLING · " + pct + "%" : l.status === "opened" ? "OPENED" : "SENT"}
                      </Chip>
                      {p._sanction && <Chip color="purple"><Rocket size={11} /> SANCTION APPLIED</Chip>}
                      {/* Copyable at every stage — after submitting, the chat
                          is still live for the sanctioning stage, so this is
                          exactly the link a client asks to have resent. */}
                      <button onClick={() => navigator.clipboard?.writeText(rfqUrl(l.id))} className="text-xs text-blue-600 hover:underline flex items-center gap-1"><Copy size={11} /> copy link</button>
                    </div>
                    {/* the journey: sent → opened → filling → submitted → sanction */}
                    <div className="flex items-center gap-1.5 mt-3">
                      {["Sent", "Opened", "Filling", "Submitted", "Sanction"].map((s, i) => (
                        <React.Fragment key={s}>
                          <span className={cls("text-[10.5px] font-semibold uppercase tracking-wide", i <= stageN ? "text-blue-700" : "text-slate-300")}>{s}</span>
                          {i < 4 && <span className={cls("h-px flex-1", i < stageN ? "bg-blue-400" : "bg-slate-200")} />}
                        </React.Fragment>
                      ))}
                    </div>
                    <div className="flex items-center gap-2.5 mt-2.5">
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className={cls("h-full", l.status === "submitted" ? "bg-green-500" : "bg-blue-500")} style={{ width: pct + "%" }} />
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">{answered}/{total} answered</span>
                    </div>
                    {answered > 0 && (
                      <div className="mt-3 border-t border-slate-100 pt-2.5 grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
                        {[["name", "Name"], ["need", "Requirement"], ["services", "Services"], ["qty", "Quantity"], ["timeline", "Timeline"], ["budget", "Budget"], ["docs", "Can share"], ["email", "Email"], ["phone", "Phone"], ["notes", "Notes"]].map(([k, label]) => {
                          const v = Array.isArray(p[k]) ? p[k].join(", ") : p[k];
                          if (!v) return null;
                          return (
                            <div key={k} className={k === "need" || k === "notes" ? "sm:col-span-2" : ""}>
                              <p className="text-[10.5px] text-slate-400 uppercase tracking-wide">{label}</p>
                              <p className="text-[13px] text-slate-800 leading-snug">{String(v)}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400 mt-3">Only two ways in: this tab needs a sales sign-in, and the client's unique link is their key — the form works for nobody else, and the anon database key has no access to it at all.</p>
          </div>
        );
      })()}

      {ctab === "ask" && <div className="mt-4"><CompanyAssistant me={me} company={c} data={data} saveCompanies={saveCompanies} saveTasks={saveTasks} /><WorkLogCard company={c} users={users} /></div>}

      {editing && <CompanyModal me={me} data={data} company={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSave={upsert} />}
      {newDeal && <NewDealModal me={me} data={data} fixedCompany={c} onClose={() => setNewDeal(false)} onCreate={createDeal} />}
      {minting && <MintIdModal company={c} data={data} onClose={() => setMinting(false)} saveCompanies={saveCompanies} me={me} />}
      {applying && <ProjectIdModal me={me} data={data} company={c} deal={myDeals.find((d) => !d.lost)} onClose={() => setApplying(false)} onSubmitted={onRequestSubmitted} />}
      {rfqing && <RfqLinkModal me={me} data={data} company={c} deal={myDeals.find((d) => !d.lost)} onClose={() => setRfqing(false)} saveDeals={saveDeals} />}
    </div>
  );
}

/* Mint the official EB-C-YY-nnnn (SOP v2.0). The industry and size no longer
   live inside the ID — they travel to the master register as Sector and Org
   Size columns instead. Minting also files the Clients-tab row and the
   client folder, in that order (Law 6). */
function MintIdModal({ company: c, data, onClose, saveCompanies, me }) {
  const { companies } = data;
  const [ind, setInd] = useState(c.industry || "");
  const [size, setSize] = useState(c.orgSize || "ML");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // Migrating a client who already has filing: attach that folder rather
  // than letting find-or-create make an empty one under the new id.
  const [folder, setFolder] = useState("");
  const [noFolder, setNoFolder] = useState(false);
  // The pre-flight: every reason a mint can refuse, named before the button
  // is pressed — the migration, the service account, the register sheet.
  const [health, setHealth] = useState(null);
  useEffect(() => {
    (async () => {
      const [mig, st] = await Promise.all([sopMigrationPresent(), registerStatus()]);
      setHealth({ mig, st: st || {} });
    })();
  }, []);
  const healthRows = health ? [
    ["Migration 30 (the ID mint)", health.mig, health.mig ? "ready" : "NOT RUN — paste the fresh RUN-THIS-phase4.sql (steps 23–30) into the Supabase SQL editor"],
    ["Drive service account", !!health.st.connected, health.st.connected ? "connected" :
      health.st.error ? String(health.st.error) :
      health.st.service_account_json === "missing" ? "GOOGLE_SERVICE_ACCOUNT_JSON missing in Vercel" :
      health.st.service_account_json === "unparseable" ? "GOOGLE_SERVICE_ACCOUNT_JSON is set but unparseable" :
      health.st.root_folder_id === "missing" ? "DRIVE_ROOT_FOLDER_ID missing in Vercel" : "not connected"],
    ["Master register sheet", !!health.st?.register?.found, health.st?.register?.found
      ? "found — “" + health.st.register.name + "”"
      : health.st.connected
        ? "NOT FOUND — share “" + ((health.st.register && health.st.register.name) || "Eb-Master_Register") + "” (Editor) with " + (health.st.email || "the service account")
        : "checked after the service account connects"],
  ] : null;
  const healthOk = health && health.mig && (health.st.connected ? !!health.st?.register?.found : !health.st.error);
  const mint = async () => {
    setBusy(true); setErr("");
    const cid = await mintSopId(c.id, size);
    if (!cid) { setBusy(false); setErr("Minting failed — check connection (run 30-sop-ids.sql if it hasn't been)."); return; }
    const notes = ["Official client ID minted: " + cid];
    const reg = await registerClient({
      clientId: cid, legacyId: c.official ? (c.legacyCid || "") : (c.cid || ""),
      name: c.name, sector: ind || c.industry || "", orgSize: size,
      addedBy: me.name, poc: c.contactPerson || "", notes: c.whatTheyDo || "",
      existingFolder: folder.trim(), skipFolder: noFolder,
    });
    if (reg?.error) { setBusy(false); setErr(reg.error); return; }
    if (reg?.registered) notes.push("Master register: client row added.");
    if (reg?.duplicate) notes.push("Master register already holds " + cid + " — row kept as is.");
    if (reg?.folderLink) notes.push(reg.adopted
      ? "Existing Drive folder attached: " + (reg.folderName || "the one you named") + "."
      : "Client folder created: " + cid + " — " + c.name);
    (reg?.warnings || []).forEach((w) => notes.push("Filing warning: " + w));
    setBusy(false);
    saveCompanies(companies.map((x) => x.id === c.id
      ? { ...x, cid, official: true, orgSize: size, industry: ind || x.industry, legacyCid: x.official ? x.legacyCid : x.cid,
          activity: [...(x.activity || []), ...notes.map((text) => ({ at: nowTS(), by: me.id, text }))] }
      : x));
    onClose();
  };
  return (
    <Modal title="Mint official client ID" onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={mint}>{busy ? <Loader2 size={14} className="animate-spin" /> : <BadgeCheck size={14} />} Mint EB-C-{String(new Date().getFullYear()).slice(-2)}-…</Btn></>}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">SOP v2.0: <span className="font-mono">EB-C-YY-nnnn</span>, one independent serial per year, minted above whatever the master register already holds. The row lands in the register first, the client folder second, and the folder link is filed back into the row. This cannot be undone or retyped; the old working ID ({c.cid || "none"}) stays on record in the Legacy ID column.</p>
        {healthRows && (
          <div className={cls("rounded-md border px-3 py-2 space-y-1", healthOk ? "border-green-200 bg-green-50/40" : "border-amber-300 bg-amber-50/60")}>
            {healthRows.map(([label, ok, detail]) => (
              <p key={label} className="text-[11px] flex items-start gap-1.5">
                {ok ? <CheckCircle2 size={12} className="text-green-600 mt-px flex-none" /> : <AlertTriangle size={12} className="text-amber-600 mt-px flex-none" />}
                <span><span className="font-semibold text-slate-700">{label}:</span> <span className={ok ? "text-slate-500" : "text-amber-800"}>{detail}</span></span>
              </p>
            ))}
            {!healthOk && <p className="text-[11px] text-amber-800">Until every line is green the mint refuses — it will not issue an ID the register can't record.</p>}
          </div>
        )}
        <Field label="Sector (for the register)">
          <Sel value={ind} onChange={(e) => setInd(e.target.value)}>
            <option value="">— pick —</option>
            {INDUSTRIES.map(([n, l]) => <option key={n} value={l}>{l}</option>)}
          </Sel>
        </Field>
        <Field label="Org size (for the register)" req>
          <Sel value={size} onChange={(e) => setSize(e.target.value)}>
            {ORG_SIZES.map(([k, l]) => <option key={k} value={k}>{k} — {l}</option>)}
          </Sel>
        </Field>
        <div className="border border-slate-200 rounded-lg p-3">
          <Lbl>Drive folder</Lbl>
          <p className="text-[11px] text-slate-500 mt-0.5 mb-2">Moving an existing client across? Point at the folder they already have — otherwise a second, empty one gets created under the new ID.</p>
          <Field label="Existing folder (paste the Drive link, or its exact name)">
            <Input value={folder} disabled={noFolder} placeholder="https://drive.google.com/drive/folders/…  or  Aerem"
              onChange={(e) => setFolder(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 mt-2 text-xs text-slate-600">
            <input type="checkbox" checked={noFolder} onChange={(e) => setNoFolder(e.target.checked)} />
            Don't touch Drive at all — file the register row only
          </label>
        </div>
        {err && <p className="text-xs text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}

function NewDealModal({ me, data, fixedCompany, onClose, onCreate }) {
  const { users, companies } = data;
  const [companyId, setCompanyId] = useState(fixedCompany ? fixedCompany.id : (companies[0] ? companies[0].id : ""));
  const [value, setValue] = useState("");
  const [product, setProduct] = useState("");
  /* One list, used for both the options and the default. Picking the default
     out of a different set than the dropdown offers is how a <Sel> ends up
     showing one name and holding another. */
  const owners = users.filter((u) => u.active !== false);
  const [ownerId, setOwnerId] = useState(
    me.role === "agent" ? me.id
      : (owners.find((u) => u.role === "agent") || owners.find((u) => u.id === me.id) || owners[0] || me).id);
  const canPickOwner = me.role !== "agent";
  return (
    <Modal title={fixedCompany ? "New project · " + fixedCompany.name : "New deal"} onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={!companyId} onClick={() => onCreate(value, ownerId, companyId, product.trim())}><Check size={15} /> Create deal</Btn>
      </>}>
      <div className="space-y-3">
        <Field label="Company" req>
          {fixedCompany ? <Input value={fixedCompany.name} disabled />
            : <Sel value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.cid})</option>)}
              </Sel>}
        </Field>
        <Field label="What are we building?" req hint="Two or three words — it shows under the company name on every board, and it is how several projects on one client are told apart.">
          <Input value={product} maxLength={PRODUCT_MAX} onChange={(e) => setProduct(e.target.value)} placeholder="e.g. patient monitor" />
        </Field>
        {/* min=0 and the wheel guard are both load-bearing: an empty number
            input takes one ↓ or one scroll of the page while the cursor is
            over it and silently becomes -1. That is where EB-D-0024's ₹-1
            came from — nobody typed it. */}
        <Field label="Estimated value (₹)" hint="Leave it blank if you do not know yet — blank means zero, not unknown-and-guessed.">
          <Input type="number" min="0" step="10000" value={value} placeholder="e.g. 1500000"
            onChange={(e) => setValue(e.target.value)}
            onWheel={(e) => e.currentTarget.blur()} />
        </Field>
        {/* ANY ACTIVE PERSON, which is what every other people-picker in this
            app already offers — the deal room's own owner and secondary-owner
            pickers included (4168, 4176). This one filtered on role instead,
            so admins and finance were missing from the list while being
            perfectly valid owners everywhere else: a deal could be handed to
            them from the deal room but never created under them here, and the
            name simply was not in the dropdown to explain why.

            It also removed a real failure. `ownerId` defaults to the first
            agent, and a <Sel> whose value matches no <option> displays the
            first option while state still holds the other id — so the deal
            was created under someone the person never saw selected. With the
            list and the default now drawn from the same set, that cannot
            happen. Inactive people stay out, here and everywhere else. */}
        <Field label="Deal owner">
          <Sel value={ownerId} onChange={(e) => setOwnerId(e.target.value)} disabled={!canPickOwner}>
            {owners.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Sel>
        </Field>
        <p className="text-xs text-slate-500">New deals always start at <span className="font-medium">Lead</span>. Every stage move after this goes through the AI gate — no silent drags.</p>
      </div>
    </Modal>
  );
}

/* ============================================================
   PIPELINE + AI STAGE GATE
   ============================================================ */

/* ============================================================
   THE PIPELINE BRAIN — judged temperature, the commitment alarm,
   and each deal's own stage plan. (23-pipeline-brain.sql)
   ============================================================ */

/* Temperature is decided against written criteria, never on vibes. */
const TEMP_CRITERIA = [
  "cold — no client response yet, or polite replies with no intent; we are chasing.",
  "warm — the client is responding with intent: asked questions, shared requirements or specs, agreed to a meeting, named people or dates.",
  "rfq  — the requirement is being gathered formally: an RFQ link was sent or the client is filling in / has submitted their requirement.",
  "hot  — the client is driving: asking for commercials, timelines or next steps; negotiating; internal approvals in motion; a PO is being discussed.",
].join("\n");

const PHASES = [
  ["cold", "Cold", "No real client response yet — we are reaching out."],
  ["warm", "Warm", "The client is responding with intent: questions, meetings, requirements."],
  ["rfq", "RFQ", "Requirement being gathered — link sent / input received. ULM decides the overtake here."],
  ["hot", "Hot", "The client is driving to commercials: pricing, timelines, negotiation."],
  ["won", "Closed Won", "PO in hand. The project moves to delivery."],
  ["lost", "Closed Lost", "Decided against us — post-mortem on record."],
];
const tempColor = (t) => (t === "hot" ? "red" : t === "rfq" ? "purple" : t === "warm" ? "amber" : "blue");

/* WHAT "COMMITTED" MEANS now lives in src/lib/scope.ts beside the rest of
   the per-deal scoping rules, where it is unit-tested: an assigned task IS
   the commitment, so the panel reads the task list instead of sitting next
   to it contradicting it. The alarm stays RED only for "a date you
   committed to has passed", never a generic clock.                        */

/* The commitment in one line, for a table cell or a board card. There is
   nothing but the tasks to print now — the deal's own next_step sentence
   was the second description of the same thing, and it is gone. */
function commitLine(d, ns) {
  if (!ns || !ns.tasks) return "";
  return ns.tasks + " task" + (ns.tasks === 1 ? "" : "s") + " assigned" + (ns.due ? " · by " + fmtDate(ns.due) : "");
}

const tempSystem = (deal, comp, evidence, contacts) => [
  "You judge the TEMPERATURE of a sales deal at Elecbits (electronics ODM/EMS). Temperature measures the CLIENT's live intent — not our effort, not how nice the notes sound.",
  "THE CRITERIA:\n" + TEMP_CRITERIA,
  dealIdentity(deal, comp, contacts),
  "DEAL: " + (deal.did || "") + " · " + (comp ? comp.name : "unlinked") + " · stage " + stageName(deal.stage) + " · value ₹" + (deal.value || 0),
  /* How long it has sat where it is. Without this the model cannot tell a
     reading set yesterday from one set three months ago, and a deal that was
     warm when someone last pressed the button stays warm for as long as
     nobody presses it again. */
  "CURRENT READING: " + (deal.temperature || "cold")
    + (deal.temperatureAt ? " · set " + fmtDate(deal.temperatureAt) + ", " + daysBetween(deal.temperatureAt, nowTS()) + " days ago" : " · never assessed")
    + (deal.temperatureWhy ? " (" + deal.temperatureWhy + ")" : "") + ". Today is " + localISO() + ".",
  "THE EVIDENCE (recent touches, tasks, commitments — newest first):\n" + (evidence || "(nothing on record)"),
  /* ─── WHY THIS LIST EXISTS ───────────────────────────────────────────────
     The criteria above are definitions; this is how to apply them. A deal
     with an RFQ on file and a PO being chased was reading `warm` for months,
     because the prompt's only instruction about movement was "if the evidence
     is too thin to move the reading, keep it" — which is a thumb on the scale
     for never moving. The signals that decide a phase are named here
     explicitly, and so is the rule that quiet is not a demotion: a PO you are
     waiting on is the hottest a deal gets, however long the wait.          */
  "WHAT DECIDES IT — read these signals literally, wherever they appear (a logged touch, an open task's wording, the project context):\n"
    + "• A PO discussed, awaited, promised, chased, or about to land; commercials or pricing being negotiated; the client's internal approval in motion ⇒ hot.\n"
    + "• An RFQ sent to them, received from them, being filled in, or submitted; the requirement being gathered formally ⇒ at least rfq.\n"
    + "• Neither of those, but the client is answering with questions, specs, named people or dates ⇒ warm.\n"
    + "• Nothing from the client on record ⇒ cold, however busy our side looks.\n"
    + "Take the HIGHEST signal the evidence supports, not the average of them. A deal does NOT cool because things have gone quiet — only new evidence that the client has backed off moves a reading down, and a long wait for a promised PO is still hot.",
  "Judge ONLY from the evidence; never invent a signal that is not written there. If nothing in the evidence supports a different reading, keep the current one and say why.",
  "Reply with ONLY this one line, nothing before or after it: TEMP_JSON {\"temperature\":\"cold|warm|rfq|hot\",\"why\":\"one sentence naming the evidence that decides it\",\"changed\":true}",
].join("\n");

const planSystem = (deal, comp, req, evidence) => [
  "You lay out the plan for one sales deal at Elecbits as EXACTLY THREE CLEAR STAGES — the three outcomes between where this deal is now and a PO. Every deal is different; name the stages for THIS deal.",
  "Under each stage, decide the ACTIVITIES yourself — 3 to 5 concrete actions that get that stage done ('Send the RFQ link to Rahul', 'Price the pilot BOM'), phrased so a person can do them. These are what the Scrum Master will question the salesperson on.",
  "DEAL: " + (deal.did || "") + " · " + (comp ? comp.name : "") + " · phase " + (deal.temperature || "cold") + " · value ₹" + (deal.value || 0),
  req ? "THE REQUIREMENT:\n" + req : "",
  "WHAT HAS HAPPENED SO FAR:\n" + (evidence || "(nothing on record)"),
  "The first stage reflects where the deal ACTUALLY is (work already done is not re-planned). Dates only when the evidence names one.",
  "Reply with ONLY: PLAN_STAGES_JSON {\"summary\":\"one line on the route to the PO\",\"stages\":[{\"name\":\"...\",\"status\":\"done|active|pending\",\"end\":\"YYYY-MM-DD or empty\",\"activities\":[\"...\"]}]} — exactly 3 stages.",
].join("\n");

const reqSystem = (comp) => [
  "You are the requirement analyst on the Elecbits Sales OS. A salesperson pastes everything they have about a client request — emails, call notes, a transcript. Your job: structure the REQUIREMENT so it can be sanctioned, and name what is still unknown.",
  "CLIENT: " + comp.name + (comp.whatTheyDo ? " — " + comp.whatTheyDo : "") + (comp.industry ? " · " + comp.industry : ""),
  "Be exact about quantities, specs, standards and dates that appear in the text. NEVER invent a spec, a quantity or a date that is not there — missing facts go in `unknowns`, phrased as the exact question to ask the client.",
  "kind: odm = we design and build; boxbuild = assemble/integrate to their design; product = our existing product line. Pick from the work described.",
  "Reply with ONLY: REQ_JSON {\"what\":\"two or three sentences: what the client actually needs\",\"kind\":\"odm|boxbuild|product\",\"services\":[\"the concrete services involved, e.g. PCB design, firmware, enclosure, certification, assembly\"],\"specs\":[\"each hard requirement stated in the text\"],\"qty\":\"number or empty\",\"timeline\":\"what they said about when, or empty\",\"budget\":\"what they said about money, or empty\",\"unknowns\":[\"the questions still to ask the client\"],\"title\":\"short request title\"}",
].join("\n");

/* Everything recent and factual about a deal, for the AI to judge from. */
/* Which deal the AI is looking at. Without this every prompt about a
   Schneider Electric deal reads identically, and the model happily writes a
   next step about the wrong product. The deal's own context and its own
   contact are the grounding that makes the difference concrete. */
/* How much of the context box reaches a prompt. One constant, so the limit
   the UI warns about and the limit the prompt applies cannot drift apart —
   which is the only way a truncation warning is worth having. */
const CONTEXT_TO_AI = 6000;

const dealIdentity = (d, comp, contacts) => {
  const poc = dealContact(d, comp, contacts);
  return [
    "THIS DEAL: " + (d.did || "") + (dealProduct(d) ? " — " + dealProduct(d) : "")
      + " · client " + ((comp && comp.name) || "unknown") + ".",
    /* 6000, not 1200. A project brought in from before the tool existed —
       Ola Electric, say — arrives with a year of history, and this box is
       where it gets typed. The box took all of it, saved all of it and
       showed all of it back; this line then handed the model the first
       paragraph and nothing said so. The reported symptom was the model
       advising a first-contact task on a project already a year in,
       which is exactly what it would do having read only the opening. */
    d.context ? "WHAT THIS PROJECT IS, AND WHAT HAS ALREADY HAPPENED ON IT:\n"
      + String(d.context).slice(0, CONTEXT_TO_AI)
      + (String(d.context).length > CONTEXT_TO_AI ? "\n…[the rest is cut — say so if the answer depends on it]" : "") : "",
    /* How old the thing is, because "created today" and "running since
       March" need different next steps and the model cannot tell from a
       context paragraph which it is reading. */
    d.createdAt ? "ON THE BOARD SINCE: " + fmtDate(d.createdAt) : "",
    poc ? "THIS PROJECT'S CONTACT: " + contactLine(poc)
          + (poc.inherited ? " (the company's general contact — this project has no named person yet)" : "") : "",
    "This client may have OTHER projects running with other contacts and other requirements."
      + " Everything above and below is about THIS project only, and your answer must be about THIS project only —"
      + " never name another product, another contact or another project's work unless the user raises it.",
  ].filter(Boolean).join("\n");
};

function dealEvidence(deal, comp, tasks, touches, commits, deals) {
  const lines = [];
  /* 25, not 10. Ten is plenty for a deal opened last week and nowhere near
     enough for one imported with its back-history logged call by call —
     there the ten newest are the tail of the story and the model never
     sees how it started. These are one short line each; 25 of them is a
     paragraph, not a database. */
  for (const t of (touches || []).filter((x) => belongsToDeal(x, deal, deals)).slice(0, 25)) {
    const w = t.ai || {};
    lines.push(fmtDate(t.at) + " " + t.kind + " (" + (t.direction === "in" ? "they came to us" : "we reached out") + "): "
      + (t.subject || "") + (w.temperature ? " · write-up read " + w.temperature : "")
      + ((w.clientSaid || []).length ? " · client said: " + w.clientSaid.slice(0, 2).join("; ") : ""));
  }
  for (const cm of (commits || []).filter((x) => x.status === "open").slice(0, 6))
    lines.push("open promise (" + cm.side + "): " + cm.what + (cm.due ? " by " + fmtDate(cm.due) : ""));
  const open = (tasks || []).filter((t) => t.status !== "done" && belongsToDeal(t, deal, deals));
  if (open.length) lines.push("open tasks: " + open.slice(0, 5).map((t) => t.title).join(" · "));
  const hist = (deal.history || []).slice(-8);
  for (const h of hist) lines.push("stage " + (h.from ? stageName(h.from) + "→" : "") + stageName(h.to) + " " + fmtDate(h.at) + (h.summary ? ": " + String(h.summary).slice(0, 120) : ""));
  return lines.join("\n");
}

/* What a deal is FOR, in the two or three words a salesperson would say.
   One company can have several deals running at once — without this the
   cards read as the same company twice and only the deal code tells them
   apart, which nobody scans as meaning. Kept short on purpose: a label for
   a column, not a description. */
/* ─── WHAT ACTUALLY HAPPENED, FOR AN AI TO READ ────────────────────────────
   Every assistant was answering "what is happening with X?" out of the CRM
   fields — stage, owner, value, stale days, profile completeness — because
   that is all the snapshot carried. A call logged an hour earlier was not in
   the prompt at all, so the honest answer it gave ("nothing on record") was
   wrong about the record and right about its own context.

   This is the touch log in the fewest characters that still say something:
   when, which company, how, which way, and the line the salesperson wrote.
   Bounded, because a prompt is not a database.                            */
function touchLines(touches, companies, limit = 40) {
  const name = (id) => (companies || []).find((c) => c.id === id);
  return (touches || []).slice(0, limit).map((t) => {
    const c = name(t.companyId);
    const said = String(t.subject || t.body || "").replace(/\s+/g, " ").trim();
    return fmtDate(t.at) + " · " + (c ? c.name : "unknown company")
      + " · " + (t.kind || "touch") + " (" + (t.direction === "in" ? "they came to us" : "we reached out") + ")"
      + (t.contactName ? " with " + t.contactName : "")
      + (said ? " — " + said.slice(0, 240) : "");
  }).join("\n");
}

/* Two bits of text naming the same piece of work. Used to stop one promise
   becoming both a commitment and a separate task that says the same thing. */
const sameish = (a, b) => {
  const n = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const [x, y] = [n(a), n(b)];
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

/* stepTaskOf, canEditStep and VITE_STEP_EDITOR lived here. They existed to
   say which task was "the step" and who could change that — a question
   that stops existing once the step and the task are one thing. The next
   action on a deal is a task on that deal, and it is the whole list that
   matters, not one anointed row.                                         */

const PRODUCT_MAX = 40;
const dealProduct = (d) => String((d && d.product) || "").trim();

/* ─── THE ONE FORM FOR WRITING A TASK ──────────────────────────────────────
   There were two, and that was the real duplication — not the two buttons.
   The deal room's asked for a title, a person and a date; My Tasks' asked
   for a title, a COMPANY, a date and a person, and had no way to name a
   project at all. Two forms disagreeing about what a task is, drifting
   apart every time one of them was touched.

   One component, two shapes:

     stacked  the New task dialog — company and project are asked for
     compact  one line inside a deal room, where both are already known,
              so it asks only what is left

   `scope` carries {companyId, dealId}: pass it and the two selects vanish
   because the answer is not in doubt.                                     */
function TaskFields({ f, setF, users, companies, deals, me, scope, compact, onSubmit }) {
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  // Only live projects: nobody assigns work to a deal that is closed or lost.
  const live = (deals || []).filter((x) => x.companyId === f.companyId && !x.lost && x.stage !== "po");
  const people = (users || []).filter((u) => u.active !== false);
  const canPick = me.role !== "agent";

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 pt-1.5">
        <Plus size={12} className="text-slate-300 flex-none" />
        <input value={f.title} placeholder="Add a task… (+ on a task adds a sub-task under it)"
          onChange={set("title")} onKeyDown={(e) => { if (e.key === "Enter") onSubmit(); }}
          className="text-[12.5px] flex-1 min-w-0 border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none bg-transparent placeholder:text-slate-300 py-0.5" />
        <select value={f.assignee || (scope && scope.ownerId) || me.id} onChange={set("assignee")} title="Who does it"
          className="text-[10px] text-slate-500 border border-slate-200 rounded px-0.5 py-0 bg-transparent flex-none max-w-[7rem] truncate">
          {people.map((u) => <option key={u.id} value={u.id}>{u.name.split(" ")[0]}</option>)}
        </select>
        <input type="date" value={f.due} onChange={set("due")} title="Due"
          className="text-[10px] font-mono text-slate-500 border border-slate-200 rounded px-0.5 py-0 bg-transparent flex-none w-[7.2rem]" />
        <Btn size="sm" disabled={!f.title.trim()} onClick={onSubmit}>Add</Btn>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Field label="Task" req>
        <Input value={f.title} onChange={set("title")} placeholder="Call Rahul about the pilot PO" />
      </Field>
      {!scope && (<>
        <Field label="Company">
          <Sel value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value, dealId: "" })}>
            <option value="">— none —</option>
            {(companies || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Sel>
        </Field>
        {/* The field that was missing. A client with several live projects
            needs to be asked which one, or the task lands on the company
            and shows in none of their deal rooms. */}
        {!!f.companyId && (
          <Field label="Project"
            hint={live.length > 1
              ? "This client has " + live.length + " live projects. Pick one, or leave it company-wide if the task really spans all of them."
              : live.length === 1 ? "The client's only live project — it will be filed there." : ""}>
            {live.length
              ? <Sel value={f.dealId} onChange={set("dealId")}>
                  <option value="">{live.length === 1 ? live[0].did + (dealProduct(live[0]) ? " · " + dealProduct(live[0]) : "") : "— company-wide (all projects) —"}</option>
                  {live.map((x) => <option key={x.id} value={x.id}>{x.did}{dealProduct(x) ? " · " + dealProduct(x) : ""}</option>)}
                </Sel>
              : <p className="text-xs text-slate-400">No live project on this client — the task stays company-wide.</p>}
          </Field>
        )}
      </>)}
      <Field label="Due"><Input type="date" value={f.due} onChange={set("due")} /></Field>
      {canPick && (
        <Field label="Assignee">
          <Sel value={f.assignee} onChange={set("assignee")}>
            {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Sel>
        </Field>
      )}
    </div>
  );
}

/* EXPLORATORY is not a phase — it is something people write in "What are we
   building?", as in "Exploratory Stage (SE France)". No column, no schema:
   the board just needs a way to show only those, so the test reads the same
   field the card prints. "Explore", "exploring" and "exploratory" all count,
   because nobody types one spelling forever. */
const isExploratory = (d) => /\bexplorat|\bexplorin|\bexplore\b/i.test(dealProduct(d));
function DealProduct({ deal, className = "" }) {
  const p = dealProduct(deal);
  if (!p) return null;
  return <p className={cls("text-[11px] text-slate-500 truncate", className)} title={p}>{p}</p>;
}

/* The client's people. One company, several projects, a different person on
   each — so the account keeps a list, and each deal points at whoever owns
   that project. The primary is who you write to when it is not about one
   project in particular. */
function ContactsCard({ me, company: c, data }) {
  const { contacts, setContacts, deals } = data;
  const mine = (contacts || []).filter((x) => x.companyId === c.id);
  const blank = { companyId: c.id, name: "", role: "", email: "", phone: "", isPrimary: false, notes: "" };
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const reload = async () => {
    const fresh = await loadContacts();
    if (fresh && setContacts) setContacts(fresh);
  };
  const save = async () => {
    if (!String(edit.name || "").trim()) { setErr("A contact needs a name."); return; }
    setBusy(true); setErr("");
    const id = await saveContact(edit);
    setBusy(false);
    if (!id) { setErr("Could not save — run 32-deal-contacts.sql if it hasn't been, then try again."); return; }
    await reload(); setEdit(null);
  };
  const remove = async (x) => {
    const on = (deals || []).filter((d) => d.contactId === x.id).length;
    if (!window.confirm("Remove " + x.name + " from " + c.name + "?"
      + (on ? "\n\n" + on + " deal" + (on === 1 ? "" : "s") + " point at them; those fall back to the company contact." : ""))) return;
    if (await deleteContact(x.id, c.id)) await reload();
    else window.alert("Could not remove — check the connection and try again.");
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
      <SectionTitle right={<Btn size="sm" onClick={() => { setEdit({ ...blank, isPrimary: !mine.length }); setErr(""); }}><Plus size={13} /> Add contact</Btn>}>
        People at {c.name}
      </SectionTitle>
      <p className="text-xs text-slate-500 mb-3">Each project can have its own person — pick them in that deal's room. The primary is the default for anything not about one project.</p>
      {mine.length === 0 && !edit && (
        <p className="text-sm text-slate-400">
          {c.contactPerson
            ? "Only the company-wide contact so far: " + c.contactPerson + (c.designation ? " (" + c.designation + ")" : "") + ". Add them here to attach them to a project."
            : "Nobody on file yet."}
        </p>
      )}
      <div className="space-y-2">
        {mine.map((x) => {
          const on = (deals || []).filter((d) => d.contactId === x.id);
          return (
            <div key={x.id} className="border border-slate-200 rounded-md px-3 py-2 flex items-center gap-2.5 flex-wrap">
              <span className="font-medium text-sm text-slate-900">{x.name}</span>
              {x.role && <span className="text-xs text-slate-500">{x.role}</span>}
              {x.isPrimary && <Chip color="blue">primary</Chip>}
              <span className="text-xs text-slate-500 font-mono">{[x.email, x.phone].filter(Boolean).join(" · ")}</span>
              <span className="mr-auto" />
              {on.length > 0 && <span className="text-[11px] text-slate-400">{on.map((d) => dealProduct(d) || d.did).join(", ")}</span>}
              <button onClick={() => { setEdit(x); setErr(""); }} className="text-xs text-blue-600 hover:underline">edit</button>
              <button onClick={() => remove(x)} className="text-slate-300 hover:text-red-600"><Trash2 size={13} /></button>
            </div>
          );
        })}
      </div>
      {edit && (
        <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3 mt-3 space-y-2.5">
          <div className="grid sm:grid-cols-2 gap-2.5">
            <Field label="Name" req><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Designation"><Input value={edit.role} placeholder="e.g. R&D lead" onChange={(e) => setEdit({ ...edit, role: e.target.value })} /></Field>
            <Field label="Email"><Input value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label="Phone"><Input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <div className="sm:col-span-2">
              <Field label="Notes"><Input value={edit.notes} placeholder="what they decide, how they like to be contacted…" onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" checked={!!edit.isPrimary} onChange={(e) => setEdit({ ...edit, isPrimary: e.target.checked })} />
            Primary contact for {c.name} — the default when a deal names nobody
          </label>
          {err && <p className="text-xs text-red-600">{err}</p>}
          <div className="flex items-center gap-2">
            <Btn size="sm" kind="primary" disabled={busy} onClick={save}>{busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save</Btn>
            <Btn size="sm" onClick={() => { setEdit(null); setErr(""); }}>Cancel</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/* The deal's own background. Small and quiet when filled, an invitation when
   empty — and the single highest-value thing anyone can type here, because
   every AI prompt about this deal reads it. */
function DealContext({ deal, onSave }) {
  const [v, setV] = useState(deal.context || "");
  const [open, setOpen] = useState(false);
  useEffect(() => { setV(deal.context || ""); }, [deal.id]);
  const dirty = (deal.context || "") !== v;
  if (!open && !v) {
    return (
      <button onClick={() => setOpen(true)}
        className="w-full text-left text-xs text-amber-800 bg-amber-50/60 border border-amber-200 rounded-lg px-3 py-2 hover:border-amber-400">
        + Say what this project is, and what has already happened on it. Two lines for a new deal; paste the whole back-history for one that started before the tool. Every AI here reads it.
      </button>
    );
  }
  return (
    <div className="border border-slate-200 rounded-lg p-3">
      <Lbl>What this project is, and what has already happened</Lbl>
      <TA value={v} onChange={(e) => setV(e.target.value)}
        onBlur={() => { if (dirty) onSave(v.trim()); }}
        className="min-h-24 mt-1 text-[13px]"
        placeholder={"e.g. Retrofit WiFi dongle for their existing UPS range — 5k units/yr, needs BIS. Different team from the DPB work.\n\n"
          + "For a project that started before this tool: paste the history. Who was spoken to, what was quoted, what was sent, where it stalled. The AI reads this before it suggests anything."} />
      <p className="text-[11px] text-slate-400 mt-1">
        Read by the copilot, the phase kickoff and the next-step suggestions — for this project only.
        {dirty ? " Unsaved — click outside to save." : ""}
      </p>
      {/* TRUNCATION IS NEVER SILENT. The box takes any amount and saves any
          amount; the prompts take the first 6000 characters. Somebody who
          pastes a year of history and is quietly given a paragraph of it
          would have no way to know why the advice is wrong. */}
      {v.length > CONTEXT_TO_AI && (
        <p className="text-[11px] text-amber-700 mt-1">
          {v.length.toLocaleString()} characters saved, but only the first {CONTEXT_TO_AI.toLocaleString()} reach the AI.
          Put the part that decides the next step near the top, or log the older events in Comms instead — those are read separately.
        </p>
      )}
    </div>
  );
}

/* Days spent in each temperature, from the append-only history. */
function tempVelocity(d) {
  const moves = (d.tempHistory || []).slice().sort((a, b) => (a.at < b.at ? -1 : 1));
  const out = { cold: 0, warm: 0, rfq: 0, hot: 0 };
  let cur = "cold", curAt = new Date(d.createdAt || Date.now()).getTime();
  for (const m of moves) {
    const t = new Date(m.at).getTime();
    if (out[cur] !== undefined) out[cur] += Math.max(0, t - curAt);
    cur = m.to; curAt = t;
  }
  const end = d.lost || d.stage === "po" ? new Date(d.updatedAt || Date.now()).getTime() : Date.now();
  if (out[cur] !== undefined) out[cur] += Math.max(0, end - curAt);
  const days = (ms) => Math.round(ms / 86400000);
  return { cold: days(out.cold), warm: days(out.warm), rfq: days(out.rfq), hot: days(out.hot) };
}

/* The freshest RFQ link on a deal (or its company), as a card badge. */
/* How far along one link is — 0 is closed/dead, 5 is the client applied for
   sanctioning. A deal usually has one link; when it has several (a second
   contact, a resend), the deal must report the FURTHEST one. Reporting the
   newest instead would hide a submitted requirement behind a just-sent
   link and tell the salesperson to chase a client who already answered. */
function rfqRank(l) {
  const r = l.response || {};
  if (l.status === "closed") return 0;
  if (r._sanction) return 5;
  if (l.status === "submitted") return 4;
  if ((Number(r._answered) || 0) > 0) return 3;
  if (l.status === "opened") return 2;
  return 1;
}
/* A link with no deal on it (sent before any deal existed, or orphaned when
   a deal was deleted) belongs to the company, not to one deal. Showing it on
   every deal of that company would put one client's answers on three cards.
   It attaches only when there is exactly one deal it could possibly mean. */
function rfqBadgeFor(d, rfq, deals) {
  const soleDeal = !deals || (deals.filter((x) => x.companyId === d.companyId && !x.lost).length === 1);
  const l = (rfq || []).filter((x) => x.dealId === d.id || (!x.dealId && x.companyId === d.companyId && soleDeal))
    .sort((a, b) => (rfqRank(b) - rfqRank(a)) || (a.createdAt < b.createdAt ? 1 : -1))[0];
  if (!l) return null;
  const answered = Number((l.response || {})._answered) || 0;
  const total = Number((l.response || {})._total) || 9;
  return (l.response || {})._sanction ? { label: "RFQ in · sanction applied", color: "green", link: l }
    : l.status === "submitted" ? { label: "RFQ input received", color: "green", link: l }
    // Answered everything and never pressed send: "filling · 100%" reads as
    // "nearly there, leave them alone", when it actually means one nudge
    // closes it. Different state, different words.
    : answered >= total ? { label: "RFQ answered, not sent — nudge them", color: "amber", link: l }
    : answered > 0 ? { label: "RFQ filling · " + Math.round((answered / total) * 100) + "%", color: "amber", link: l }
    : l.status === "opened" ? { label: "RFQ opened, awaiting input", color: "purple", link: l }
    : l.status === "created" ? { label: "RFQ link sent", color: "purple", link: l } : null;
}

/* Closed Won: the PO is the proof — capture its reference and the deal
   settles into the won column, stamped on the record. */
function WonModal({ me, deal: d, deals, saveDeals, companies, saveCompanies, onClose }) {
  const [note, setNote] = useState("");
  const apply = () => {
    setTemperature(d.id, { from: d.temperature || "cold", to: "won", why: note.trim(), decided: "human", kind: "conversion", by: me.id });
    saveDeals(deals.map((x) => (x.id === d.id
      ? { ...x, stage: "po", updatedAt: nowTS(),
          history: [...(x.history || []), { from: x.stage, to: "po", at: nowTS(), by: me.id, summary: "CLOSED WON. " + note.trim() }],
          tempHistory: [...(x.tempHistory || []), { from: d.temperature || "cold", to: "won", why: note.trim(), decided: "human", at: nowTS() }] }
      : x)));
    const c = companies.find((x) => x.id === d.companyId);
    if (c) saveCompanies(companies.map((x) => (x.id === c.id ? { ...x, activity: [...(x.activity || []), { at: nowTS(), by: me.id, text: "Deal " + d.did + " CLOSED WON. " + note.trim() }] } : x)));
    onClose();
  };
  return (
    <Modal title={"Closed Won — " + d.did} onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="success" disabled={note.trim().length < 5} onClick={apply}><Check size={14} /> It's won</Btn>
      </>}>
      <Field label="The PO — reference, value, what was agreed" req hint="This line is the deal's closing record.">
        <TA value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" placeholder="e.g. PO #4471 received, ₹18.5L, 500 units, delivery from Oct" />
      </Field>
    </Modal>
  );
}

/* ── RESEARCH — what we know about this client, written once, kept ─────── */
const researchSystem = (c) => [
  "You write the RESEARCH DOSSIER on a client of Elecbits (Indian electronics ODM/EMS). Work from the record, the conversation history, anything you find in Drive, and general knowledge of the industry — and say plainly what is assumption versus fact.",
  "CLIENT: " + c.name + (c.industry ? " · " + c.industry : "") + (c.city ? " · " + c.city : "") + (c.whatTheyDo ? " — " + c.whatTheyDo : "") + (c.website ? " · " + c.website : ""),
  "Reply with ONLY: RESEARCH_JSON {\"about\":\"3-4 sentences on who they are and how they make money\",\"products\":[\"what they make or sell\"],\"signals\":[\"buying signals and needs visible in the record\"],\"competitors\":[\"who else likely serves them, or empty\"],\"opportunities\":[\"what Elecbits can realistically sell them, sharpest first\"],\"questions\":[\"what we still need to find out\"]}",
].join("\n");

function ResearchCard({ me, company: c, data, saveCompanies }) {
  const { companies } = data;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const r = (c.plan && c.plan.research) || null;
  const generate = async () => {
    setBusy(true); setErr("");
    try {
      let touches = [];
      try { touches = await loadTouches(c.id); } catch (e) {}
      const convo = [{ role: "user", content: "THE RECORD:\n" + JSON.stringify({ contact: c.contactPerson, designation: c.designation, source: c.source, potential: c.potential, custom: c.custom }).slice(0, 2000)
        + "\n\nRECENT CONVERSATIONS:\n" + touches.slice(0, 8).map((t) => fmtDate(t.at) + " " + t.kind + ": " + (t.subject || "") + " — " + ((t.ai || {}).summary || t.body || "").slice(0, 200)).join("\n")
        + "\n\nWrite the dossier. Check the company's Drive folder if useful." }];
      const { reply } = await askWithDrive(researchSystem(c), convo);
      const v = extractMarkedJSON(reply, "RESEARCH_JSON");
      if (!v || !v.about) throw new Error("unparseable");
      const research = { ...v, at: nowTS(), by: me.id };
      saveCompanies(companies.map((x) => (x.id === c.id ? { ...x, plan: { ...(x.plan || {}), research } } : x)));
    } catch (e) { setErr("Research failed — try again."); }
    setBusy(false);
  };
  const Sec = ({ label, items }) => (items || []).length ? (
    <div><Lbl>{label}</Lbl>{items.map((x, i) => <p key={i} className="text-sm text-slate-700 py-0.5">• {x}</p>)}</div>
  ) : null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <SectionTitle right={<Btn size="sm" kind={r ? "default" : "primary"} disabled={busy} onClick={generate}>
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {r ? "Refresh" : "Research this client"}</Btn>}>
        Research
      </SectionTitle>
      {!r && !busy && <p className="text-sm text-slate-400">Nothing yet. The AI reads the record, the conversations and the Drive folder, and writes the dossier — who they are, what to sell them, what to find out.</p>}
      {r && (
        <div className="space-y-3">
          <p className="text-sm text-slate-800">{r.about}</p>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-3">
            <Sec label="What they make" items={r.products} />
            <Sec label="Buying signals" items={r.signals} />
            <Sec label="Competition" items={r.competitors} />
            <Sec label="What Elecbits can sell them" items={r.opportunities} />
          </div>
          <Sec label="Still to find out" items={r.questions} />
          <p className="text-[11px] text-slate-400">researched {fmtDate(r.at)} · treat unverified lines as assumptions</p>
        </div>
      )}
      {err && <p className="text-xs text-red-600 mt-2">{err}</p>}
    </div>
  );
}

/* ── DEALS TAB — what exactly is happening with this client, deal by deal ── */
/* ONE rule for EVERY task generator — copilot, Scrum Master, stage kickoff,
   step button, assistant: never file a near-duplicate of a task already open
   on the same company. Generation behaves the same everywhere. */
const normTitle = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function openTaskDupe(tasks, companyId, title, dealId) {
  const want = normTitle(title);
  if (!want) return true;
  return (tasks || []).some((t) => {
    if (t.status === "done") return false;
    if ((t.companyId || "") !== (companyId || "")) return false;
    // Two projects at one client legitimately share a task title ("send the
    // revised quote"). Only collide within the same deal — or, for a task
    // belonging to no deal, with the other company-level ones.
    if ((t.dealId || "") !== (dealId || "")) return false;
    const have = normTitle(t.title);
    return have === want || have.includes(want) || want.includes(have);
  });
}

/* Every AI conversation about a client lands in ONE work chat log — per
   person, per client, per date (sales.chats). Entries append; nothing is
   clobbered. Attachments log by name, the words stay verbatim. */
function logClientChat(meId, orgId, kind, entries) {
  if (!orgId || !entries || !entries.length) return;
  const date = todayStr();
  loadChat(meId, date, orgId).then((existing) => {
    const add = entries
      .map((m) => {
        // Pasted/uploaded images travel INTO the log as data URIs (bounded),
        // so the work chat log shows the picture, not just a filename.
        const images = (m.atts || [])
          .filter((b) => b && b.type === "image" && b.source && b.source.data && String(b.source.data).length < 1200000)
          .map((b) => "data:" + (b.source.media_type || "image/png") + ";base64," + b.source.data)
          .slice(0, 4);
        return { role: m.role, kind, at: nowTS(),
          content: typeof m.content === "string" ? m.content : (m.display || "(attachment)"),
          ...(images.length ? { images } : {}) };
      })
      .filter((m) => m.content || (m.images && m.images.length));
    return saveChat(meId, date, [...(existing || []), ...add], orgId);
  }).catch(() => { /* the log is best-effort; the conversation itself is not */ });
}

function CompanyDealsTab({ me, company: c, data, saveDeals, saveTasks, onNew }) {
  const { deals } = data;
  const [room, setRoom] = useState(null);
  const mine = deals.filter((d) => d.companyId === c.id)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  const phaseOf = (d) => d.lost ? "lost" : d.stage === "po" ? "won" : (d.temperature || "cold");
  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-sm font-semibold text-slate-800 mr-auto">
          Projects with {c.name}
          <span className="font-mono text-xs text-slate-400 ml-2">{mine.length}</span>
        </p>
        {onNew && <Btn size="sm" kind="primary" onClick={onNew}><Plus size={13} /> Add project</Btn>}
      </div>
      {mine.length === 0 && (
        <Empty icon={Columns} title="No projects yet"
          sub="One client can run several at once — name what each one is for and the board tells them apart."
          action={onNew ? <Btn kind="primary" onClick={onNew}><Plus size={14} /> Add project</Btn> : null} />
      )}
      {mine.map((d) => {
        const ph = phaseOf(d);
        const ns = nextStepState(d, data.tasks, data.deals);
        return (
          <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-sm text-slate-500">{d.did}</span>
              {dealProduct(d) && <span className="text-sm font-medium text-slate-800">{dealProduct(d)}</span>}
              <Chip color={ph === "won" ? "green" : ph === "lost" ? "slate" : tempColor(d.temperature)}>{ph === "won" ? "CLOSED WON" : ph === "lost" ? "CLOSED LOST" : ph.toUpperCase()}</Chip>
              <span className="font-mono text-sm tabular-nums text-slate-800">{fmtINRc(d.value)}</span>
              {rfqBadgeFor(d, data.rfq, data.deals) && <Chip color={rfqBadgeFor(d, data.rfq, data.deals).color}>{rfqBadgeFor(d, data.rfq, data.deals).label}</Chip>}
              <span className="mr-auto" />
              <Btn size="sm" onClick={() => setRoom(d.id)}>Deal Room</Btn>
            </div>
            {d.temperatureWhy && <p className="text-xs text-slate-500 mt-1.5">{d.temperatureWhy}</p>}
            {!d.lost && d.stage !== "po" && (
              ns.key === "overdue"
                ? <p className="text-xs font-semibold text-red-600 mt-1.5 flex items-center gap-1"><AlertTriangle size={12} /> overdue since {fmtDate(ns.due)}: {commitLine(d, ns)}</p>
                : ns.key === "none"
                ? <p className="text-xs text-amber-700 mt-1.5">{ns.unowned ? ns.unowned + " task" + (ns.unowned === 1 ? "" : "s") + " with nobody assigned — not committed" : "nothing committed"}</p>
                : <p className="text-xs text-slate-600 mt-1.5">next: {commitLine(d, ns)}</p>
            )}
            {/* the deal's next tasks — raised by scrums or stage changes,
               completed only from My Tasks */}
            {(() => {
              const open = (data.tasks || []).filter((t) => t.status !== "done" && belongsToDeal(t, d, deals)).slice(0, 5);
              if (!open.length) return null;
              return (
                <div className="mt-2.5 space-y-1">
                  {open.map((t) => {
                    const late = t.due && t.due < todayStr();
                    return (
                      <p key={t.id} className="text-[12px] text-slate-600 flex items-center gap-1.5">
                        <span className={cls("w-1.5 h-1.5 rounded-full flex-none", late ? "bg-red-500" : "bg-slate-300")} />
                        {t.title}
                        {t.due && <span className={cls("font-mono text-[10px]", late ? "text-red-600 font-semibold" : "text-slate-400")}>{late ? "overdue " : ""}{fmtDate(t.due)}</span>}
                      </p>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        );
      })}
      {room && <DealRoom me={me} data={data} deal={room} onClose={() => setRoom(null)} saveDeals={saveDeals} saveTasks={saveTasks} openCompany={() => {}} />}
    </div>
  );
}

/* ── PHASE MOVE CHAT — the big box on every stage change. It digs into the
   sales collateral folder in Drive and asks the right questions for this
   type of client before the card moves. ─────────────────────────────────── */
const phaseMoveSystem = (d, comp, to, ev, split = null, contacts = null) => [
  "You are the STAGE-CHANGE GATE on the Elecbits Sales OS pipeline. A salesperson wants to move a deal to " + to.toUpperCase() + ". Run it like a mature sales manager, not a suggestion machine:",
  "1. OPEN BY ASKING, never by recommending. One or two sharp questions at a time, grounded in what the move means and what the record already shows.",
  /* The criteria come from src/lib/phases.ts, which is also what the red
     panel lists and what the server re-checks. One source, so the gate cannot
     ask for one thing and the panel report another. */
  (split && split.unmet.length)
    ? "WHAT THIS MOVE STILL NEEDS — ask about these and nothing else:\n"
      + split.unmet.map((c, i) => "  " + (i + 1) + ". " + c.need + "\n     Ask: " + c.ask).join("\n")
    : "Every requirement for this phase is already satisfied by the record. Do NOT interrogate — confirm in one line and close.",
  (split && split.met.length)
    ? "ALREADY ESTABLISHED BY THE RECORD — treat as settled and NEVER ask about these:\n"
      + split.met.map((c) => "  · " + c.need).join("\n")
    : "",
  "2. While they answer, quietly use the sales COLLATERAL in Drive — search 'collateral', browse the sales folders — to understand what Elecbits has for THIS type of client (industry, size, what they do). Do NOT list or dump files unprompted.",
  "   Drive and the client's folder are shared by ALL of this client's projects. Anything you find there that belongs to a different project is NOT this project's history: do not attribute it here, and never ask the salesperson which project they meant — the project is named above.",
  "3. Only AFTER their answers give you the real picture: recommend, in a line or two, what to do next and which collateral fits — by file name. The recommendation follows the evidence, never precedes it.",
  "CLIENT: " + comp.name + (comp.industry ? " · " + comp.industry : "") + (comp.orgSize ? " · size " + comp.orgSize : "") + (comp.whatTheyDo ? " — " + comp.whatTheyDo : ""),
  /* dealIdentity is what every other deal-level prompt here uses, and the
     gate was the one that did not. It names the project, quotes its own
     background, names its contact, and ends by saying the client may have
     other projects and that the answer must be about this one only.

     Without it the gate knew the deal CODE and nothing about the project, so
     on a client with two dozen live projects it had to guess which one it was
     looking at — and asked the salesperson to tell it apart from a project
     they had not mentioned. */
  dealIdentity(d, comp, contacts),
  "CURRENT PHASE: " + (d.temperature || "cold") + " · value ₹" + (d.value || 0),
  ev ? "WHAT IS ALREADY ON THE RECORD FOR THIS PROJECT (newest first) — use it, never ask for what is written here:\n" + ev : "",
  "Keep it tight. Sharp and specific beats thorough: reference real names, dates and files from the record.",
  /* The model reports which criteria it believes are now cleared, BY ID. The
     client re-checks that list against the criteria array before the gate
     opens, so a reply that waxes lyrical and names no ids cannot open it. */
  "When — and only when — every requirement above is answered, end your reply with:",
  "PHASE_JSON {\"summary\":\"one line: what the client did that justifies " + to
    + "\",\"share\":\"collateral to send next, by name — or empty\",\"met\":[\"the ids you have now cleared\"],\"unmet\":[{\"id\":\"...\",\"what_is_missing\":\"one line\"}]}",
  "The ids are exactly these: " + ((split && split.unmet.map((c) => c.id).join(", ")) || "(none)")
    + ". If something is still missing, put it in unmet and do NOT claim it in met — the phase stays where it is and the salesperson is told what is outstanding.",
].join("\n");

/* When a deal REACHES a phase, the AI writes what happens next — the next
   step and the phase's first tasks — with no confirmation step. They land in
   the deal, the Scrum Master's book, and My Tasks, where they get completed. */
const stageKickoffSystem = (d, comp, to, ev, contacts) => [
  "The deal with " + (comp ? comp.name : "a client") + " (₹" + (d.value || 0) + ") just reached " + to.toUpperCase() + " on the Elecbits Sales OS. Today: " + todayStr() + ".",
  dealIdentity(d, comp, contacts),
  "THE RECORD (newest first):\n" + (ev || "(thin)"),
  "Write what happens next in this phase. Reply with ONLY one line:",
  'KICKOFF_JSON {"next_step":{"what":"first person, concrete","due":"YYYY-MM-DD"},"tasks":[{"title":"action-first, specific","due":"YYYY-MM-DD"}]}',
  "2 to 4 tasks for THIS phase only, realistic dues within 14 days.",
].join("\n");

/* ─── WHAT TO DO NEXT, PROPOSED ────────────────────────────────────────────
   The prompt for this (stageKickoffSystem) has existed since the pipeline
   brain was built and was never wired up, because the first version wrote the
   tasks unasked: reaching a phase quietly produced four of them, and a move to
   Cold produced "Research X's current project needs" and three neighbours.
   The comment that recorded that decision is still in the file.

   So the tasks are a PROPOSAL. Nothing is written until the salesperson ticks
   it, each row is editable, anything already on the deal under the same title
   is dropped rather than offered twice, and dismissing writes nothing at all. */
function PhaseTasksProposal({ me, deal, comp, to, summary, data, saveTasks, onClose }) {
  const [rows, setRows] = useState(null);     // null = still thinking
  const [err, setErr] = useState("");
  const kicked = useRef(false);

  const openOnDeal = (data.tasks || []).filter((t) => t.dealId === deal.id && t.status !== "done");
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

  useEffect(() => {
    if (kicked.current) return;
    kicked.current = true;
    (async () => {
      try {
        const ev = dealEvidence(deal, comp, data.tasks || [], [], [], data.deals);
        const reply = await askClaude(
          stageKickoffSystem(deal, comp, to, ev + "\nWhat just earned this move: " + summary, data.contacts),
          [{ role: "user", content: "Propose the next actions for " + to + "." }]);
        const v = extractMarkedJSON(reply, "KICKOFF_JSON");
        const have = new Set(openOnDeal.map((t) => norm(t.title)));
        const out = [];
        for (const t of (v && Array.isArray(v.tasks) ? v.tasks : [])) {
          const title = String((t && t.title) || "").trim();
          if (!title || have.has(norm(title))) continue;   // already on the deal
          have.add(norm(title));
          out.push({ title, due: String((t && t.due) || addDays(todayStr(), 7)).slice(0, 10),
            assignee: deal.ownerId || me.id, take: true });
          if (out.length >= 4) break;                      // the cap the prompt asks for
        }
        setRows(out);
      } catch (e) { setErr("Couldn't reach the AI, so there is nothing to propose. The move itself is saved."); setRows([]); }
    })();
  }, []);

  const create = () => {
    const take = (rows || []).filter((r) => r.take && r.title.trim());
    if (take.length) {
      saveTasks([...take.map((r) => makeTask({
        companyId: deal.companyId, dealId: deal.id, assignee: r.assignee || me.id, author: me.id,
        title: r.title.trim(), due: r.due, source: "system",
        details: "Opened on the move to " + to.toUpperCase() + ". " + summary,
      })), ...(data.tasks || [])]);
    }
    onClose();
  };

  const people = (data.users || []).filter((u) => u.active !== false);
  return (
    <Modal title={"Moved to " + phaseLabel(to) + " — what happens next?"} onClose={onClose} wide={false} footer={null}>
      <p className="text-xs text-slate-500 -mt-1 mb-3">
        The phase change is already saved. These are suggestions for {comp ? comp.name : "this client"} · <span className="font-mono">{deal.did}</span> — nothing is created until you say so.
      </p>
      {rows === null && <p className="text-xs text-slate-400 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> reading the deal…</p>}
      {err && <p className="text-xs text-amber-700 mb-2">{err}</p>}
      {rows !== null && rows.length === 0 && !err && (
        <p className="text-xs text-slate-500">Nothing to add — this deal already carries the work this phase needs.</p>
      )}
      {rows !== null && rows.length > 0 && (
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="flex items-start gap-2 border border-slate-200 rounded-lg px-2.5 py-2">
              <input type="checkbox" className="mt-2" checked={r.take}
                onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, take: e.target.checked } : x)))} />
              <div className="flex-1 min-w-0 space-y-1.5">
                <Input value={r.title} className={cls("text-sm", !r.take && "opacity-50")}
                  onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <div className="flex items-center gap-2">
                  <Input type="date" className="w-36 text-xs" value={r.due}
                    onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))} />
                  <Sel className="w-44 text-xs" value={r.assignee}
                    onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, assignee: e.target.value } : x)))}>
                    {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </Sel>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 mt-4">
        <span className="text-[11px] text-slate-400 mr-auto">
          {rows ? rows.filter((r) => r.take).length : 0} of {rows ? rows.length : 0} will be created
        </span>
        <Btn onClick={onClose} disabled={false} className="" title="">No thanks</Btn>
        <Btn kind="primary" onClick={create} disabled={!rows || !rows.some((r) => r.take)} className="" title="">
          <Plus size={13} /> Create the ticked
        </Btn>
      </div>
    </Modal>
  );
}

/* The gate used to await the AI with no deadline, so an api/claude.js that
   never answered left a spinner spinning for ever with no way to tell whether
   it was thinking or dead. A bounded wait turns that into a sentence the
   person can act on. */
/* ESCAPE CLOSES ONE THING: THE TOP ONE.

   Every modal here listened on `window` independently, so one Escape fired
   all of them at once. With the phase picker open over the Deal Room that
   meant a single keypress closed the picker AND the room behind it — the
   person loses their place for pressing the obvious key. A stack makes the
   newest handler the only one that answers, which is what a reader expects
   "close" to mean and what every other app does. */
const escStack = [];
function useEscape(onClose) {
  useEffect(() => {
    const entry = { onClose };
    escStack.push(entry);
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (escStack[escStack.length - 1] !== entry) return;   // something is on top of us
      e.stopPropagation();
      entry.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = escStack.indexOf(entry);
      if (i >= 0) escStack.splice(i, 1);
    };
  }, [onClose]);
}

const withDeadline = (promise, ms, what) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error("TIMEOUT:" + what)), ms)),
]);

function PhaseMoveChat({ me, move, data, deals, saveDeals, saveTasks, saveCompanies, onClose }) {
  const { companies } = data;
  const d = move.deal;
  const comp = companies.find((x) => x.id === d.companyId) || { name: "?" };
  const target = PHASES.find(([k]) => k === move.to) || [move.to, move.to, ""];
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(null);   // PHASE_JSON when the gate is satisfied
  const [skip, setSkip] = useState(false);
  const [manual, setManual] = useState("");
  /* What this move needs, and what the record already proves. Computed once
     from src/lib/phases.ts before the first AI turn, so the gate never asks
     for something the tool can already see. */
  const [split, setSplit] = useState(null);
  const [proposeFor, setProposeFor] = useState(null);   // {deal, to, summary} once the move lands
  const isForwardMove = isForward(phaseOfDeal(d), move.to);
  const [stillMissing, setStillMissing] = useState([]);  // ids the AI says are outstanding
  const [rejected, setRejected] = useState([]);          // files that could not be attached
  const [failed, setFailed] = useState("");             // "" | "slow" | "down"
  const [atts, setAtts] = useState([]);       // pasted/uploaded evidence for the gate
  const fileRef = useRef(null);
  const bodyRef = useRef(null);
  const kicked = useRef(false);
  const evRef = useRef("");
  const splitRef = useRef(null);
  /* A file that cannot be read is REPORTED, never dropped. The old line did
     `.then((b) => b && setAtts(...))`, so a .msg email, a .docx MoM or a PO
     scan over 4 MB disappeared while the salesperson believed the gate had
     seen it — against a brief that names exactly those formats as evidence. */
  const addFiles = (files) => {
    const list = [...files];
    const bad = list.map((f) => ({ name: f.name || "that file", why: whyNotAttachable(f) })).filter((x) => x.why);
    if (bad.length) setRejected((r) => [...r, ...bad]);
    list.filter((f) => !whyNotAttachable(f)).forEach((f) => fileToBlock(f).then((b) => {
      if (b) setAtts((a) => [...a, b]);
      else setRejected((r) => [...r, { name: f.name || "that file", why: "could not be read" }]);
    }));
  };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.items || [])].map((it) => it.getAsFile && it.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, busy, ready]);
  useEscape(onClose);
  useEffect(() => {
    if (kicked.current) return;
    kicked.current = true;
    (async () => {
      setBusy(true);
      // Everything on the record travels into the gate — touches, promises,
      // research, the RFQ input — so it questions like someone who read the file.
      try {
        const [tch, cms] = await Promise.all([
          loadTouches(d.companyId).catch(() => []),
          loadCommitments(d.companyId).catch(() => []),
        ]);
        const rfqL = rfqBadgeFor(d, data.rfq, data.deals);
        const research = comp.plan && comp.plan.research;
        evRef.current = [
          dealEvidence(d, comp, data.tasks || [], tch, cms, data.deals),
          rfqL && rfqL.link && (rfqL.link.response || {}).need ? "RFQ input from the client: " + rfqL.link.response.need : "",
          research ? "BACKGROUND ON THE CLIENT AS A WHOLE (not this project's history — the client has other projects): " + research.about : "",
        ].filter(Boolean).join("\n");
        /* The mechanical half of "don't ask what we already know". Same loads
           the gate was already doing — no extra fetch. */
        const sp = splitCriteria(phaseOfDeal(d), move.to, {
          deal: d, company: comp, tasks: data.tasks || [], touches: tch, commitments: cms,
          rfqLink: rfqL && rfqL.link, contact: dealContact(d, comp, data.contacts),
          research: (research && research.about) || "", context: d.context || "", atts: [],
        });
        splitRef.current = sp;
        setSplit(sp);
      } catch (e) { evRef.current = ""; }
      try {
        const { reply, notes } = await withDeadline(
          askWithDrive(phaseMoveSystem(d, comp, move.to, evRef.current, splitRef.current, data.contacts),
            [{ role: "user", content: "I want to move this deal to " + move.to + ". Start the gate." }]),
          60000, "opening");
        const opener = stripToolLines(String(reply).replace(/PHASE_JSON[\s\S]*$/, "")).trim() + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : "");
        setMsgs([{ role: "assistant", content: opener }]);
        logClientChat(me.id, d.companyId, "stage gate → " + move.to, [{ role: "assistant", content: opener }]);
      } catch (e) {
        /* Say which of the two it was. "It is taking too long" and "it could
           not be reached" call for different actions, and pointing a sales
           user at a button they do not have would be a lie. */
        const slow = /^TIMEOUT/.test(String((e && e.message) || ""));
        setFailed(slow ? "slow" : "down");
        setMsgs([{ role: "assistant", content:
          (slow ? "The gate is taking longer than a minute to answer. "
                : "I could not reach the AI, so the gate cannot run. ")
          + (me.role === "admin"
            ? "You can retry below, or set the phase with “admin override” — that is recorded as a correction, not a conversion."
            : "This deal stays where it is. Retry below, or ask an admin to set the phase for you.") }]);
      }
      setBusy(false);
    })();
  }, []);

  /* A failed opener used to be terminal: the panel said the AI was
     unreachable and offered nothing to do about it. */
  const retryOpener = async () => {
    setFailed(""); setBusy(true); setMsgs([]);
    try {
      const { reply, notes } = await withDeadline(
        askWithDrive(phaseMoveSystem(d, comp, move.to, evRef.current, splitRef.current, data.contacts),
          [{ role: "user", content: "I want to move this deal to " + move.to + ". Start the gate." }]),
        60000, "opening");
      const opener = stripToolLines(String(reply).replace(/PHASE_JSON[\s\S]*$/, "")).trim()
        + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : "");
      setMsgs([{ role: "assistant", content: opener }]);
    } catch (e) {
      const slow = /^TIMEOUT/.test(String((e && e.message) || ""));
      setFailed(slow ? "slow" : "down");
      setMsgs([{ role: "assistant", content: slow
        ? "Still too slow to answer. The deal has not moved."
        : "Still cannot reach the AI. The deal has not moved." }]);
    }
    setBusy(false);
  };

  const send = async () => {
    const t = input.trim();
    if ((!t && !atts.length) || busy) return;
    setInput("");
    const content = atts.length
      ? [...atts.map(({ _name, ...b }) => b), { type: "text", text: t || "See the attached." }]
      : t;
    const display = (t || "") + (atts.length ? (t ? "\n" : "") + atts.map((a) => "📎 " + a._name).join("  ") : "");
    const sentAtts = atts.map(({ _name, ...b }) => b);
    setAtts([]);
    const next = [...msgs, { role: "user", content, display, atts: sentAtts }];
    setMsgs(next); setBusy(true);
    try {
      const { reply, notes } = await withDeadline(
        askWithDrive(phaseMoveSystem(d, comp, move.to, evRef.current, splitRef.current, data.contacts),
          [{ role: "user", content: "I want to move this deal to " + move.to + ". Start the gate." },
           ...next.map((m) => ({ role: m.role, content: m.content }))]),
        90000, "answer");
      const v = extractMarkedJSON(reply, "PHASE_JSON");
      const shown = (stripToolLines(String(reply).replace(/PHASE_JSON[\s\S]*$/, "")).trim() || "Good — that clears it.")
        + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : "");
      setMsgs([...next, { role: "assistant", content: shown }]);
      logClientChat(me.id, d.companyId, "stage gate → " + move.to, [{ role: "user", content: display, atts: sentAtts }, { role: "assistant", content: shown }]);
      /* THE GATE DOES NOT TAKE THE MODEL'S WORD FOR IT. A summary alone used
         to be enough to unlock Confirm. Now the reply must account for every
         outstanding criterion by id: anything it neither clears nor explains
         keeps the gate shut. A reply that is eloquent and names no ids
         therefore cannot open it, which is the whole point of having the
         criteria as data. */
      if (v && v.summary) {
        const need = (splitRef.current ? splitRef.current.unmet : []).map((c) => c.id);
        const claimed = new Set((Array.isArray(v.met) ? v.met : []).map(String));
        const flagged = new Set((Array.isArray(v.unmet) ? v.unmet : [])
          .map((u) => String(u && u.id ? u.id : u)));
        const outstanding = need.filter((id) => !claimed.has(id) || flagged.has(id));
        setStillMissing(outstanding);
        if (!outstanding.length) setReady(v);
        else setReady(null);
      }
    } catch (e) {
      const slow = /^TIMEOUT/.test(String((e && e.message) || ""));
      setMsgs([...next, { role: "assistant", content:
        (slow ? "That answer took over 90 seconds and I stopped waiting. " : "Lost the AI mid-chat. ")
        + (me.role === "admin"
          ? "Send it again, or use “admin override” below."
          : "Send it again. The deal stays where it is until the gate is answered.") }]);
    }
    setBusy(false);
  };

  const apply = (summary, share, opts: any = {}) => {
    /* ONE write path for every outcome. The won branch used to duplicate the
       whole thing, and the two copies had already drifted — the won copy
       wrote no `evidence` and a different history entry. The phase of record
       is set by sales.move_phase (which also writes the deal_moves row a win
       is dated from); local state is patched to match so the board does not
       wait for a refresh. */
    const kind = opts.kind || (isForwardMove ? "conversion" : "regression");
    /* ai_confirmed is written for the first time here: a gate that actually
       passed. Before this, a passed gate and a bypass both wrote 'human' and
       were indistinguishable for ever after. */
    const decided = opts.decided || (ready ? "ai_confirmed" : "human");
    const manifest = atts.map((a) => ({
      name: a._name || "attachment",
      mime: (a.source && a.source.media_type) || a.type || "",
    }));
    const criteria = {
      met: (split ? split.met.map((c) => c.id) : []),
      unmet: stillMissing,
      /* What the SERVER can verify on its own, claimed explicitly so
         move_phase can reject a claim the record does not support. The prose
         criteria are never claimed here — they are a human judgement and the
         audit row says so. */
      server_checked: (split ? split.met.map((c) => c.id) : []).filter((id) => !!(CRITERION_BY_ID[id] || {}).probe),
      rules: 1,
    };
    setTemperature(d.id, {
      from: phaseOfDeal(d), to: move.to, why: summary, evidence: share || "",
      decided, kind, by: me.id, criteria, attachments: manifest,
    });

    const entry = { from: phaseOfDeal(d), to: move.to, why: summary, evidence: share || "",
      decided, kind, at: nowTS(), by: me.id, attachments: manifest, criteria };
    const moved = deals.map((x) => (x.id !== d.id ? x : {
      ...x,
      ...(move.to === "won"
        ? { stage: "po",
            history: [...(x.history || []), { from: x.stage, to: "po", at: nowTS(), by: me.id, summary: "CLOSED WON. " + summary }] }
        : { temperature: move.to, temperatureAt: nowTS(), temperatureWhy: summary }),
      updatedAt: nowTS(),
      tempHistory: [...(x.tempHistory || []), entry],
    }));
    saveDeals(moved);

    const c0 = companies.find((x) => x.id === d.companyId);
    if (c0 && saveCompanies) saveCompanies(data.companies.map((x) => (x.id !== c0.id ? x : {
      ...x,
      activity: [...(x.activity || []), { at: nowTS(), by: me.id,
        text: move.to === "won"
          ? "Deal " + d.did + " CLOSED WON. " + summary
          : (kind === "correction" ? "Deal " + d.did + " phase CORRECTED to " + move.to.toUpperCase() + " by an admin. " + summary
            : "Deal " + d.did + " moved to " + move.to.toUpperCase() + ". " + summary) },
      ],
    })));

    /* Section 3.8: the next tasks are PROPOSED, never written unasked. The
       prompt for them has existed since the feature was first built and was
       deliberately left unwired — reaching a phase used to produce four
       tasks nobody asked for, which is where the noise came from. */
    if (kind !== "correction") setProposeFor({ deal: { ...d, temperature: move.to }, to: move.to, summary });
    else onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 md:p-6" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden"
        style={{ height: "min(85vh, 46rem)" }} onClick={(e) => e.stopPropagation()}>
        {/* The move is already saved by the time this shows; it proposes the
            follow-up work and writes nothing unless it is ticked. */}
        {proposeFor && (
          <PhaseTasksProposal me={me} deal={proposeFor.deal} comp={comp} to={proposeFor.to}
            summary={proposeFor.summary} data={data} saveTasks={saveTasks}
            onClose={() => { setProposeFor(null); onClose(); }} />
        )}

        {/* header: who, and which move */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/60">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-bold text-slate-900">{comp.name}</span>
            <span className="font-mono text-xs text-slate-400">{d.did}</span>
            <span className="flex items-center gap-1.5 ml-1">
              <Chip color={tempColor(d.temperature)}>{(d.temperature || "cold").toUpperCase()}</Chip>
              <ArrowRight size={13} className="text-slate-400" />
              <Chip color={move.to === "won" ? "green" : tempColor(move.to)}>{move.to === "won" ? "CLOSED WON" : move.to.toUpperCase()}</Chip>
            </span>
            <button onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-700 p-1"><X size={17} /></button>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">{target[2]} The gate checks the collateral in Drive and asks what earned this move.</p>
        </div>

        {/* What this move needs, from src/lib/phases.ts — the same list the
            server re-checks. Shown before the first answer so the salesperson
            can attach one document that clears several at once instead of
            answering them one at a time. */}
        {split && (split.unmet.length > 0 || split.met.length > 0) && (
          <div className="mx-5 mt-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            {split.unmet.length > 0 ? (
              <>
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">What {move.to === "won" ? "closing this" : "this move"} needs</p>
                <ul className="mt-1 space-y-0.5">
                  {split.unmet.map((c) => (
                    <li key={c.id} className="text-xs text-slate-700 flex items-start gap-1.5">
                      <span className={cls("mt-[5px] w-1.5 h-1.5 rounded-full flex-none",
                        stillMissing.includes(c.id) ? "bg-red-500" : "bg-slate-300")} />
                      <span>{c.need}
                        {c.evidence.length > 0 && <span className="text-slate-400"> — {c.evidence.join(", ")} all count as evidence</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-xs text-green-800 flex items-center gap-1.5"><CheckCircle2 size={13} /> The record already satisfies every requirement for this phase.</p>
            )}
            {split.met.length > 0 && (
              <p className="text-[11px] text-slate-400 mt-1.5">
                Already on the record, so you will not be asked: {split.met.map((c) => c.need.replace(/\.$/, "")).join(" · ")}
              </p>
            )}
            {/* 56 of 66 deals have no phase history at all, so an empty
                "already established" list is the norm, not a bug. Say so. */}
            {split.met.length === 0 && split.unmet.length > 0 && (
              <p className="text-[11px] text-slate-400 mt-1.5">Nothing on this project's record answers any of these yet.</p>
            )}
          </div>
        )}

        {/* the conversation */}
        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
          {msgs.map((m, i) => (
            <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap leading-relaxed",
                m.role === "user" ? "bg-blue-600 text-white rounded-br-md" : "bg-slate-100 text-slate-800 rounded-bl-md")}>{m.display || (typeof m.content === "string" ? m.content : "📎")}</div>
            </div>
          ))}
          {busy && (
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <Loader2 size={12} className="animate-spin" />
              {msgs.length ? "thinking about your answer…" : "reading this project's record and the collateral in Drive…"}
            </p>
          )}
          {!busy && failed && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5">
              <p className="text-xs font-semibold text-amber-900">
                {failed === "slow" ? "The gate did not answer in time" : "The gate could not be reached"}
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Nothing has changed — <b>{comp.name}</b> is still {phaseLabel(phaseOfDeal(d))}.
              </p>
              <div className="flex items-center gap-2 mt-2">
                <Btn size="sm" kind="primary" onClick={retryOpener} disabled={busy} className="" title="">
                  <Loader2 size={12} className={cls(busy && "animate-spin")} /> Try again
                </Btn>
                <Btn size="sm" onClick={onClose} disabled={false} className="" title="">Close</Btn>
              </div>
            </div>
          )}
        </div>

        {/* The gate said no. The brief asks that the phase be retained and the
            missing requirements clearly communicated — this is that, by id, so
            it says the same thing the prompt asked and the server would check. */}
        {!ready && stillMissing.length > 0 && (
          <div className="mx-5 mb-2 border border-red-300 bg-red-50 rounded-lg px-3.5 py-2.5">
            <p className="text-xs font-semibold text-red-800 flex items-center gap-1.5">
              <AlertTriangle size={13} /> Not yet — the deal stays {phaseLabel(phaseOfDeal(d))}
            </p>
            <ul className="mt-1 space-y-0.5">
              {stillMissing.map((id) => (
                <li key={id} className="text-xs text-red-900">· {(CRITERION_BY_ID[id] || { need: id }).need}</li>
              ))}
            </ul>
            <p className="text-[11px] text-red-700 mt-1">Answer or attach the evidence for these and the gate will open.</p>
          </div>
        )}

        {/* a file that could not be read — said out loud, never dropped */}
        {rejected.length > 0 && (
          <div className="mx-5 mb-2 border border-amber-300 bg-amber-50 rounded-lg px-3.5 py-2">
            <p className="text-xs font-semibold text-amber-900">These were not attached</p>
            {rejected.map((r, i) => (
              <p key={i} className="text-[11px] text-amber-800">· <b>{r.name}</b> — {r.why}</p>
            ))}
            <button onClick={() => setRejected([])} className="text-[11px] text-amber-700 hover:underline mt-0.5">dismiss</button>
          </div>
        )}

        {/* gate verdict */}
        {ready && (
          <div className="mx-5 mb-2 border border-green-300 bg-green-50 rounded-lg px-3.5 py-2.5">
            <p className="text-xs font-semibold text-green-800 flex items-center gap-1.5"><CheckCircle2 size={13} /> Gate satisfied</p>
            <p className="text-xs text-green-900 mt-0.5">{ready.summary}</p>
            {ready.share && <p className="text-[11px] text-green-700 mt-0.5">send next: {ready.share}</p>}
          </div>
        )}

        {/* answer — paste a screenshot or attach the mail/doc as evidence */}
        <div className="px-5 pb-3">
          {atts.length > 0 && (
            <p className="text-xs text-slate-500 mb-1.5">{atts.map((a, i) => (
              <span key={i} className="inline-flex items-center gap-1 mr-3">📎 {a._name}
                <button onClick={() => setAtts(atts.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500"><X size={11} /></button></span>
            ))}</p>
          )}
          <div className="flex items-center gap-2">
            <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files || []); e.target.value = ""; }} />
            <button title="Attach evidence — images and PDFs up to 4 MB. A .msg or .docx cannot be read; print it to PDF or paste a screenshot."
              onClick={() => fileRef.current && fileRef.current.click()}
              className="text-slate-400 hover:text-blue-600 p-1.5 flex-none"><Paperclip size={16} /></button>
            <Input value={input} onChange={(e) => setInput(e.target.value)} onPaste={onPaste}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Answer the gate… (paste an image straight in)" />
            <Btn kind="primary" disabled={busy || (!input.trim() && !atts.length)} onClick={send}><Send size={14} /></Btn>
          </div>
        </div>

        {/* decide */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/60 flex items-center gap-2">
          {/* THE LOCK. This used to let anyone past the gate with eight
              characters, which made the whole qualification advisory. It is
              now the admin's override and nothing else: an admin can always
              answer for a phase, and is recorded as having done so. A sales
              user has no bypass — if the AI is unreachable the phase stays
              where it is, which the message below says plainly. */}
          {me.role === "admin" ? (skip ? (
            <div className="flex items-center gap-2 mr-auto">
              <Input className="w-80 text-xs" autoFocus value={manual} onChange={(e) => setManual(e.target.value)}
                placeholder="admin override — why this phase is right (min 20 chars)" />
              <Btn size="sm" kind="danger" disabled={manual.trim().length < 20} className="" title=""
                onClick={() => apply(manual.trim(), "", { kind: "correction", decided: "human" })}>Override</Btn>
            </div>
          ) : (
            <button onClick={() => setSkip(true)} className="text-xs text-slate-400 hover:text-slate-600 mr-auto"
              title="Set the phase without the gate. Recorded as an administrative correction and kept out of conversion figures.">admin override →</button>
          )) : (
            <span className="text-[11px] text-slate-400 mr-auto">Answer the gate to move this deal. An admin can correct a phase without it.</span>
          )}
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind={move.to === "won" ? "success" : "primary"} disabled={!ready} onClick={() => apply(ready.summary, ready.share)}>
            <Check size={14} /> {move.to === "won" ? "It's won" : "Confirm the move"}
          </Btn>
        </div>
      </div>
    </div>
  );
}

/* ── THE DEAL COPILOT — the AI in the room. It has read everything: the
   record, the phases, the promises, the RFQ input, the research, and it can
   look in Drive. What gets agreed in chat is executed, not just said. ──── */
const dealChatSystem = (d, comp, ev, contacts) => [
  "You are the DEAL COPILOT on the Elecbits Sales OS — the sharpest colleague on this one deal. Direct, specific, brief. Today: " + todayStr() + ".",
  dealIdentity(d, comp, contacts),
  "DEAL: " + d.did + " · " + (comp ? comp.name : "") + " · phase " + (d.temperature || "cold") + " · ₹" + (d.value || 0),
  "EVERYTHING ON THE RECORD (newest first):\n" + (ev || "(nothing yet)"),
  "You can read the sales Drive for collateral and the client's folder — use it quietly to inform yourself; never dump file listings unprompted.",
  "BE MATURE: when the record is thin or something is unclear, ASK a sharp question first and recommend after the answer — recommendation follows evidence. Answer from the record, never invent facts. Push toward the ONE next move. You WRITE the next step yourself when the conversation shows it — no permission-asking, just commit it via the action line and say so in a word.",
  "NEVER take 'done' on faith. When they claim a step or task is DONE, get evidence first — what exactly happened, with whom, when, where the artefact lives (a document name, a mail thread, a pasted screenshot — they can paste images right into this chat). Only emit task_done once the evidence is stated.",
  "When something concrete lands in the conversation, end your reply with ONE line:",
  "DEAL_ACT_JSON {\"actions\":[{\"type\":\"next_step\",\"what\":\"...\",\"due\":\"YYYY-MM-DD\"} | {\"type\":\"task_done\",\"task\":\"the open task's title, close to verbatim\"} | {\"type\":\"task\",\"title\":\"...\",\"due\":\"YYYY-MM-DD or empty\"} | {\"type\":\"task_due\",\"task\":\"the open task's title, close to verbatim\",\"due\":\"YYYY-MM-DD\"} | {\"type\":\"fact\",\"field\":\"contactPerson|designation|phone|email\",\"value\":\"...\"}]}",
  "task_due moves an existing task's date — use it when they ask to reschedule a task, instead of committing a new step. To rewrite a task's wording, use {\"type\":\"task_edit\",\"task\":\"old title, close to verbatim\",\"title\":\"the corrected title\"}.",
  "When they name a stakeholder or contact detail, SAVE it with a fact action — it lands on the company record, editable later on the Overview.",
  "OPEN TASKS ON THIS DEAL:\n" + ((d._openTasks || []).join("\n") || "(none)"),
  "Dates: tomorrow = " + localISO(new Date(Date.now() + 86400000)) + ". Never invent a date the person did not say — ask for it. Never show the DEAL_ACT_JSON contents in prose.",
].join("\n");

function DealChat({ me, d, comp, data, touches, commits, saveDeals, saveTasks, saveCompanies }) {
  const { deals, tasks } = data;
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [atts, setAtts] = useState([]);
  const fileRef = useRef(null);
  const bodyRef = useRef(null);
  const kicked = useRef(false);
  const addFiles = (files) => { [...files].forEach((f) => fileToBlock(f).then((b) => b && setAtts((a) => [...a, b]))); };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.items || [])].map((it) => it.getAsFile && it.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };
  const openTaskTitles = tasks
    .filter((t) => t.status !== "done" && (t.dealId === d.id || (!t.dealId && t.companyId === d.companyId)))
    .map((t) => "• " + t.title + (t.due ? " (due " + fmtDate(t.due) + ")" : "")).slice(0, 10);

  // The date option: pick a day and read that day's logged conversation on
  // this deal from the work chat log — the live chat is one click back.
  const [histDate, setHistDate] = useState("");
  const [hist, setHist] = useState(null);
  useEffect(() => {
    if (!histDate) { setHist(null); return; }
    let a = true;
    loadClientLog(d.companyId).then((rows) => {
      if (!a) return;
      setHist(rows.filter((r) => r.date === histDate)
        .flatMap((r) => r.messages).filter((m) => String(m.kind || "").startsWith("deal " + d.did)));
    }).catch(() => a && setHist([]));
    return () => { a = false; };
  }, [histDate]);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, busy]);

  const evidence = () => {
    const rfqL = rfqBadgeFor(d, data.rfq, data.deals);
    const research = comp && comp.plan && comp.plan.research;
    return [
      dealEvidence(d, comp, tasks, touches, commits, deals),
      rfqL && rfqL.link && (rfqL.link.response || {}).need ? "RFQ input from the client: " + rfqL.link.response.need : "",
      research ? "Research: " + research.about + ((research.opportunities || []).length ? " Opportunities: " + research.opportunities.join("; ") : "") : "",
    ].filter(Boolean).join("\n");
  };

  const runActions = (list) => {
    const done = [];
    let nextDeals = deals, nextTasks = tasks;
    for (const a of Array.isArray(list) ? list : []) {
      try {
        /* "next_step" is just a task now — the same thing this action
           always ALSO raised. The deal no longer carries a separate
           sentence for it to write, so there is nothing to keep in step. */
        if (a.type === "next_step" && a.what) {
          if (!openTaskDupe(nextTasks, d.companyId, a.what, d.id)) {
            nextTasks = [makeTask({ companyId: d.companyId, dealId: d.id, assignee: d.ownerId || me.id, author: me.id,
              title: a.what, details: "Raised in the Deal Room", due: a.due, source: "step" }), ...nextTasks];
          }
          done.push("✓ task: " + a.what + (a.due ? " by " + fmtDate(a.due) : ""));
        }
        if ((a.type === "task_done" || a.type === "activity_done") && (a.task || a.activity)) {
          const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const want = norm(a.task || a.activity);
          let hit = "";
          nextTasks = nextTasks.map((x) => {
            if (hit || x.status === "done" || !(x.dealId === d.id || (!x.dealId && x.companyId === d.companyId))) return x;
            if (norm(x.title).includes(want) || want.includes(norm(x.title))) { hit = x.title; return { ...x, status: "done", doneAt: nowTS() }; }
            return x;
          });
          if (hit) done.push("✓ task done: " + hit);
        }
        if (a.type === "task_due" && a.task && a.due) {
          const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const want = norm(a.task);
          let hit = "";
          nextTasks = nextTasks.map((x) => {
            if (hit || x.status === "done" || !(x.dealId === d.id || (!x.dealId && x.companyId === d.companyId))) return x;
            if (norm(x.title).includes(want) || want.includes(norm(x.title))) { hit = x.title; return { ...x, due: a.due }; }
            return x;
          });
          if (hit) done.push("✓ moved: " + hit + " → " + fmtDate(a.due));
        }
        if (a.type === "task_edit" && a.task && a.title) {
          const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const want = norm(a.task);
          let hit = "";
          nextTasks = nextTasks.map((x) => {
            if (hit || x.status === "done" || !(x.dealId === d.id || (!x.dealId && x.companyId === d.companyId))) return x;
            if (norm(x.title).includes(want) || want.includes(norm(x.title))) { hit = x.title; return { ...x, title: String(a.title) }; }
            return x;
          });
          if (hit) done.push("✓ rewrote the task: " + a.title);
        }
        if (a.type === "task" && a.title) {
          if (openTaskDupe(nextTasks, d.companyId, a.title, d.id)) {
            done.push("· already open, not duplicated: " + a.title);
          } else {
            nextTasks = [makeTask({ companyId: d.companyId, dealId: d.id, assignee: d.ownerId || me.id, author: me.id,
              title: a.title, details: "From the Deal Room", due: a.due || todayStr(), source: "chat" }), ...nextTasks];
            done.push("✓ task: " + a.title);
          }
        }
        if (a.type === "fact" && comp && saveCompanies && a.value != null && String(a.value).trim()) {
          const FIELDS = { contactPerson: "contact person", designation: "designation", phone: "phone", email: "email" };
          if (FIELDS[a.field]) {
            const v = String(a.value).trim();
            saveCompanies(data.companies.map((c) => (c.id === comp.id
              ? { ...c, [a.field]: v, activity: [...(c.activity || []), { at: nowTS(), by: me.id, text: "Set " + FIELDS[a.field] + " = " + v + " (from the deal chat)." }] } : c)));
            done.push("✓ saved: " + FIELDS[a.field] + " = " + v + " — edit any time on the company Overview.");
          }
        }
      } catch (e) { /* one bad action never sinks the chat */ }
    }
    if (nextDeals !== deals) saveDeals(nextDeals);
    if (nextTasks !== tasks) saveTasks(nextTasks);
    return done;
  };

  const converse = async (history) => {
    setBusy(true);
    try {
      const convo = history.length ? history.map((m) => ({ role: m.role, content: m.content }))
        : [{ role: "user", content: "Open the conversation: in two or three sharp lines, where does this deal actually stand and what is the ONE next move?" }];
      // The Drive-searching loop can stall on a slow lookup — cap it, and fall
      // back to answering from the record alone rather than spinning forever.
      // The DMP brain answers first: pull the playbook chunks that match the
      // question (or the client's shape, for the opener) into the context.
      let memCtx = "";
      try {
        const lastUser = history.length ? history[history.length - 1] : null;
        const memQ = ((lastUser && (typeof lastUser.content === "string" ? lastUser.content : lastUser.display)) ||
          ((comp ? comp.name + " " + (comp.industry || "") + " " : "") + (d.temperature || "cold") + " phase sales next move")).slice(0, 300);
        /* searchBrain, not a raw fetch: it attaches the caller's token (so
           the result is tier-filtered), reduces the question to keywords —
           a whole sentence ANDs every word and matched almost nothing —
           and keeps the unreadable files apart from the quotable text. */
        const brain = await withTimeout(searchBrain(memQ, 4), 6000);
        memCtx = brainContext(brain);
      } catch (e) { /* the record alone still answers */ }
      const sys = dealChatSystem({ ...d, _openTasks: openTaskTitles }, comp,
        evidence() + (memCtx ? "\n\nFROM THE COMPANY DRIVE — name the file when you use one:\n" + memCtx : ""),
        data.contacts);
      let reply, notes;
      try {
        ({ reply, notes } = await withTimeout(askWithDrive(sys, convo), 40000));
      } catch (e1) {
        reply = await withTimeout(askClaude(sys, convo, { maxTokens: 700 }), 20000);
        notes = [];
      }
      const acts = extractMarkedJSON(reply, "DEAL_ACT_JSON");
      const done = runActions(acts && acts.actions);
      const shown = stripToolLines(String(reply).replace(/DEAL_ACT_JSON[\s\S]*$/, "")).trim()
        + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : "") + (done.length ? "\n\n" + done.join("\n") : "");
      setMsgs([...history, { role: "assistant", content: shown }]);
      // The whole exchange lands in the client's date-wise work chat log.
      const last = history[history.length - 1];
      logClientChat(me.id, d.companyId, "deal " + d.did,
        [...(last && last.role === "user" ? [{ role: "user", content: last.display || last.content, atts: last.atts }] : []), { role: "assistant", content: shown }]);
    } catch (e) {
      setMsgs([...history, { role: "assistant", content: "Couldn't reach the AI — send that again." }]);
    }
    setBusy(false);
  };

  useEffect(() => {
    if (kicked.current) return;
    kicked.current = true;
    converse([]);
  }, []);

  const send = () => {
    const t = input.trim();
    if ((!t && !atts.length) || busy) return;
    setInput("");
    const content = atts.length
      ? [...atts.map(({ _name, ...b }) => b), { type: "text", text: t || "See the attached." }]
      : t;
    const display = (t || "") + (atts.length ? (t ? "\n" : "") + atts.map((a) => "📎 " + a._name).join("  ") : "");
    const sentAtts = atts.map(({ _name, ...b }) => b);
    setAtts([]);
    converse([...msgs, { role: "user", content, display, atts: sentAtts }]);
  };

  return (
    <div className="border border-slate-200 rounded-xl flex flex-col bg-white overflow-hidden lg:sticky lg:top-4" style={{ height: "min(70vh, 34rem)" }}>
      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2 bg-slate-50/60">
        <Bot size={15} className="text-blue-600" />
        <span className="text-sm font-semibold text-slate-800 mr-auto">Deal copilot</span>
        {/* pick a day to read that day's logged conversation on this deal */}
        <input type="date" value={histDate} onChange={(e) => setHistDate(e.target.value)} max={todayStr()}
          className="text-[10.5px] border border-slate-200 rounded-md px-1.5 py-0.5 text-slate-500 bg-white" title="Read a past day's conversation" />
        {!histDate && <span className="text-[10px] text-slate-400 uppercase tracking-wide">can act</span>}
      </div>
      {histDate && (
        <div className="px-3.5 py-1.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2">
          <span className="text-[11px] text-amber-800 mr-auto">Reading the log for {fmtDate(histDate)}</span>
          <button onClick={() => setHistDate("")} className="text-[11px] text-blue-600 hover:underline">back to live →</button>
        </div>
      )}
      <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5">
        {histDate ? (<>
          {hist === null && <p className="text-[11px] text-slate-400 flex items-center gap-1.5"><Loader2 size={11} className="animate-spin" /> opening the log…</p>}
          {hist && !hist.length && <p className="text-[11.5px] text-slate-400">Nothing logged on this deal for {fmtDate(histDate)}.</p>}
          {(hist || []).map((m, i) => (
            <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-[90%] rounded-2xl px-3 py-1.5 text-[13px] whitespace-pre-wrap leading-relaxed",
                m.role === "user" ? "bg-blue-600/80 text-white rounded-br-md" : "bg-slate-100 text-slate-700 rounded-bl-md")}>
                {typeof m.content === "string" ? m.content : (m.display || "📎")}
                {(m.images || []).length > 0 && (
                  <span className="flex gap-1.5 mt-1 flex-wrap">
                    {m.images.slice(0, 4).map((src, k) => <a key={k} href={src} target="_blank" rel="noreferrer"><img src={src} alt="attachment" className="h-16 rounded-md border border-slate-200 object-cover" /></a>)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </>) : (<>
          {msgs.map((m, i) => (
            <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-[90%] rounded-2xl px-3 py-1.5 text-[13px] whitespace-pre-wrap leading-relaxed",
                m.role === "user" ? "bg-blue-600 text-white rounded-br-md" : "bg-slate-100 text-slate-800 rounded-bl-md")}>{m.display || (typeof m.content === "string" ? m.content : "📎")}</div>
            </div>
          ))}
          {busy && <p className="text-[11px] text-slate-400 flex items-center gap-1.5"><Loader2 size={11} className="animate-spin" /> reading the file…</p>}
        </>)}
      </div>
      <div className="border-t border-slate-100 p-2.5">
        {atts.length > 0 && (
          <p className="text-[11px] text-slate-500 mb-1">{atts.map((a, i) => (
            <span key={i} className="inline-flex items-center gap-1 mr-2.5">📎 {a._name}
              <button onClick={() => setAtts(atts.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500"><X size={10} /></button></span>
          ))}</p>
        )}
        {/* A TEXTAREA, NOT A ONE-LINE INPUT. People type a paragraph at this
            box — what the client said, what to do about it — and a single
            line scrolls the start of it out of sight while they are still
            writing. Three rows to begin with, growing to about ten as they
            type, then it scrolls: tall enough to read back what you wrote,
            bounded so it never eats the conversation above it.
            Enter still sends; Shift+Enter still makes a new line. */}
        <div className="flex items-end gap-1.5">
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files || []); e.target.value = ""; }} />
          <button title="Attach a file or image" onClick={() => fileRef.current && fileRef.current.click()}
            className="text-slate-400 hover:text-blue-600 p-1 flex-none mb-1"><Paperclip size={15} /></button>
          <textarea value={input} onChange={(e) => setInput(e.target.value)} onPaste={onPaste} rows={3}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask, or agree the next move — it executes…  (Enter sends, Shift+Enter for a new line)"
            className="flex-1 min-w-0 text-[13px] leading-snug resize-y min-h-[4.5rem] max-h-60 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          <Btn kind="primary" size="sm" disabled={busy || (!input.trim() && !atts.length)} onClick={send}><Send size={13} /></Btn>
        </div>
      </div>
    </div>
  );
}

/* ── THE DEAL ROOM — a full-screen sheet, not a cramped modal. One header,
   three answer cards (phase / commitment / RFQ), the three-stage route with
   its activities, and the trail. Everything contained, nothing bleeding. ── */
/* stepProofSystem went with StepProof: there is no step to prove done,
   only a task, and its evidence is checked in My Tasks. */

/* StepProof — the modal that proved a committed step was done — went
   with the step. A task is proved done in My Tasks, where the evidence
   check already lives. */

/* GENERATE TASKS — click as often as you like. It reads every open task and
   the record, then realigns the whole set: merges duplicates, drops the
   obsolete, fixes titles and dates, adds what is missing. */
const realignSystem = (d, comp, taskLines, ev, contacts) => [
  "You are the TASK REALIGNER for one deal on the Elecbits Sales OS. Today: " + todayStr() + ".",
  dealIdentity(d, comp, contacts),
  "DEAL: " + (comp ? comp.name : "") + " · phase " + (d.temperature || "cold") + " · ₹" + (d.value || 0),
  "OPEN TASKS ON THE DEAL — this list IS the deal's commitment; there is no separate 'next step' beside it:\n" + (taskLines || "(none)"),
  "THE RECORD (newest first):\n" + (ev || "(thin)"),
  /* Projects are imported mid-flight, with a year of history typed into
     the context box and logged as back-dated touches. Read quickly, that
     still looks like a cold deal with no tasks on it, and the obvious
     suggestion is "make first contact" — on an account somebody has been
     working since March. Say so explicitly; the model has the history, it
     just needs telling that the history outranks the empty task list. */
  "THIS PROJECT MAY PREDATE THE TOOL. Read the background and the record before you propose anything:"
    + " where they say work has already happened — a quote sent, a sample shipped, a spec agreed, people already talking —"
    + " that IS where the deal stands, whatever the task list looks like. An empty task list on an old project means nobody"
    + " has written the next step down yet, NOT that nothing has happened. Never propose making first contact, introducing"
    + " Elecbits, or gathering a requirement that the record shows was gathered. Pick up from the last real event.",
  "Rebuild the list into the SHARPEST minimal set that carries this phase:",
  "• merge duplicates and near-duplicates (drop the extras) • drop obsolete or irrelevant ones • fix vague titles to action-first and specific • fix dues into a realistic order • add what is missing (max 3). NEVER drop a task marked [in progress] or [written by the user] — those are theirs, not yours to tidy; you may retitle or re-date them, nothing more.",
  'Reply with ONE short line of reasoning, then exactly: REALIGN_JSON {"summary":"what changed, one line","ops":[{"op":"drop","task":"title, close to verbatim"} | {"op":"retitle","task":"old title","title":"new title"} | {"op":"due","task":"title","due":"YYYY-MM-DD"} | {"op":"add","title":"...","due":"YYYY-MM-DD"}]}',
  "Emit ops ONLY for changes — untouched tasks need no op. An already-clean list gets an empty ops array.",
].join("\n");

/* ─── WHICH PHASE ARE WE ASKING FOR ───────────────────────────────────────
   A modal, not a dropdown. The dropdown this replaces was `absolute` inside
   the Deal Room's `overflow-hidden` panel, so it was cropped out of existence
   the moment it would reach past the panel's edge — silently, with nothing in
   the console. A control that opens the whole phase flow cannot be the one
   that disappears. This renders through a portal and cannot be clipped. */
function PhasePicker({ deal: d, onPick, onClose }) {
  const cur = phaseOfDeal(d);
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
          <h3 className="font-semibold text-slate-900">Move this project to…</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1"><X size={17} /></button>
        </div>
        <div className="p-3 space-y-1">
          <p className="text-[11px] text-slate-500 px-2 pb-1">
            Currently <b>{phaseLabel(cur)}</b>. The gate asks what earned the move and checks the record first, so you are not asked for anything already on file.
          </p>
          {PHASES.filter(([k]) => k !== cur && k !== "lost").map(([k, label, why]) => (
            <button key={k} onClick={() => onPick(k)}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200">
              <span className="flex items-center gap-2">
                <Chip color={phaseChip(k)} className="!py-0 !px-1.5 !text-[10px]">{label}</Chip>
                {!isForward(cur, k) && k !== "won" && <span className="text-[10px] text-slate-400 uppercase tracking-wide">a step back</span>}
              </span>
              <span className="block text-[11px] text-slate-500 mt-0.5">{why}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─── ADMIN PHASE CORRECTION ───────────────────────────────────────────────
   Setting a phase to what it should always have said. Distinct from the gate
   in every way that matters: no qualification, a mandatory justification, any
   phase in either direction, and recorded as a correction so it never counts
   as a sale.

   The radio is required because nothing can infer it. "It was never Warm" and
   "it has cooled to Warm" produce the same column value and mean opposite
   things to a funnel: the first removes 'ever reached Hot', the second must
   keep it. Asking is the only honest way to tell them apart. */
function PhaseCorrectionModal({ me, deal: d, comp, data, saveDeals, saveCompanies, onClose }) {
  const cur = phaseOfDeal(d);
  /* The shared Modal has no Escape handler of its own, so without this the
     key fell straight through to the Deal Room behind and closed THAT —
     losing the half-written justification along with it. Registered on the
     stack so only the topmost surface answers, and ignored while a write is
     in flight so the modal cannot vanish mid-save. */
  const busyRef = useRef(false);
  useEscape(() => { if (!busyRef.current) onClose(); });
  const [to, setTo] = useState("");
  const [why, setWhy] = useState("");
  const [mode, setMode] = useState("");        // "never" | "moved"
  const [restore, setRestore] = useState("hot");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  busyRef.current = busy;

  const leavingTerminal = (cur === "won" || cur === "lost") && to && to !== "won" && to !== "lost";
  const back = to && !isForward(cur, to);
  const ok = to && why.trim().length >= 20 && (!back || mode) && (!leavingTerminal || restore);

  const run = async () => {
    if (!ok || busy) return;
    setBusy(true); setErr("");
    /* "It was never there" is the retraction; "it moved back" is not. A
       forward correction is neither — the deal is simply further on than the
       tool said, and nothing above it needs un-saying. */
    const retract = back && mode === "never";
    const kind = back && mode === "moved" ? "regression" : "correction";
    const entry = { from: cur, to, why: why.trim(), decided: "human", kind, retract, at: nowTS(), by: me.id };
    const good = await setTemperature(d.id, {
      from: cur, to, why: why.trim(), decided: "human", kind, retract,
      by: me.id, restore: leavingTerminal ? restore : undefined,
      criteria: { met: [], unmet: [], server_checked: [], rules: 1 },
    });
    if (!good) {
      /* The server refused. Say so rather than patching local state into a
         lie — the next refresh would undo it anyway. */
      setErr("The database refused the change. Nothing was altered — check that you are signed in as an admin.");
      setBusy(false);
      return;
    }
    saveDeals((data.deals || []).map((x) => (x.id !== d.id ? x : {
      ...x,
      ...(to === "won" ? { stage: "po", history: [...(x.history || []), { from: x.stage, to: "po", at: nowTS(), by: me.id, summary: "CORRECTION: " + why.trim() }] }
        : cur === "won" ? { stage: "lead", temperature: restore, temperatureAt: nowTS(), temperatureWhy: why.trim() }
        : to === "lost" ? { lost: true, lostInfo: { summary: why.trim() } }
        : cur === "lost" ? { lost: false, temperature: restore, temperatureAt: nowTS(), temperatureWhy: why.trim() }
        : { temperature: to, temperatureAt: nowTS(), temperatureWhy: why.trim() }),
      updatedAt: nowTS(),
      tempHistory: [...(x.tempHistory || []), entry],
    })));
    if (comp && saveCompanies) saveCompanies((data.companies || []).map((x) => (x.id !== comp.id ? x : {
      ...x, activity: [...(x.activity || []), { at: nowTS(), by: me.id,
        text: "Deal " + d.did + " phase CORRECTED " + phaseLabel(cur) + " → " + phaseLabel(to) + " by an admin. " + why.trim() }],
    })));
    setBusy(false);
    onClose();
  };

  return (
    <Modal title="Correct the phase" onClose={onClose} wide={false} footer={null}>
      <div className="-mt-1 mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2">
        <p className="text-xs font-semibold text-red-800">This is an administrative correction, not a sales conversion.</p>
        <p className="text-[11px] text-red-700 mt-0.5">
          It changes the project tile and the funnel immediately, and it is deliberately excluded from conversion rates and from anyone's win count. The justification below is the audit record.
        </p>
      </div>

      <Lbl className="">Currently</Lbl>
      <p className="mb-3"><Chip color={phaseChip(cur)} className="">{phaseLabel(cur)}</Chip>
        {d.temperatureWhy && <span className="text-[11px] text-slate-500 ml-2">{d.temperatureWhy}</span>}</p>

      <Lbl className="">Correct it to</Lbl>
      <Sel className="w-full mb-3" value={to} onChange={(e) => { setTo(e.target.value); setMode(""); }}>
        <option value="">choose a phase…</option>
        {PHASES.filter(([k]) => k !== cur).map(([k, label, note]) => (
          <option key={k} value={k}>{label} — {note.slice(0, 54)}</option>
        ))}
      </Sel>

      {back && (
        <div className="mb-3 rounded-lg border border-slate-200 px-3 py-2">
          <Lbl className="">Which of these is true?</Lbl>
          <label className="flex items-start gap-2 text-xs text-slate-700 mt-1.5 cursor-pointer">
            <input type="radio" className="mt-0.5" checked={mode === "never"} onChange={() => setMode("never")} />
            <span><b>It was never {phaseLabel(cur)}</b> — the tool had it filed wrong.
              <span className="text-slate-400"> Removes that phase from this deal's funnel history.</span></span>
          </label>
          <label className="flex items-start gap-2 text-xs text-slate-700 mt-1.5 cursor-pointer">
            <input type="radio" className="mt-0.5" checked={mode === "moved"} onChange={() => setMode("moved")} />
            <span><b>It really was {phaseLabel(cur)} and has moved back</b> — the client cooled.
              <span className="text-slate-400"> Keeps "ever reached {phaseLabel(cur)}" true.</span></span>
          </label>
        </div>
      )}

      {leavingTerminal && (
        <>
          <Lbl className="">Bring it back to which live phase?</Lbl>
          <Sel className="w-full mb-3" value={restore} onChange={(e) => setRestore(e.target.value)}>
            {PHASES.filter(([k]) => ["cold", "warm", "rfq", "hot"].includes(k)).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </Sel>
          <p className="text-[11px] text-slate-400 -mt-2 mb-3">
            A won or lost deal keeps its last live phase in the column underneath, so without this it would quietly reappear at whatever it was before.
          </p>
        </>
      )}

      <Lbl className="">Why — this is the audit record</Lbl>
      <TA rows={3} value={why} onChange={(e) => setWhy(e.target.value)} className=""
        placeholder="What was actually true, and how you know. e.g. “PO 4417 arrived 12 Oct and was never filed; the deal sat in Warm.”" />
      <p className={cls("text-[11px] mt-1", why.trim().length >= 20 ? "text-slate-400" : "text-amber-700")}>
        {why.trim().length}/20 characters minimum. Stored with your name, the old phase, the new phase and the time.
      </p>

      {err && <p className="text-xs text-red-700 mt-2">{err}</p>}
      <div className="flex items-center gap-2 mt-4">
        <Btn onClick={onClose} disabled={false} className="mr-auto" title="">Cancel</Btn>
        <Btn kind="danger" onClick={run} disabled={!ok || busy} className="" title="">
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Correct it
        </Btn>
      </div>
    </Modal>
  );
}

function DealRoom({ me, data, deal: dealId, onClose, saveDeals, saveTasks, saveCompanies, openCompany, openTasks }) {
  const { users, companies, deals, tasks } = data;
  const [pickPhase, setPickPhase] = useState(false);
  const [moveTo, setMoveTo] = useState(null);       // target phase awaiting the gate
  const [correcting, setCorrecting] = useState(false);
  const d = deals.find((x) => x.id === dealId);
  const comp = d && companies.find((x) => x.id === d.companyId);
  const owner = d && users.find((u) => u.id === d.ownerId);
  const [touches, setTouches] = useState([]);
  const [commits, setCommits] = useState([]);
  const [busyTemp, setBusyTemp] = useState(false);
  const [err, setErr] = useState("");
  const [realigning, setRealigning] = useState(false);
  const [realignNote, setRealignNote] = useState("");

  useEffect(() => {
    if (!comp) return;
    let a = true;
    loadTouches(comp.id).then((x) => a && setTouches(x)).catch(() => {});
    loadCommitments(comp.id).then((x) => a && setCommits(x)).catch(() => {});
    return () => { a = false; };
  }, [comp && comp.id]);
  useEscape(onClose);
  // NOTHING IS WRITTEN UNASKED. Opening a deal used to make the AI invent a
  // next step and three or four tasks from the record — which is where
  // "Research Tesla's current project needs" and its near-duplicates came
  // from. The suggestions are still one click away (the "next prospect
  // steps" modal, the "Suggest tasks" button); they are just never taken on
  // the user's behalf. Your list is yours until you ask for help with it.
  const [newTask, setNewTask] = useState({ title: "", due: "", assignee: "" });
  const [subFor, setSubFor] = useState(null);     // task id taking a sub-task
  const [subTitle, setSubTitle] = useState("");

  /* The effect that closed a deal's step when its task closed is gone
     with the step. A finished task is finished; there is no second record
     waiting to be told about it. */

  if (!d) return null;
  const patchDeal = (fields) => saveDeals(deals.map((x) => (x.id === d.id ? { ...x, ...fields, updatedAt: nowTS() } : x)));

  /* "Which task is the step" and "who may change that" both died with the
     step itself. The next action on this deal is a task on this deal, and
     the list is the commitment — no row is anointed. */

  // One row, drawn the same at either level — depth only shifts it right and
  // shrinks the marker, so a sub-task is visibly subordinate without becoming
  // a different kind of thing. Everything on it is editable in place.
  /* ─── EDITING A TASK, WITH A NAME AGAINST IT ─────────────────────────────
     The two inline controls already let anyone reassign a task and move its
     date, and that is right: work gets handed over and dates slip, and
     making people ask an admin would only mean the board stops matching
     reality. What was missing is the other half — a task could move off
     your name, or its date shift a week, and nothing said who did it. "I
     never agreed to that" had no answer.

     So every change is recorded, and the title becomes editable too, which
     is the one thing the inline controls could not do.

     Open to everyone, as asked. The log is not a permission check; it is
     what makes an open permission safe to give. */
  const [editTitle, setEditTitle] = useState(null);   // {id, text} while retyping
  const [showEdits, setShowEdits] = useState(null);  // task id whose log is open
  const logEdit = (task, field, from, to) => ({
    at: nowTS(), by: me.id, field,
    from: String(from == null ? "" : from), to: String(to == null ? "" : to),
  });
  const applyEdit = (task, patch, label, fromVal, toVal) => {
    if (String(fromVal ?? "") === String(toVal ?? "")) return;   // nothing moved
    saveTasks(tasks.map((x) => (x.id !== task.id ? x : {
      ...x, ...patch,
      edits: [...(Array.isArray(x.edits) ? x.edits : []), logEdit(x, label, fromVal, toVal)].slice(-40),
    })));
  };
  const nameOf = (id) => (users.find((u) => u.id === id) || {}).name || "nobody";

  /* ─── DELETING A TASK — ADMIN ONLY ───────────────────────────────────────
     Editing above is open to everyone, and that is deliberate: a change
     leaves a name, a field and a before-value in the log, so an open
     permission stays answerable. A delete leaves nothing behind to appeal
     to. Same act, different permission — admins only.

     It asks first and deletes second. One row at a time: armDelTask holds a
     single id, so opening a confirm closes any other, and the id lives on
     the component so a sync or a re-render cannot strand a row half-armed.

     It removes ONLY the row clicked, which is what My Tasks does and what a
     delete control is read to mean. Sub-tasks of a deleted parent are not
     touched: `roots` (4035) admits any task whose branchedFrom is not in
     openIds, so a sub-task whose parent is gone is promoted to the top
     level rather than vanishing with it — and removeTask below nulls its
     branchedFrom outright, so it is a root on its own terms. It stays on
     the deal either way; whether it still RENDERS here is the pre-existing
     `.slice(0, 8)` root cap's business, not this control's, which is why
     the confirm says "stays on this deal" and not "stays on this list".
     Cascading would also have taken
     any task branched off this one when someone hit a blocker — separate
     work, carried on the same `branchedFrom` field.

     syncTasks never prunes, so the database row has to go explicitly —
     deleteTask, src/lib/data.ts:369. There is no undo. */
  const [armDelTask, setArmDelTask] = useState(null);
  /* No four-second auto-disarm here, unlike the armed button in My Tasks.
     That timer is right for a bare button that says "Sure — delete": if you
     look away it should forget. This is a panel with a sentence in it, and
     whipping it away while someone is still reading what they are about to
     destroy is worse than leaving it open. The trash toggles it, cancel
     closes it, and opening one closes any other. */
  /* THE ORPHAN MUST BE CUT LOOSE IN LOCAL STATE TOO, or every later save dies.

     branched_from is a self-FK with `on delete set null` (13-task-gate.sql:11),
     so the database nulls a child's parentage the moment the parent row goes.
     The browser does not know that. syncTasks upserts the WHOLE tasks array,
     so the next save re-sends the child still pointing at the deleted id, the
     FK rejects it, and because it is one batch NOTHING in that array is
     written — not this change, not a tick, not a due date, not an edit-log
     line — and it keeps failing on every save until the page is reloaded,
     because local state never stops pointing at the dead id.

     Nulling it here matches the database, and it is also what makes the
     promotion honest: the child becomes a root through `!t.branchedFrom`
     rather than through roots' `!openIds.has(...)` fallback. */
  const removeTask = (t) => {
    setArmDelTask(null);
    deleteTask(t.id);
    saveTasks(detachChildren(tasks, t.id));
  };
  /* THE CONFIRM IS NOT IN THE ROW, and that is two decisions, both measured.

     Swapping the trash icon for the word "delete" in place pulled every
     control on the row 19px left and, once the title lost that width and
     wrapped, grew the row 17px taller — so clicking a trash moved the row
     you were aiming at. Reserving a fixed slot wide enough for the word
     fixed the jump but then cost every row that extra line permanently.

     So the row keeps the bare 11px icon and nothing inside the row moves,
     and the confirm opens underneath it, where editLog already opens. That
     panel does push the rows below it down, which is the same thing the
     edit log does and is read as "this row expanded", not as a jump. The
     difference that matters is that it never moves the control you are
     about to click. Opening it also puts the
     confirm button somewhere the pointer is NOT, so a habitual double-click
     on the trash cannot arm and fire in one gesture — which the in-row
     version could. And it leaves room to say in plain words what is about
     to happen, instead of hiding it in a title attribute nobody hovers. */
  /* `dim` is for the Done list, whose whole row sits under opacity-60. A
     child cannot be more opaque than its parent, so the standard slate-300
     trash composited at 60% lands around #e0e6ed on white — about 1.25:1,
     the least visible thing on the row and effectively a hidden control.
     slate-400 under the same 60% puts it level with the name and the date
     beside it: findable, and no louder than the row it belongs to. */
  const delBtn = (t, dim) => {
    if (me.role !== "admin") return null;
    return (
      <button onClick={() => setArmDelTask(armDelTask === t.id ? null : t.id)}
        title="Delete this task — admins only"
        className={cls("flex-none", armDelTask === t.id ? "text-red-600"
          : (dim ? "text-slate-400" : "text-slate-300") + " hover:text-red-500")}>
        <Trash2 size={11} />
      </button>
    );
  };
  const delConfirm = (t, depth) => {
    if (armDelTask !== t.id) return null;
    /* Only children that are still open AND still nested under this row:
       a finished parent is not in openIds, so its children are already at
       the top level and nothing moves when it goes. A finished child is
       not on the open list to be promoted either. Counting those would
       make the sentence below untrue. */
    const kids = t.status === "done" ? 0
      : tasks.filter((x) => x.branchedFrom === t.id && x.status !== "done").length;
    return (
      <div className={cls("flex items-start gap-2 rounded border border-red-200 bg-red-50 px-2 py-1.5 my-1", depth ? "ml-6" : "")}>
        <p className="text-[10.5px] text-red-800 leading-relaxed mr-auto">
          Delete “{t.title.length > 48 ? t.title.slice(0, 48) + "…" : t.title}” for everyone? There is no undo.
          {kids > 0 && " Its " + kids + " sub-task" + (kids === 1 ? " stays" : "s stay") + " on this deal and move up a level."}
        </p>
        <Btn size="sm" kind="danger" onClick={() => removeTask(t)}><Trash2 size={11} /> Delete</Btn>
        <button onClick={() => setArmDelTask(null)} className="text-[10.5px] text-slate-500 hover:text-slate-800 flex-none mt-0.5">cancel</button>
      </div>
    );
  };

  const taskRow = (t, depth) => {
    const who = users.find((u) => u.id === t.assignee);
    const late = t.due && t.due < todayStr();
    const edits = Array.isArray(t.edits) ? t.edits : [];
    return (
      <div key={t.id} className={cls("group flex items-center gap-2", depth ? "pl-6" : "")}>
        {depth
          ? <span className="text-slate-300 text-[11px] flex-none leading-none">↳</span>
          : <span className={cls("w-1.5 h-1.5 rounded-full flex-none", late ? "bg-red-500" : t.status === "doing" ? "bg-blue-500" : "bg-slate-300")} />}
        {/* The title, editable in place. It was the one field the inline
            controls could not reach, so a task typed wrong — or written by
            the AI with the wrong client in it — could only be deleted and
            retyped, losing everything already logged against it. */}
        {editTitle && editTitle.id === t.id ? (
          <input autoFocus value={editTitle.text}
            onChange={(e) => setEditTitle({ id: t.id, text: e.target.value })}
            onBlur={() => { applyEdit(t, { title: editTitle.text.trim() || t.title }, "title", t.title, editTitle.text.trim()); setEditTitle(null); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setEditTitle(null);
            }}
            className="text-[12.5px] flex-1 min-w-0 mr-auto border-b border-blue-400 focus:outline-none bg-transparent py-0.5" />
        ) : (
          <span className={cls("leading-snug mr-auto", depth ? "text-[12px] text-slate-600" : "text-[12.5px] text-slate-700")}>{t.title}
            {t.source === "stage" && <span className="ml-1.5 text-[9.5px] uppercase text-blue-500">stage</span>}
            {t.source === "scrum" && <span className="ml-1.5 text-[9.5px] uppercase text-purple-500">scrum</span>}
            {edits.length > 0 && (
              <button onClick={() => setShowEdits(showEdits === t.id ? null : t.id)}
                title={edits.length + " change" + (edits.length === 1 ? "" : "s") + " — see who and when"}
                className="ml-1.5 text-[9.5px] uppercase text-slate-400 hover:text-blue-600">edited</button>
            )}
          </span>
        )}
        {/* Anyone may edit. The log is not a permission check — it is what
            makes an open permission safe to give. */}
        <button onClick={() => setEditTitle({ id: t.id, text: t.title })}
          title="Edit the wording of this task" className="text-slate-300 hover:text-blue-600 flex-none">
          <Pencil size={11} />
        </button>
        {/* only a top-level task can take sub-tasks — two levels, not a tree */}
        {!depth && (
          <button onClick={() => { setSubFor(subFor === t.id ? null : t.id); setSubTitle(""); }}
            title="Add a sub-task under this" className="text-slate-300 hover:text-blue-600 flex-none">
            <Plus size={11} />
          </button>
        )}
        {/* who is doing it — several people work one project, so this is a
            picker, not a label */}
        <select value={t.assignee || ""} title={"Assigned to " + (who ? who.name : "nobody")}
          onChange={(e) => applyEdit(t, { assignee: e.target.value }, "assignee", nameOf(t.assignee), nameOf(e.target.value))}
          className={cls("text-[10px] border border-transparent hover:border-slate-300 focus:border-blue-400 rounded px-0.5 py-0 bg-transparent flex-none max-w-[7rem] cursor-pointer truncate",
            who ? "text-slate-500" : "text-amber-600")}>
          {!who && <option value="">unassigned</option>}
          {users.filter((u) => u.active !== false).map((u) => (
            <option key={u.id} value={u.id}>{u.name.split(" ")[0]}</option>
          ))}
        </select>
        {late && <span className="text-[10px] font-mono font-semibold text-red-600 flex-none">overdue</span>}
        <input type="date" value={t.due || ""} title="Edit the due date"
          onChange={(e) => applyEdit(t, { due: e.target.value }, "due date", t.due || "no date", e.target.value || "no date")}
          className={cls("text-[10px] font-mono border border-transparent hover:border-slate-300 focus:border-blue-400 rounded px-0.5 py-0 bg-transparent flex-none w-[7.2rem] cursor-pointer",
            late ? "text-red-600 font-semibold" : "text-slate-500")} />
        {delBtn(t)}
      </div>
    );
  };

  /* The log, newest first, under whichever row was asked for. Deliberately
     plain: a date, a name, and the two values. "Nikhil → Javad" answers the
     question people actually open this for, which is not "was it changed"
     but "who changed it, and what was it before". */
  const editLog = (t) => {
    const edits = Array.isArray(t.edits) ? t.edits : [];
    if (showEdits !== t.id || !edits.length) return null;
    return (
      <div key={t.id + "-log"} className="pl-6 pb-1 space-y-0.5 border-l-2 border-slate-100 ml-1">
        {[...edits].reverse().map((e, i) => (
          <p key={i} className="text-[10.5px] text-slate-400 leading-snug">
            <span className="font-mono">{fmtDate(e.at)}</span>
            {" · "}{nameOf(e.by)} changed the {e.field}
            {e.from || e.to ? <> from <span className="text-slate-600">{e.from || "—"}</span> to <span className="text-slate-600">{e.to || "—"}</span></> : null}
          </p>
        ))}
      </div>
    );
  };

  // A sub-task hangs off its parent and inherits the parent's assignee and
  // date unless the user says otherwise — the common case is "part of that,
  // same person, same deadline".
  const addSub = (parent) => {
    const title = subTitle.trim();
    if (!title) return;
    if (!openTaskDupe(tasks, d.companyId, title, d.id)) {
      saveTasks([makeTask({
        companyId: d.companyId, dealId: d.id,
        assignee: parent.assignee || d.ownerId || me.id, author: me.id,
        title, details: "Sub-task of: " + parent.title, due: parent.due,
        branchedFrom: parent.id,
      }), ...tasks]);
    }
    setSubTitle(""); setSubFor(null);
  };

  // A task the user wrote, for whoever they chose. source:"manual" keeps it
  // visibly distinct from anything the AI proposed.
  const addTask = () => {
    const title = newTask.title.trim();
    if (!title) return;
    const assignee = newTask.assignee || d.ownerId || me.id;
    if (openTaskDupe(tasks, d.companyId, title, d.id)) {
      setNewTask({ title: "", due: "", assignee });
      return;                       // already on this deal — nothing to add
    }
    saveTasks([makeTask({ companyId: d.companyId, dealId: d.id, assignee, author: me.id,
      title, due: newTask.due }), ...tasks]);
    setNewTask({ title: "", due: "", assignee });
  };

  // The duplicate deal — opened twice, or brought in twice by a migration.
  // Typing the code is the guard: this cannot be undone, and the deal's own
  // history goes with it. Tasks and RFQ links survive, detached to the
  // company, so nobody's work disappears with the wrong click.
  /* ─── MERGING A DUPLICATE INTO THE REAL PROJECT ──────────────────────────
     One job opened twice — "Home" and "Distribution" on the same client —
     leaves two pipelines, each holding half the tasks and half the touches,
     and no card that tells the truth about either.

     Deleting the spare is not the answer: its tasks and touches are
     `on delete set null`, so they would survive attached to nothing,
     company-wide and visible in no deal room. The work has to move first.

     This deal is the one that GOES. The picker names the one that stays,
     so the sentence reads the way the action does. */
  const [mergeInto, setMergeInto] = useState("");
  const [merging, setMerging] = useState(false);
  const mergeTargets = (deals || []).filter((x) => x.companyId === d.companyId && x.id !== d.id);
  const mergeDeal = async () => {
    const target = mergeTargets.find((x) => x.id === mergeInto);
    if (!target || merging) return;
    const mine = (data.tasks || []).filter((t) => t.dealId === d.id).length;
    const touches = "its logged calls, mails and meetings";
    if (!window.confirm(
      "Merge " + d.did + (dealProduct(d) ? " (" + dealProduct(d) + ")" : "") + " INTO "
      + target.did + (dealProduct(target) ? " (" + dealProduct(target) + ")" : "") + "?\n\n"
      + "Everything filed against " + d.did + " moves across: " + (mine ? mine + " task(s), " : "")
      + touches + ", promises, LLDs and RFQ links.\n\n"
      + d.did + " is then deleted, and its own phase and temperature history goes with it — "
      + "two stage histories cannot be merged into one honest sequence.\n\nThis cannot be undone.")) return;

    setMerging(true);
    const r = await mergeDeals(d.id, target.id);
    setMerging(false);
    if (!r.ok) { window.alert(r.error || "Merge failed — nothing was deleted. Try again."); return; }
    // Mirror it locally so the board is right before the next reload.
    if (saveTasks) saveTasks((data.tasks || []).map((t) => (t.dealId === d.id ? { ...t, dealId: target.id } : t)));
    if (data.setRfq) data.setRfq((data.rfq || []).map((l) => (l.dealId === d.id ? { ...l, dealId: target.id } : l)));
    saveDeals(deals.filter((x) => x.id !== d.id));
    onClose();
  };

  const delDeal = async () => {
    const open = (data.tasks || []).filter((t) => t.dealId === d.id && t.status !== "done").length;
    const links = (data.rfq || []).filter((l) => l.dealId === d.id).length;
    const typed = window.prompt(
      "Delete deal " + d.did + (comp ? " (" + comp.name + ")" : "") + "?\n\n"
      + "Its phase history, stage plan and temperature history are deleted with it — this cannot be undone.\n"
      + (open || links
          ? (open ? open + " open task" + (open === 1 ? "" : "s") : "")
            + (open && links ? " and " : "")
            + (links ? links + " RFQ link" + (links === 1 ? "" : "s") : "")
            + " stay on the company, no longer tied to a deal.\n"
          : "")
      + "\nType the deal ID to confirm:");
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== String(d.did).trim().toLowerCase()) {
      window.alert("That didn't match " + d.did + " — nothing deleted.");
      return;
    }
    if (!(await deleteDeal(d.id))) {
      window.alert("Could not delete — check the connection and try again.");
      return;
    }
    // Mirror the database locally: the deal goes, its tasks and RFQ links
    // detach rather than vanish.
    if (saveTasks) saveTasks((data.tasks || []).map((t) => (t.dealId === d.id ? { ...t, dealId: "" } : t)));
    if (data.setRfq) data.setRfq((data.rfq || []).map((l) => (l.dealId === d.id ? { ...l, dealId: "" } : l)));
    saveDeals(deals.filter((x) => x.id !== d.id));
    onClose();
  };
  const ns = nextStepState(d, tasks, deals);
  const ph = d.lost ? "lost" : d.stage === "po" ? "won" : (d.temperature || "cold");
  const rfqB = rfqBadgeFor(d, data.rfq, data.deals);

  // The story, phase by phase: what each one actually produced, straight from
  // the record — no AI call, so the room opens instantly. Segments follow the
  // temperature history, so a deal that bounced shows every visit.
  const PH_SET = ["cold", "warm", "rfq", "hot"];
  const story = (() => {
    const moves = [...(d.tempHistory || [])].sort((a, b) => (a.at < b.at ? -1 : 1));
    const segs = [];
    let cur = moves.length ? (moves[0].from || "cold") : (d.temperature || "cold");
    let curAt = d.createdAt || "";
    for (const m of moves) {
      segs.push({ phase: cur, from: curAt, to: m.at, why: m.why || "",
        ai: m.decided === "ai", gated: m.decided === "ai_confirmed", kind: m.kind || "conversion", by: m.by });
      cur = PH_SET.includes(m.to) ? m.to : cur;
      curAt = m.at;
    }
    if (!d.lost && d.stage !== "po") segs.push({ phase: cur, from: curAt, to: "", current: true });
    const inWin = (at, s) => at && (!s.from || at >= s.from) && (!s.to || at < s.to);
    return segs.filter((s) => PH_SET.includes(s.phase)).map((s) => {
      const items = [];
      if (s.phase === "cold" && comp && comp.plan && comp.plan.research && comp.plan.research.about)
        items.push("Research on file: " + String(comp.plan.research.about).slice(0, 130));
      const tw = (touches || []).filter((t) => belongsToDeal(t, d, deals) && inWin(t.at, s));
      if (tw.length) items.push(tw.length + " client touch" + (tw.length > 1 ? "es" : "") + " — latest: " + (tw[0].subject || tw[0].kind || "logged"));
      for (const cm of (commits || []).filter((c) => belongsToDeal(c, d, deals) && inWin(c.createdAt, s)).slice(0, 2))
        items.push((cm.side === "us" ? "We promised: " : "They promised: ") + cm.what + (cm.status !== "open" ? " (" + cm.status + ")" : ""));
      if (s.phase === "rfq" && rfqB && rfqB.link)
        items.push(rfqB.link.status === "submitted"
          ? "Client filled the RFQ: " + String((rfqB.link.response || {}).need || "").slice(0, 130)
          : "RFQ link " + rfqB.link.status + (rfqB.link.contactName ? " to " + rfqB.link.contactName : ""));
      const days = Math.max(0, Math.round(((s.to ? new Date(s.to).getTime() : Date.now()) - new Date(s.from || Date.now()).getTime()) / 86400000));
      return { ...s, days, items };
    });
  })();


  /* ─── ASKING FOR THE READING, AND GETTING ONE BACK ───────────────────────
     Two things used to sink this quietly. The reply had 400 tokens to come
     back in, while the prompt it answers now carries 25 touches and up to
     6000 characters of project context — and a reply cut off mid-JSON parses
     as nothing at all, indistinguishable from no reply. And a 20-second
     ceiling on a prompt that size reads to the user as a dead button.
     1200 tokens, 45 seconds, and one leaner retry that shows the model its
     own unparseable answer before giving up.                              */
  const judgeTemp = async () => {
    const ask = (convo) => withTimeout(askClaude(
      tempSystem(d, comp, dealEvidence(d, comp, tasks, touches, commits, deals), data.contacts),
      convo, { maxTokens: 1200 }), 45000);
    const first = [{ role: "user", content: "Judge the temperature now." }];
    let reply = await ask(first);
    let v = extractMarkedJSON(reply, "TEMP_JSON");
    if (!v) {
      v = extractMarkedJSON(await ask([...first,
        { role: "assistant", content: String(reply).slice(0, 2000) },
        { role: "user", content: "That did not parse. Reply with the single TEMP_JSON line and nothing else." },
      ]), "TEMP_JSON");
    }
    if (!v) throw new Error("The AI answered, but not in a form the tool could read. Try once more.");
    if (!PH_SET.includes(v.temperature)) throw new Error("The AI named a phase that does not exist (“" + String(v.temperature || "").slice(0, 24) + "”). Try once more.");
    return v;
  };

  const reassess = async () => {
    setBusyTemp(true); setErr("");
    try {
      const v = await judgeTemp();
      if (v.temperature !== d.temperature) {
        /* kind 'reading': the AI re-read what was already on the record. It
           moves the deal, and it is not a conversion — nobody sold anything.
           The reason has a floor because the server requires one; an empty
           `why` would otherwise be refused and the reassessment lost. */
        const why = (v.why || "").trim() || "Reassessed from the record by the AI";
        setTemperature(d.id, { from: d.temperature, to: v.temperature, why, decided: "ai", kind: "reading", by: me.id });
        patchDeal({ temperature: v.temperature, temperatureAt: nowTS(), temperatureWhy: why,
          tempHistory: [...(d.tempHistory || []), { from: d.temperature, to: v.temperature, why, decided: "ai", kind: "reading", at: nowTS() }] });
      } else {
        patchDeal({ temperatureAt: nowTS(), temperatureWhy: v.why || d.temperatureWhy });
      }
    } catch (e) {
      /* One message for every cause used to mean the button told nobody
         anything: a timeout, an expired API key, a reply cut off mid-JSON and
         a phase name that does not exist all read as "try again", and only
         one of those gets better by trying again. Each says what it is now. */
      const m = String((e && e.message) || "");
      setErr(m === "timeout" ? "The AI took too long to answer (over 45 seconds). Try again."
        : m.startsWith("AI request failed") ? "The AI service refused the request — " + m.replace(/^AI request failed \(|\)$/g, "") + ". This will keep failing until it is fixed; tell an admin."
        : m || "Could not judge the temperature — try again.");
    }
    setBusyTemp(false);
  };

  /* commitStepWith and NextStepModal are gone with the "next prospect
     steps" button that was their only door. A next step was never a
     different object from a task — committing one already raised a task
     assigned to the deal owner, which is precisely why the room showed
     the same promise twice. Adding a task below IS committing now.
     deals.next_step still gets written by the copilot and the Scrum
     Master, and the header shows it; nothing here writes it. */
  // GENERATE TASKS — repeatable: audits every open task against the step and
  // the record, applies the realignment, and reports what changed.
  const realignTasks = async () => {
    if (realigning) return;
    setRealigning(true); setRealignNote("");
    try {
      const open = tasks.filter((t) => t.status !== "done" && (t.dealId === d.id || (!t.dealId && t.companyId === d.companyId)));
      const lines = open.map((t) => "• " + t.title + (t.due ? " (due " + fmtDate(t.due) + ")" : " (no date)")
        + (t.status === "doing" ? " [in progress]" : "")
        + (t.source === "manual" ? " [written by the user]" : "")).join("\n");
      // A long task list needs a long answer — a tight budget truncated the
      // JSON mid-op and looked like "no brain". Budget scales, timeout too.
      const reply = await withTimeout(askClaude(realignSystem(d, comp, lines, dealEvidence(d, comp, tasks, touches, commits, deals), data.contacts),
        [{ role: "user", content: "Realign the tasks." }], { maxTokens: 2000 }), 45000);
      const v = extractMarkedJSON(reply, "REALIGN_JSON");
      if (!v || !Array.isArray(v.ops)) throw new Error("no ops");
      let next = [...tasks];
      const matchIn = (list, title) => { const w = normTitle(title); return list.find((t) => t.status !== "done" && (t.dealId === d.id || (!t.dealId && t.companyId === d.companyId)) && (normTitle(t.title) === w || normTitle(t.title).includes(w) || w.includes(normTitle(t.title)))); };
      let dropped = 0, edited = 0, added = 0;
      for (const op of v.ops.slice(0, 12)) {
        try {
          if (op.op === "drop" && op.task) {
            const t0 = matchIn(next, op.task);
            // Never delete a task a person wrote, and never one already
            // started. The realigner exists to tidy its own suggestions.
            if (t0 && t0.status !== "doing" && t0.source !== "manual") {
              deleteTask(t0.id); next = next.filter((x) => x.id !== t0.id); dropped++;
            }
          }
          if (op.op === "retitle" && op.task && op.title) {
            const t0 = matchIn(next, op.task);
            if (t0) { next = next.map((x) => (x.id === t0.id ? { ...x, title: String(op.title) } : x)); edited++; }
          }
          if (op.op === "due" && op.task && op.due) {
            const t0 = matchIn(next, op.task);
            if (t0) { next = next.map((x) => (x.id === t0.id ? { ...x, due: String(op.due) } : x)); edited++; }
          }
          if (op.op === "add" && op.title && !openTaskDupe(next, d.companyId, op.title, d.id)) {
            next = [makeTask({ companyId: d.companyId, dealId: d.id, assignee: d.ownerId || me.id, author: me.id,
              title: String(op.title), details: "Suggested by the AI — aligned to the step and the record.",
              due: op.due, source: "stage" }), ...next];
            added++;
          }
        } catch (e) { /* one bad op never sinks the pass */ }
      }
      // This used to re-add the committed step as a task if realign had
      // dropped it — a guard that only made sense while the step was a
      // separate record that could go missing from its own list.
      if (dropped + edited + added > 0) saveTasks(next);
      setRealignNote((v.summary ? v.summary + " — " : "") + (dropped + edited + added === 0 ? "already aligned, nothing to change." : "dropped " + dropped + " · edited " + edited + " · added " + added));
    } catch (e) { setRealignNote("Couldn't realign — try again."); }
    setRealigning(false);
  };

  // The deal's NEXT TASKS: raised by scrums or when the deal reached this
  // stage. They are completed in My Tasks (where the AI checks the evidence),
  // never ticked off here. Scoped to THIS deal — a company-level task only
  // appears when there is one live deal it could belong to.
  // Two levels, no third. A task belongs to the deal; a sub-task belongs to
  // a task, via the self-referencing branched_from that sales.tasks has
  // carried since 13-task-gate.sql — so this needs no migration. An orphan
  // (its parent closed or was deleted) is shown at the top level rather
  // than hidden.
  const dealOpen = tasks
    .filter((t) => t.status !== "done" && belongsToDeal(t, d, deals))
    .sort((a, b) => ((a.due || "9999") < (b.due || "9999") ? -1 : 1));
  const openIds = new Set(dealOpen.map((t) => t.id));
  const subsOf = (id) => dealOpen.filter((t) => t.branchedFrom === id);
  const roots = dealOpen.filter((t) => !t.branchedFrom || !openIds.has(t.branchedFrom)).slice(0, 8);
  const dealTasks = roots.flatMap((r) => [r, ...subsOf(r.id)]);
  /* WHAT WAS DONE, kept rather than vanished. A finished task used to drop
     out of this list entirely, which left a deal looking like nothing had
     happened on it — the one question a deal room exists to answer. They
     now sit struck through at the bottom, newest first, so the list reads
     as "what is owed" above and "what has been done" below.

     Flat, not nested: a completed sub-task under a completed parent adds a
     layer of indentation to tell you nothing. Newest first because the
     useful end of a history is the recent end.

     Capped at 30. This is a record, not an archive — the full history of a
     task lives on the task — and an unbounded list behind a scrollbar is
     still a page that takes a second to render on a long-running deal. */
  const dealDone = tasks
    .filter((t) => t.status === "done" && belongsToDeal(t, d, deals))
    .sort((a, b) => String(b.doneAt || b.due || "").localeCompare(String(a.doneAt || a.due || "")))
    .slice(0, 30);
  // Company-level tasks that reach no deal room because this client runs
  // more than one project. Empty by definition on a single-project client:
  // there, belongsToDeal already shows them in the list above.
  const orphans = tasks.filter((t) => t.status !== "done" && !t.dealId
    && t.companyId && t.companyId === d.companyId && !belongsToDeal(t, d, deals));
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 overflow-y-auto" onClick={onClose}>
      <div className="max-w-5xl mx-auto my-4 md:my-8 bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>

        {/* header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-3 flex-wrap bg-slate-50/60">
          <div className="min-w-0 mr-auto">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-bold text-slate-900 truncate">{comp ? comp.name : "Deal"}</h2>
              <span className="font-mono text-xs text-slate-400">{d.did}</span>
              <Chip color={ph === "won" ? "green" : ph === "lost" ? "slate" : tempColor(d.temperature)}>
                {ph === "won" ? "CLOSED WON" : ph === "lost" ? "CLOSED LOST" : ph.toUpperCase()}
              </Chip>
              {rfqB && <Chip color={rfqB.color}>{rfqB.label}</Chip>}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
              {/* The value was write-once: set at creation and then nowhere
                  to correct it, so a stray arrow key that turned 0 into -1
                  was permanent. Editable here, and it cannot go negative. */}
              <span className="flex items-center text-slate-600" title="Estimated value — edit it here">
                ₹<input type="number" min="0" step="10000" value={d.value || 0}
                  onChange={(e) => patchDeal({ value: Math.max(0, Number(e.target.value) || 0) })}
                  onWheel={(e) => e.currentTarget.blur()}
                  className="font-mono tabular-nums text-xs bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none text-slate-600 w-24 py-0.5" />
                <span className="text-slate-400 ml-1">{d.value ? "· " + fmtINRc(d.value) : ""}</span>
              </span>
              {/* what this deal is FOR — editable right here, because it is
                  the only thing telling two live deals on one company apart */}
              <input value={d.product || ""} maxLength={PRODUCT_MAX}
                onChange={(e) => patchDeal({ product: e.target.value })}
                placeholder="+ what we're building"
                className="text-xs bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none text-slate-700 placeholder:text-slate-300 w-40 py-0.5" />
              {/* PRIMARY — who brought it in and is answerable for it.
                  Always editable, right here. */}
              <Sel className="w-36 text-xs py-0.5" value={owner ? owner.id : ""} title="Primary — brought the deal in, answerable for it"
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  /* Promoting the secondary is a real move (a handover), and
                     the same person must not end up in both seats — the
                     database refuses it and it would double-count them. */
                  patchDeal(id === d.secondaryOwnerId ? { ownerId: id, secondaryOwnerId: "" } : { ownerId: id });
                }}>
                {!owner && <option value="">— assign a primary —</option>}
                {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Sel>
              {/* SECONDARY — also working it, so it is on their board too.
                  Optional, and the empty option has to stay selectable: this
                  is the only way to take someone back off a deal. */}
              <Sel className="w-36 text-xs py-0.5" value={d.secondaryOwnerId || ""} title="Secondary — also working this deal; it shows on their board too"
                onChange={(e) => patchDeal({ secondaryOwnerId: e.target.value })}>
                <option value="">+ add a secondary</option>
                {users.filter((u) => u.active !== false && u.id !== d.ownerId)
                  .map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Sel>
              {comp && comp.city ? <span>· {comp.city}</span> : null}
              {d.createdAt ? <span>· started {fmtDate(d.createdAt)}</span> : null}
            </p>
            {/* This project's own person. A company can have several projects
                with a different POC on each; unset falls back to the company
                contact and says so, so nobody mistakes it for a real answer. */}
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
              <Users size={12} className="text-slate-400" />
              {/* THE PICKER SHOWS WHO IS ACTUALLY ON THE PROJECT.

                  It used to read "— company contact —" whenever this deal
                  had no contact of its own. That is literally true and
                  reads as EMPTY — people added a contact on the company,
                  came back here, saw a blank-looking box and reported the
                  contact missing, while the resolved name sat in the line
                  beside it the whole time.

                  So the unset option now carries the name that is in force,
                  marked as coming from the company. Nothing is written to
                  the deal: picking a person still overrides, and picking
                  this entry still means "whoever the company's primary is",
                  which keeps following the company if it changes. */}
              {(() => {
                const mine = (data.contacts || []).filter((x) => x.companyId === d.companyId);
                const poc = dealContact(d, comp, data.contacts);
                const fallbackLabel = poc && poc.inherited
                  ? poc.name + (poc.role ? " · " + poc.role : "") + " — from the company"
                  : mine.length ? "— pick the contact for this project —"
                  : "— no contact on this client —";
                return (
                  <Sel className="w-56 text-xs py-0.5" value={d.contactId || ""}
                    title="Who to call about this project. Unset follows the company's primary contact."
                    onChange={(e) => patchDeal({ contactId: e.target.value })}>
                    <option value="">{fallbackLabel}</option>
                    {mine.map((x) => <option key={x.id} value={x.id}>{x.name}{x.role ? " · " + x.role : ""}</option>)}
                  </Sel>
                );
              })()}
              {(() => {
                const poc = dealContact(d, comp, data.contacts);
                if (!poc) return <span className="text-amber-700">no contact on file — add one on the company page</span>;
                return <span className={poc.inherited ? "text-slate-400" : "text-slate-600"}>
                  {contactLine(poc)}{poc.inherited ? " · inherited from the company" : ""}
                </span>;
              })()}
            </p>
          </div>
          {comp && <button onClick={() => { onClose(); openCompany(comp.id); }} className="text-xs text-blue-600 hover:underline">open the company →</button>}
          {/* Merge sits beside delete because it is the thing people reach
              for delete to do. Only shown when there IS another project on
              this client to merge into. */}
          {(me.role === "admin" || d.ownerId === me.id) && mergeTargets.length > 0 && (
            <span className="flex items-center gap-1 flex-none">
              <Sel className="w-40 text-xs py-0.5" value={mergeInto} disabled={merging}
                title="Merge this project into another on the same client"
                onChange={(e) => setMergeInto(e.target.value)}>
                <option value="">merge into…</option>
                {mergeTargets.map((x) => (
                  <option key={x.id} value={x.id}>{dealProduct(x) || x.did}</option>
                ))}
              </Sel>
              {mergeInto && (
                <Btn size="sm" kind="danger" className="" title="Move everything across and delete this one"
                  disabled={merging} onClick={mergeDeal}>
                  {merging ? <Loader2 size={11} className="animate-spin" /> : <GitBranch size={11} />} Merge
                </Btn>
              )}
            </span>
          )}
          {/* Deleting stays with the primary and admins. A secondary can work
              the deal; destroying it is the accountable person's call. */}
          {(me.role === "admin" || d.ownerId === me.id) && (
            <button title="Delete this deal" onClick={delDeal}
              className="text-slate-300 hover:text-red-600 p-1"><Trash2 size={15} /></button>
          )}
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1"><X size={18} /></button>
        </div>

        <div className="p-6 grid lg:grid-cols-[1fr,21rem] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          {/* ─── PORTALLED OUT OF THE DEAL ROOM, DELIBERATELY ─────────────
              These three were rendered here, nested inside the Deal Room's
              panel — which carries `overflow-hidden`, sits inside a
              `fixed … overflow-y-auto` backdrop, and inside `<main class="…
              fade">`, whose entrance animation sets a `transform`.

              A `position: fixed` child escapes `overflow` only while NO
              ancestor establishes a containing block, and an animated
              `transform` establishes one. For as long as that holds, the
              gate's backdrop still paints over the viewport while its white
              panel is positioned and clipped against `<main>` instead — a
              dimmed screen with no modal on it and nothing in the console,
              which is precisely the reported fault. The `absolute` dropdown
              that used to live here needed no such help: `overflow-hidden`
              clips it outright.

              A portal to document.body takes all of them out of that
              ancestry, so no future `transform`, `filter`, `contain` or
              `overflow` anywhere in the Deal Room can hide them again. */}
          {pickPhase && createPortal(
            <PhasePicker deal={d} onPick={(k) => { setPickPhase(false); setMoveTo(k); }}
              onClose={() => setPickPhase(false)} />, document.body)}
          {moveTo && createPortal(
            <PhaseMoveChat me={me} move={{ deal: d, to: moveTo }} data={data} deals={deals}
              saveDeals={saveDeals} saveTasks={saveTasks} saveCompanies={saveCompanies}
              onClose={() => setMoveTo(null)} />, document.body)}
          {correcting && createPortal(
            <PhaseCorrectionModal me={me} deal={d} comp={comp} data={data}
              saveDeals={saveDeals} saveCompanies={saveCompanies} onClose={() => setCorrecting(false)} />,
            document.body)}
        {/* 0 · WHAT THIS PROJECT IS — the deal's own background, in the
              salesperson's words. Every deal-level prompt reads it, so a
              company with three projects stops getting answers about the
              wrong one. Saved on blur; nothing else to press. */}
          <DealContext deal={d} onSave={(v) => patchDeal({ context: v })} />
          {/* 1 · WHAT HAPPENED — and, on the last row, what is going on now */}
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Lbl className="mr-auto">What happened</Lbl>
              {rfqB && rfqB.link && rfqB.link.status !== "submitted" && (
                <button onClick={() => navigator.clipboard?.writeText(rfqUrl(rfqB.link.id))} className="text-xs text-blue-600 hover:underline flex items-center gap-1"><Copy size={11} /> copy the RFQ link</button>
              )}
              {/* THE DOOR. Until now the only way to change a phase was to
                  drag a card on the pipeline board — no button, no menu,
                  nothing from inside the project. That, rather than
                  mis-filing, is why most deals have never moved. */}
              {!d.lost && (
                <div className="relative">
                  <button onClick={() => setPickPhase(true)}
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1">
                    <ArrowRight size={11} /> change phase
                  </button>
                </div>
              )}
              {me.role === "admin" && (
                <button onClick={() => setCorrecting(true)}
                  title="Set the phase directly, with a written justification. Recorded as an administrative correction and kept out of conversion figures."
                  className="text-xs text-slate-400 hover:text-slate-700 hover:underline flex items-center gap-1">
                  <Settings size={11} /> correct phase
                </button>
              )}
              <button onClick={reassess} disabled={busyTemp} className="text-xs text-blue-600 hover:underline flex items-center gap-1">
                {busyTemp ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} reassess the phase
              </button>
            </div>
            <div>
              {story.map((s, i) => (
                <div key={i} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className={cls("w-3 h-3 rounded-full border-2 flex-none mt-0.5",
                      s.current ? "bg-blue-500 border-blue-500" : "bg-white border-slate-300")} />
                    {i < story.length - 1 && <span className="w-px flex-1 bg-slate-200 my-0.5" />}
                  </div>
                  <div className="pb-3.5 min-w-0 flex-1 -mt-0.5">
                    <p className="flex items-center gap-2 flex-wrap">
                      <span className={cls("font-bold uppercase tracking-wide text-xs", s.current ? "text-blue-700" : "text-slate-500")}>{s.phase}</span>
                      <span className="text-[11px] font-mono text-slate-400">{s.days}d{s.current ? " · now" : ""}</span>
                      {s.current && d.temperatureWhy && <span className="text-[11px] text-slate-500">— {d.temperatureWhy}</span>}
                    </p>
                    {s.items.map((it, j) => (
                      <p key={j} className="text-xs text-slate-600 mt-1 leading-snug flex gap-1.5"><span className="text-slate-300 flex-none">▸</span><span className="min-w-0">{it}</span></p>
                    ))}
                    {!s.items.length && !s.current && <p className="text-xs text-slate-400 mt-1">nothing on the record from this phase.</p>}
                    {s.why && !s.current && (
                      <p className="text-xs text-slate-500 mt-1 leading-snug flex gap-1.5">
                        <span className={cls("flex-none", s.kind === "correction" ? "text-slate-400" : "text-green-500")}>↳</span>
                        <span>
                          {/* A correction is not a sale and must never read as
                              one here. 'ai_confirmed' is the first badge that
                              can say a gate actually passed, rather than that
                              somebody typed a line. */}
                          {s.kind === "correction"
                            ? <>corrected by {nameOf(s.by) === "nobody" ? "an admin" : nameOf(s.by)}<span className="text-slate-400"> (not a conversion)</span>: </>
                            : s.kind === "regression" ? <>moved back: </>
                            : s.kind === "reading" ? <>re-read by the AI: </>
                            : <>moved on{s.gated ? " (gate passed)" : s.ai ? " (AI)" : ""}: </>}
                          {s.why}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2 · THE WORK — ONE section, not two. "Commitment" and "Tasks"
             were separate boxes saying the same thing in different words,
             and the top one wrote into the bottom one: committing a step
             raised a task, so the same promise appeared twice. Committed is
             a verdict about this list — somebody's name on live work, with a
             date — so it is a chip on the list's header, and adding a task
             here IS committing. */}
          {/* Same signal as the card on the board — dealSignal, not a second
              copy of the rule. Green reads as "nothing wrong here" and so
              stays the plain border rather than a wash of colour. */}
          <div className={cls("border rounded-xl p-4", (() => {
            const sig = dealSignal(d, ns);
            return sig === "red" ? "border-red-300 bg-red-50/60"
              : sig === "amber" ? "border-amber-300 bg-amber-50/50" : "border-slate-200";
          })())}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="flex items-center gap-2">
                {/* The headline number is what is OWED. Done is counted
                    beside it, not added into it — "4 tasks" meaning one
                    open and three finished is how a deal looks busy and
                    reads as stalled. */}
                <Lbl>Tasks on this deal{dealTasks.length ? " · " + dealTasks.length : ""}
                  {dealDone.length ? <span className="font-normal text-slate-400"> · {dealDone.length} done</span> : null}</Lbl>
                {/* Committed is not a thing beside the list, it is a verdict
                    ABOUT the list — so it is a chip on the list's own header. */}
                {ns.key !== "closed" && (
                  <Chip color={ns.key === "overdue" ? "red" : ns.key === "committed" ? "green" : "amber"}>
                    {ns.key === "overdue" ? "overdue" : ns.key === "committed" ? "committed" : "not committed"}
                  </Chip>
                )}
              </span>
              {/* STATUS IS CHANGED WHERE THE EVIDENCE IS CHECKED. This room
                  can reassign a task and move its date, but starting and
                  finishing one happens in My Tasks, because that is where
                  the completion questions and the file check live. Rather
                  than leave people hunting for it, this takes them there
                  filtered to this client, with the deal room closed behind
                  them so they do not come back to a stale copy. */}
              {openTasks && (dealTasks.length > 0 || dealDone.length > 0) && (
                <button onClick={() => { onClose(); openTasks(d.companyId); }}
                  title="Open My Tasks, filtered to this client, to start or complete a task"
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1">
                  <ListTodo size={11} /> Update status
                </button>
              )}
              {/* The ONLY way the AI adds tasks: asked for, by this button. It
                  audits what is already here and fills the gaps. */}
              <button onClick={realignTasks} disabled={realigning}
                className="text-xs text-blue-600 hover:underline flex items-center gap-1">
                {realigning ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} Suggest tasks
              </button>
            </div>
            {ns.key === "overdue" && (
              <p className="text-xs font-bold text-red-700 mt-2 flex items-center gap-1">
                <AlertTriangle size={12} /> OVERDUE since {fmtDate(ns.due)}
                {ns.late > 1 ? " · " + ns.late + " dates missed" : ""}
              </p>
            )}
            {/* Committed on the strength of the tasks: what is still owed is
                the update, and that is the only thing worth saying here. */}
            {(ns.key === "committed" || ns.key === "overdue") && ns.tasks > 0 && (
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {ns.tasks} assigned{ns.due && ns.key !== "overdue" ? ", next due " + fmtDate(ns.due) : ""} — still owed: whether {ns.tasks === 1 ? "it is" : "they are"} done.
                {ns.unowned > 0 && (
                  <span className="text-amber-700"> {ns.unowned} more {ns.unowned === 1 ? "has" : "have"} nobody on {ns.unowned === 1 ? "it" : "them"}.</span>
                )}
              </p>
            )}
            {ns.key === "none" && (
              <p className="text-xs text-amber-800 leading-relaxed mt-1.5">
                {ns.unowned > 0
                  ? "Not committed — " + ns.unowned + " task" + (ns.unowned === 1 ? "" : "s") + " with nobody on " + (ns.unowned === 1 ? "it" : "them") + ". Put a name and a date on " + (ns.unowned === 1 ? "it" : "them") + " and this deal is committed."
                  : ns.closedOut
                    ? "Every task here is done and nothing is owed next. Add the next one below."
                    : "Nothing owed on this deal yet. Add a task below with a name and a date — that is the commitment."}
              </p>
            )}
            {/* The committed step used to be printed here as its own
                sentence. It is now a badge on the task that IS the step —
                see taskRow — so there is nothing left to disagree with. */}
            {realignNote && <p className="text-[10.5px] text-slate-500 mt-1">{realignNote}</p>}
            {/* BOUNDED, NOT FREE-FALL. Once finished tasks stay on the list
                a long-running deal would push everything under it off the
                screen, so the list gets its own scrollbar and the rest of
                the room keeps its position. The height is a max, so a deal
                with three tasks is still three tasks tall. */}
            <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 space-y-1 max-h-96 overflow-y-auto pr-1">
              {roots.map((r) => (
                <React.Fragment key={r.id}>
                  {taskRow(r, 0)}
                  {delConfirm(r, 0)}
                  {editLog(r)}
                  {subsOf(r.id).map((k) => <React.Fragment key={k.id}>{taskRow(k, 1)}{delConfirm(k, 1)}{editLog(k)}</React.Fragment>)}
                  {subFor === r.id && (
                    <div className="flex items-center gap-1.5 pl-6">
                      <span className="text-slate-300 text-[11px] flex-none">↳</span>
                      <input autoFocus value={subTitle} placeholder={"Sub-task of “" + r.title.slice(0, 32) + "”…"}
                        onChange={(e) => setSubTitle(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") addSub(r); if (e.key === "Escape") { setSubFor(null); setSubTitle(""); } }}
                        className="text-[12px] flex-1 min-w-0 border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none bg-transparent placeholder:text-slate-300 py-0.5" />
                      <Btn size="sm" disabled={!subTitle.trim()} onClick={() => addSub(r)}>Add</Btn>
                      <button onClick={() => { setSubFor(null); setSubTitle(""); }} className="text-slate-300 hover:text-slate-600"><X size={11} /></button>
                    </div>
                  )}
                </React.Fragment>
              ))}
              {!dealTasks.length && !dealDone.length && <p className="text-xs text-slate-400">No tasks yet — add what you actually plan to do, and break any of them into sub-tasks with the +. “Suggest tasks” is there if you want the AI's view.</p>}
              {!dealTasks.length && dealDone.length > 0 && <p className="text-xs text-amber-800">Nothing owed right now — everything below is done. Add the next one.</p>}

              {/* DONE — the history, not a to-do list. Struck through and
                  dimmed so it never reads as outstanding, and no pickers:
                  reassigning or re-dating something already finished is not
                  a thing anyone means to do from here. Reopening lives in
                  My Tasks, where the evidence is. */}
              {dealDone.length > 0 && (
                <div className="pt-2 mt-1 border-t border-dashed border-slate-200">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">
                    Done · {dealDone.length}{dealDone.length === 30 ? " most recent" : ""}
                  </p>
                  {dealDone.map((t) => {
                    const who = users.find((u) => u.id === t.assignee);
                    return (
                      <React.Fragment key={t.id}>
                      <div className="flex items-center gap-2 py-0.5 opacity-60">
                        <Check size={11} className="text-green-600 flex-none" />
                        <span className="text-[12px] text-slate-500 line-through leading-snug mr-auto">{t.title}</span>
                        {who && <span className="text-[10px] text-slate-400 flex-none">{who.name.split(" ")[0]}</span>}
                        <span className="text-[10px] font-mono text-slate-400 flex-none w-[7.2rem] text-right">
                          {t.doneAt ? fmtDate(t.doneAt) : t.due ? fmtDate(t.due) : ""}
                        </span>
                        {delBtn(t, true)}
                      </div>
                      {delConfirm(t, 0)}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              {/* STRANDED WORK. Tasks raised against the company with no
                  project on them. On a client with one live deal they
                  already show above, via the lone-deal fallback; with
                  several, they belong to none and are invisible in every
                  deal room. Rather than guess, show them here and let one
                  click claim them — and never presume they are all ours. */}
              {orphans.length > 0 && (
                <div className="mt-2 pt-2 border-t border-dashed border-amber-200">
                  <p className="text-[10.5px] font-bold uppercase tracking-wide text-amber-600">
                    {orphans.length} task{orphans.length === 1 ? "" : "s"} on {comp ? comp.name : "this client"} with no project
                  </p>
                  <p className="text-[10.5px] text-slate-400 mb-1">
                    This client has several live projects, so these sit on none of them. Claim any that belong here.
                  </p>
                  {orphans.slice(0, 5).map((t) => (
                    <div key={t.id} className="flex items-center gap-2 py-0.5">
                      <span className="text-[12px] text-slate-600 mr-auto truncate">{t.title}</span>
                      {t.due && <span className="text-[10px] font-mono text-slate-400 flex-none">{fmtDate(t.due)}</span>}
                      <button onClick={() => saveTasks(tasks.map((x) => (x.id === t.id ? { ...x, dealId: d.id } : x)))}
                        className="text-[11px] text-blue-600 hover:underline flex-none">→ this project</button>
                    </div>
                  ))}
                  {orphans.length > 5 && <p className="text-[10.5px] text-slate-400">…and {orphans.length - 5} more.</p>}
                </div>
              )}

              {/* ADD YOUR OWN — the same TaskFields the New task dialog uses,
                  in its one-line shape. Company and project are not asked
                  because this room IS the answer to both. */}
              <TaskFields compact f={newTask} setF={setNewTask} users={users} me={me}
                scope={{ companyId: d.companyId, dealId: d.id, ownerId: d.ownerId }} onSubmit={addTask} />

              <p className="text-[10.5px] text-slate-400 pt-1">
                Completed in <b>My Tasks</b> — that is where the evidence is checked. A finished task moves to the Done list above rather than disappearing, so this room still shows what has actually happened on the deal.
              </p>
            </div>
          </div>

          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>

        {/* the AI in the room */}
        <DealChat me={me} d={d} comp={comp} data={data} touches={touches} commits={commits} saveDeals={saveDeals} saveTasks={saveTasks} saveCompanies={saveCompanies} />
        </div>

      </div>
    </div>
  );
}

/* ═══ SALES DASHBOARD & INTELLIGENCE ═══════════════════════════════════════
   Four views over data the tool already holds. Everything here READS; the
   dashboard never writes a deal, a task or a touch, so it can never trip
   upsertAndPrune (src/lib/data.ts) — which deletes table-wide anything not in
   the array it was handed, and would happily treat a period-filtered list as
   the whole table.

   Three rules this view keeps, each of them a bug the codebase already has
   on record:

   · VISIBILITY is onDealAny(scopeIds). ATTRIBUTION is ownerId. Counting a
     deal for both its primary and its secondary owner is how a team total
     comes to exceed the pipeline total it is meant to break down.
   · Anything joined to a deal goes through belongsToDeal, never companyId —
     companyId is what once put one deal's RFQ badge on all of a company's
     cards, and a sibling project's tasks in the Deal Room.
   · A figure with no data source shows that it has none. It never shows 0.

   On filter state: <main key={tab}> remounts every view on every tab change
   (src/App.tsx), so view-local filters do not survive a trip to Pipeline and
   back. The Daily Scrum solved this with localStorage and so does this —
   otherwise a drill-down into a deal costs the reader every filter they set. */

/* B4. Keyed by WHO is reading. A single shared key let one person's stored
   filters be restored for the next person to sign in on the same browser —
   and `scope: "team"` among them handed an agent org-wide visibility he could
   neither have set nor clear, because the Mine/Everyone toggle is hidden for
   his role. The key carries the user id, and scope is re-derived from the
   role on every load rather than trusted from storage. */
const DASH_FILTER_KEY = (userId) => "eb.dash.filters.v2." + (userId || "anon");

const DASH_PERIODS = [
  ["day", "Day"], ["week", "Week"], ["month", "Month"],
  ["quarter", "Quarter"], ["year", "Year"], ["fy", "FY"], ["custom", "Custom"],
];

/* tempColor() answers for the four temperature bands and falls through to
   blue for anything else, so a won deal and a lost deal would both render
   as a blue chip. The board colours its won and lost columns green and
   slate; these keep the chips in step with it. */
const phaseChip = (k) => (k === "won" ? "green" : k === "lost" ? "slate" : tempColor(k));
const phaseLabel = (k) => (PHASES.find(([x]) => x === k) || [, k])[1];

/* A number nobody has a source for. Reads as an absence, not as a zero —
   the difference between "we sent no quotes" and "we do not record quotes". */
function NoSource({ what, why }) {
  return (
    <div className="bg-white border border-dashed border-slate-300 rounded-lg p-4">
      <p className="text-xs font-medium text-slate-500">{what}</p>
      <p className="mt-2 font-mono tabular-nums text-2xl text-slate-300">—</p>
      <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{why}</p>
    </div>
  );
}

/* One KPI card. Same shape as the Performance module's tile so the two
   screens read as one system: label, value, optional denominator, bar,
   footnote. `onDrill` makes the whole card the door to its own records —
   a card you cannot open is a claim you cannot check. */
function Stat({ label, value, sub, of, pct, color = "blue", hint, onDrill, dim }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {color === "red" ? <Dot color="red" pulse /> : null}
      </div>
      <p className={cls("mt-2 font-mono tabular-nums text-2xl", dim ? "text-slate-400" : "text-slate-900")}>
        {value}{of ? <span className="text-sm text-slate-400"> / {of}</span> : null}
      </p>
      {pct != null && <Bar pct={pct} color={color} className="mt-2" />}
      {(sub || hint) && <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{sub || hint}</p>}
    </>
  );
  const cl = cls("bg-white border rounded-lg p-4 text-left w-full",
    color === "red" ? "border-red-300 ring-1 ring-red-200" : "border-slate-200",
    onDrill ? "hover:border-blue-400 hover:ring-1 hover:ring-blue-100 cursor-pointer transition" : "");
  return onDrill
    ? <button type="button" onClick={onDrill} className={cl}>{body}</button>
    : <div className={cl}>{body}</div>;
}

/* A horizontal bar in a row — the only chart idiom this codebase has, and
   the one its dark theme already knows how to recolour. */
function RowBar({ label, count, value, pct, color, onClick, right }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      className={cls("w-full text-left px-3 py-2 rounded-lg", onClick ? "hover:bg-blue-50/50 cursor-pointer" : "cursor-default")}>
      <div className="flex items-center justify-between gap-3 mb-1">
        <span className="text-xs font-medium text-slate-700 truncate">{label}</span>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 flex-none">
          {right != null ? right : <>{count} · {fmtINRc(value || 0)}</>}
        </span>
      </div>
      <Bar pct={pct} color={color} />
    </button>
  );
}

/* Growth, with the honesty that a rise from nothing is not a percentage. */
function Delta({ label, now, before, money }) {
  const g = growth(now, before);
  const fmt = (v) => (money ? fmtINRc(v) : Math.round(v));
  return (
    <div className="px-3 py-2">
      <p className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">{label}</p>
      <p className="font-mono tabular-nums text-sm text-slate-800 mt-0.5">{fmt(now)}</p>
      <p className={cls("text-[11px] font-mono tabular-nums mt-0.5",
        g == null ? "text-slate-400" : g > 0 ? "text-green-600" : g < 0 ? "text-red-600" : "text-slate-500")}>
        {g == null
          ? (before === 0 && now > 0 ? "new — no prior period" : "no prior period")
          : (g > 0 ? "+" : "") + Math.round(g * 100) + "% vs " + fmt(before)}
      </p>
    </div>
  );
}

export function DashboardView({ me, data, openCompany, openDeal, openTasks }) {
  const { users, companies, deals, tasks, kpis, touches, rfq } = data;

  const [view, setView] = useState("overview");
  const [drill, setDrill] = useState(null); // { title, note, deals? , rows? }

  /* Filters outlive a remount. See the note above DASH_FILTER_KEY. */
  const storeKey = DASH_FILTER_KEY(me.id);
  const [f, setF] = useState(() => {
    const base = { period: "month", from: "", to: "", person: "", company: "", industry: "", phase: "", scope: me.role === "agent" ? "mine" : "team" };
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return base;
      const saved = JSON.parse(raw);
      /* Scope is an ACCESS decision, so it is never restored from storage —
         it is re-derived from this reader's role every time. Everything else
         here is a view preference and is safe to carry over. */
      const { scope, ...prefs } = saved && typeof saved === "object" ? saved : {};
      const next = { ...base, ...prefs };
      if (me.role !== "agent" && (scope === "mine" || scope === "team")) next.scope = scope;
      return next;
    } catch (e) { return base; }
  });
  const set = (k, v) => setF((p) => {
    const next = { ...p, [k]: v };
    try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch (e) { /* private mode */ }
    return next;
  });

  /* Commitments and scrum sessions are not in the workspace load. They are
     fetched HERE rather than being added to loadWorkspace, because that is
     one shared all-slices fetch behind a single try/catch — a failure there
     leaves the whole app with empty state, and lengthening it would cost
     every user first paint for a screen most of them are not on. */
  const [commits, setCommits] = useState(null);
  const [sessions, setSessions] = useState(null);
  const [periodTargets, setPeriodTargets] = useState({});
  const reloadTargets = () => loadPeriodTargets().then(setPeriodTargets).catch(() => {});
  useEffect(() => {
    let alive = true;
    (async () => {
      const [cs, ss, pt] = await Promise.all([
        loadCommitments().catch(() => []),
        loadScrumSessions(dateDaysAgo(30)).catch(() => []),
        loadPeriodTargets().catch(() => ({})),
      ]);
      if (!alive) return;
      setCommits(cs || []); setSessions(ss || []); setPeriodTargets(pt || {});
    })();
    return () => { alive = false; };
  }, []);

  const period = useMemo(
    () => periodOf(f.period, undefined, { from: f.from, to: f.to }),
    [f.period, f.from, f.to]);
  const prev = useMemo(() => prevPeriod(period), [period.key, period.kind]);

  /* WHO this reader may see. Identical in shape to the pipeline board's own
     scoping so the dashboard and the board never disagree about the size of
     the book — including the board's deliberate rule that an owner-less deal
     surfaces in a team view rather than vanishing. */
  const rosterIds = useMemo(() => new Set(users.map((u) => u.id)), [users]);
  const scopeIds = useMemo(() => (
    f.scope === "mine" ? [me.id]
      : me.role === "dept_head" ? [me.id, ...teamOf(me, users).map((u) => u.id)]
      : users.map((u) => u.id)
  ), [f.scope, me.id, me.role, users]);

  /* The filtered deal set every figure on this screen is computed from.
     Period is deliberately NOT applied here: a deal is in scope regardless of
     when it moved, and each metric decides for itself which date matters —
     wins by their win date, leads by their creation date, open pipeline by
     nothing at all. Filtering the set by period up front would silently empty
     the funnel of every deal that simply did not move this month. */
  /* Visibility alone, before any of the view filters. Two things read it:
     `scoped` below, and the company dropdown — which was listing EVERY
     company in the database to every reader. Selecting one an agent has no
     project on returned nothing, so no figures leaked, but the client list
     itself did. The dropdown now offers the companies he can actually
     reach. */
  const visible = useMemo(() => (deals || []).filter((d) => !!d
    && (onDealAny(d, scopeIds) || (f.scope !== "mine" && !dealPeople(d).some((id) => rosterIds.has(id))))),
    [deals, scopeIds, rosterIds, f.scope]);
  const visibleCompanies = useMemo(() => {
    const ids = new Set(visible.map((d) => d.companyId));
    /* Keep whatever is CURRENTLY selected in the list even if it no longer
       qualifies. A <select> whose value is absent from its options renders
       blank while the filter is still applied, so the screen would show a
       filtered, apparently-unfiltered view — and the only way back is to
       guess which option to pick. */
    if (f.company) ids.add(f.company);
    return companies.filter((c) => c && ids.has(c.id))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [companies, visible, f.company]);

  const scoped = useMemo(() => {
    const byIndustry = f.industry
      ? new Set(companies.filter((c) => (c.industry || "") === f.industry).map((c) => c.id))
      : null;
    return (deals || []).filter((d) => {
      if (!d) return false;
      if (!(onDealAny(d, scopeIds) || (f.scope !== "mine" && !dealPeople(d).some((id) => rosterIds.has(id))))) return false;
      /* B3. Owner only. Admitting the SECONDARY owner here looked generous and
         quietly broke the arithmetic: every money figure on this screen is
         summed over `scoped` and credits the whole deal value, so one ₹18.5L
         project owned by Amit with Garvit supporting showed ₹18.5L under
         Amit AND ₹18.5L under Garvit — two selections summing to ₹37L against
         an ₹18.5L book. metrics.ts rule 3: attribution is ownerId; being on a
         deal is visibility. Support is still reported, as the "supporting"
         count on Team performance, where it cannot be mistaken for revenue. */
      if (f.person && d.ownerId !== f.person) return false;
      if (f.company && d.companyId !== f.company) return false;
      if (byIndustry && !byIndustry.has(d.companyId)) return false;
      if (f.phase && phaseOfDeal(d) !== f.phase) return false;
      return true;
    });
  }, [deals, companies, scopeIds, rosterIds, f.person, f.company, f.industry, f.phase, f.scope]);

  const nameOf = (id) => (users.find((u) => u.id === id) || {}).name || "—";
  const compOf = (id) => (companies.find((c) => c.id === id) || {}).name || "—";

  /* Earliest committed date per deal, for expected closures — open tasks
     joined through belongsToDeal, never by companyId. */
  const duesByDeal = useMemo(() => {
    const out = {};
    for (const d of scoped) {
      const ds = (tasks || [])
        .filter((t) => t && t.status !== "done" && t.due && belongsToDeal(t, d, deals))
        .map((t) => t.due);
      if (ds.length) out[d.id] = ds;
    }
    return out;
  }, [scoped, tasks, deals]);

  const show = (title, list, note) => setDrill({ title, deals: list, note });

  /* Same reasoning as the company list: offer the industries this reader can
     actually reach, not every industry in the database. */
  const industries = useMemo(() => {
    const set = new Set(visibleCompanies.map((c) => c.industry).filter(Boolean));
    if (f.industry) set.add(f.industry);          // same reason as above
    return Array.from(set).sort();
  }, [visibleCompanies, f.industry]);

  const TABS = [
    ["overview", "Sales overview", Gauge],
    ["funnel", "Pipeline & funnel", Columns],
    ["quotes", "Quotations & orders", Receipt],
    ["team", "Team performance", Users],
  ];

  const shared = { me, data: { ...data, targetsByPeriod: periodTargets }, f, period, prev, scoped, visible, scopeIds, duesByDeal, show, nameOf, compOf, commits, sessions, openCompany, openDeal, openTasks, reloadTargets };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-1">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Dashboard</h2>
          <p className="text-xs text-slate-500">
            {period.label} · {scoped.length} {scoped.length === 1 ? "project" : "projects"} in view
          </p>
        </div>
      </div>

      {/* the PMS filter bar, the same one the pipeline board uses */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 flex flex-wrap items-center gap-2.5">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
          {DASH_PERIODS.map(([k, l]) => (
            <button key={k} onClick={() => set("period", k)}
              className={cls("px-2.5 py-1 font-medium", f.period === k ? "bg-blue-600 text-white" : "bg-white text-slate-600")}>
              {l}
            </button>
          ))}
        </div>

        {f.period === "custom" && (
          <>
            <Input type="date" value={f.from} onChange={(e) => set("from", e.target.value)} className="w-36" />
            <span className="text-xs text-slate-400">→</span>
            <Input type="date" value={f.to} onChange={(e) => set("to", e.target.value)} className="w-36" />
          </>
        )}

        {me.role !== "agent" && (
          <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
            {[["mine", "Mine"], ["team", me.role === "admin" ? "Everyone" : "My team"]].map(([k, l]) => (
              <button key={k} onClick={() => set("scope", k)}
                className={cls("px-2.5 py-1 font-medium", f.scope === k ? "bg-blue-600 text-white" : "bg-white text-slate-600")}>
                {l}
              </button>
            ))}
          </div>
        )}

        <Sel value={f.person} onChange={(e) => set("person", e.target.value)} className="w-40">
          <option value="">Everyone</option>
          {users.filter((u) => u.active !== false && scopeIds.includes(u.id))
            .map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Sel>

        <Sel value={f.company} onChange={(e) => set("company", e.target.value)} className="w-44">
          <option value="">All companies</option>
          {visibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Sel>

        <Sel value={f.industry} onChange={(e) => set("industry", e.target.value)} className="w-40">
          <option value="">All industries</option>
          {industries.map((i) => <option key={i} value={i}>{i}</option>)}
        </Sel>

        <Sel value={f.phase} onChange={(e) => set("phase", e.target.value)} className="w-36">
          <option value="">All phases</option>
          {PHASES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Sel>

        {/* Named in the brief, absent from the database. A disabled control
            that says why beats silently dropping two filters somebody asked
            for — see the footnote under the tab strip. */}
        <Sel disabled value="" className="w-36 opacity-60" title="No vertical is stored on any record in this database.">
          <option>Vertical —</option>
        </Sel>
        <Sel disabled value="" className="w-36 opacity-60" title="No project type is stored on a deal. The nearest field, deals.product, is free text.">
          <option>Project type —</option>
        </Sel>

        {(f.person || f.company || f.industry || f.phase) && (
          <Btn kind="subtle" size="sm" onClick={() => { set("person", ""); set("company", ""); set("industry", ""); set("phase", ""); }}>
            Clear
          </Btn>
        )}
        <span className="ml-auto text-xs text-slate-500 font-mono tabular-nums">
          {period.from} → {period.to}
        </span>
      </div>

      <div className="flex gap-1 border-b border-slate-200 mb-4 mt-2">
        {TABS.map(([k, l, I]) => (
          <button key={k} onClick={() => setView(k)}
            className={cls("flex items-center gap-1.5 px-3 py-2 text-sm border-b-2 -mb-px", view === k ? "border-blue-600 text-blue-700 font-medium" : "border-transparent text-slate-500 hover:text-slate-800")}>
            <I size={14} /> {l}
          </button>
        ))}
      </div>

      {view === "overview" && <DashOverview {...shared} />}
      {view === "funnel" && <DashFunnel {...shared} />}
      {view === "quotes" && <DashQuotes {...shared} />}
      {view === "team" && <DashTeam {...shared} />}

      {drill && (
        <Modal wide title={drill.title} onClose={() => setDrill(null)}
          footer={<Btn kind="ghost" onClick={() => setDrill(null)}>Close</Btn>}>
          {drill.note && <p className="text-xs text-slate-500 mb-3">{drill.note}</p>}
          {!drill.deals || !drill.deals.length
            ? <Empty icon={Search} title="Nothing here" sub="No project matches this figure under the current filters." />
            : (
              <div className="overflow-x-auto -mx-5">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                    <th className="py-2.5 px-4">Project</th><th className="py-2.5 px-4">Company</th>
                    <th className="py-2.5 px-4">Phase</th><th className="py-2.5 px-4">Value</th>
                    <th className="py-2.5 px-4">Owner</th><th className="py-2.5 px-4">Age</th>
                  </tr></thead>
                  <tbody>
                    {[...drill.deals].sort((a, b) => Number(b.value || 0) - Number(a.value || 0)).map((d) => (
                      <tr key={d.id} onClick={() => { setDrill(null); openDeal(d.id); }}
                        className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40 cursor-pointer">
                        <td className="py-2.5 px-4 font-medium text-slate-800">{d.did || "—"}{dealProduct(d) ? <span className="text-slate-500 font-normal"> · {dealProduct(d)}</span> : null}</td>
                        <td className="py-2.5 px-4 text-slate-600">{compOf(d.companyId)}</td>
                        <td className="py-2.5 px-4"><Chip color={phaseChip(phaseOfDeal(d))}>{phaseLabel(phaseOfDeal(d))}</Chip></td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{Number(d.value || 0) ? fmtINRc(d.value) : <span className="text-slate-300 text-xs">—</span>}</td>
                        <td className="py-2.5 px-4 text-slate-600">{nameOf(d.ownerId)}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">{ageDays(d)}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </Modal>
      )}
    </div>
  );
}

/* ── A. SALES OVERVIEW ─────────────────────────────────────────────────────
   The figures a sales head asks for first. Every card that stands on real
   records opens them; the three that have no source in this database say so
   in words instead of printing a zero.                                    */
function DashOverview({ me, data, period, prev, scoped, scopeIds, duesByDeal, show, nameOf, compOf, commits, sessions, openTasks, openDeal }) {
  const { users, kpis, tasks, deals, rfq, companies } = data;

  const wonNow = scoped.filter((d) => isWon(d) && inRange(wonAt(d), period.from, period.to));
  /* Won, but carrying no PO move row, so there is no date to place them by.
     They are excluded from every windowed figure — and SAID to be, rather
     than silently dropped as they were before. */
  const undated = undatedWins(scoped);
  const wonBefore = scoped.filter((d) => isWon(d) && inRange(wonAt(d), prev.from, prev.to));
  const lostNow = lostDeals(scoped, period.from, period.to);
  const leadsNow = scoped.filter((d) => inRange(leadAt(d), period.from, period.to));
  const leadsBefore = scoped.filter((d) => inRange(leadAt(d), prev.from, prev.to));
  /* Memoised so the two memos below actually memoise: `open` was a fresh
     array on every render, which made it a dependency that always changed. */
  const open = useMemo(() => scoped.filter(isOpen), [scoped]);
  const booked = wonValue(scoped, period.from, period.to);
  const bookedBefore = wonValue(scoped, prev.from, prev.to);
  const conv = conversionRate(scoped, period.from, period.to);
  const closures = expectedClosures(scoped, duesByDeal, undefined);

  /* B1. Two faults here, and they compounded.

     One: this read the WHOLE rfq table, ignoring scope, person and company,
     so an agent filtered to "Mine" was shown the organisation's number while
     the same figure on the Quotations tab — which IS scoped — showed his. The
     two tabs disagreed with no filter changed. It is scoped now, by the same
     visible deal set every other card obeys.

     Two, and worse: it can never be anything but zero. `offer` is the field
     that records what was put in front of the client, and the only code path
     that creates an RFQ link writes `offer: []` hard-coded — no screen has
     ever added an entry. So "Quotations submitted: 0" was not a measurement,
     it was a field nobody fills, printed as though it were one. That is the
     exact thing the brief forbids. quotesLive says whether this field has
     EVER been written; until it has, the card says so instead of printing a
     zero, and it starts counting by itself the day the RFQ screen records an
     offer. Nothing is hard-coded off. */
  const priced = (l) => !!l && (l.offer || []).some((o) => o && o.kind === "quote");
  const quotesLive = (rfq || []).some(priced);
  const visibleIds = useMemo(() => new Set(scoped.map((d) => d.id)), [scoped]);
  const quotesSent = (rfq || []).filter((l) => l && priced(l)
    && inRange(l.createdAt, period.from, period.to)
    && (l.dealId ? visibleIds.has(l.dealId) : true));

  /* Revenue target for the people in view. Period rows win over the standing
     target; targetFor says which it used, and the footnote repeats it, because
     a monthly target shown against a year of achievement is a lie told by
     omission. */
  /* B5. Only people this reader is actually scoped to. `scoped` contains
     deals the reader can SEE, including ones owned by somebody else that they
     merely support — so taking owners straight off it pulled another person's
     revenue target into the denominator. An agent supporting one of Amit's
     projects saw "achieved / ₹25L" instead of "/ ₹5L": his attainment read
     ~20% of target rather than ~100%, and Amit's ₹20L followed by subtracting
     his own. The scope list is the same one every other figure here obeys. */
  const inScope = new Set(scopeIds);
  const peopleInView = users.filter((u) => u.active !== false && inScope.has(u.id)
    && scoped.some((d) => d.ownerId === u.id));
  const targetBits = peopleInView.map((u) => targetFor(data.targetsByPeriod || {}, kpis, u.id, period.key, "revenue"));
  const revTarget = targetBits.reduce((s, t) => s + t.value, 0);
  const anyPeriodTarget = targetBits.some((t) => t.source === "period");
  const att = attainment(booked, revTarget);

  /* Management attention — the scrum's own questions, answered from the task
     and commitment records rather than from what anybody said in the call. */
  const sinceScrum = useMemo(() => {
    /* B9. The field is `date`, not `onDate` — sessionOut (data.ts) maps
       on_date to `date`. Reading a name that does not exist made every
       comparison undefined, so sinceScrum was permanently "" and the WHOLE
       scrum-integration block — done since, missed since, the attention
       cards — silently rendered "no earlier scrum on record for you" for
       everyone, forever. Caught in the browser, not by a test: the suite
       never touched a scrum session. */
    const mine = (sessions || []).filter((s) => s && s.personId === me.id && s.date && s.date < todayIST());
    const last = mine.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    return last ? last.date : "";
  }, [sessions, me.id]);

  /* One "today" on this screen. The metric engine dates everything by the IST
     business day (metrics.ts, B7); these comparisons were using the browser's
     day, so for a reader outside India the overdue tests and the engine's
     windows could disagree by one day on the same card. */
  const today = todayIST();
  const dealIds = useMemo(() => new Set(scoped.map((d) => d.id)), [scoped]);
  /* B6. These two sit under "since your scrum on <date>" and were filtered by
     DEAL SCOPE, not by assignee — so an admin reading the default Everyone
     view was shown the whole team's 23 closed tasks as his own, and other
     people's overdue work as his own misses. The card says "your", so it
     counts the reader's: assigned to them, or raised by them where nobody
     else was named. Deal scope still applies, so a task on a project they
     cannot see is still out. */
  const myTasks = useMemo(() => (tasks || []).filter((t) => t
    && (!t.dealId || dealIds.has(t.dealId))
    && (t.assignee === me.id || (!t.assignee && t.author === me.id))), [tasks, dealIds, me.id]);
  const doneSince = sinceScrum ? myTasks.filter((t) => t.status === "done" && day(t.doneAt) > sinceScrum) : [];
  const missedSince = sinceScrum ? myTasks.filter((t) => t.status !== "done" && t.due && t.due >= sinceScrum && t.due < today) : [];
  /* The same correction as B6, which stopped one card short. "Overdue
     commitments" sits under the same "since your scrum" heading and was
     counting every open promise in the organisation — loadCommitments is
     called with no org id, so `commits` is the whole table. Scoped two ways
     now: to the reader where a commitment names an owner, and to projects
     they can see where it does not. An admin on the Everyone scope still
     sees everything, because everything is in their scope. */
  const myCompanyIds = useMemo(() => new Set(scoped.map((d) => d.companyId)), [scoped]);
  const openCommits = (commits || []).filter((c) => c && c.status === "open"
    && (c.ownerId ? c.ownerId === me.id || scopeIds.indexOf(c.ownerId) >= 0
                  : myCompanyIds.has(c.companyId)));
  const overdueCommits = openCommits.filter((c) => c.due && c.due < today);

  /* A project nobody owns, nobody dated, or nobody committed to. The three
     are one question — "is anything actually going to happen here?" — and
     nextStepState is the app's existing answer to it, reused rather than
     re-decided so the dashboard and the deal card cannot disagree. */
  /* Memoised: nextStepState scans the whole task list per deal, so this is an
     O(open x tasks) pass that was re-running on every keystroke in a filter. */
  const adrift = useMemo(() => open.filter((d) => {
    if (!d.ownerId) return true;
    const ns = nextStepState(d, tasks, deals);
    return ns.key === "none" || ns.key === "overdue";
  }), [open, tasks, deals]);
  const stale = useMemo(() => open.filter((d) => ageDays(d) >= STALE_RED), [open]);

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle right={<span className="text-[11px] text-slate-400 font-mono tabular-nums">{period.label}</span>}>
          Orders, revenue and target
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <Stat label="Orders received" value={wonNow.length}
            sub={(wonNow.length ? fmtINRc(booked) + " · click to see them" : "No order closed in this period")
              + (undated.length ? " · " + undated.length + " win(s) carry no recorded date and are not counted" : "")}
            onDrill={wonNow.length ? () => show("Orders received · " + period.label, wonNow, "A deal is an order when it reaches PO. Dated by the PO move, not by when the record was last edited.") : null} />

          <Stat label="Total sales achieved" value={fmtINRc(booked)}
            sub="Deal value at the time it was won. Not a PO amount — no PO value is captured as a number."
            hint={undated.length ? undated.length + " won project(s) have no PO move recorded, so they cannot be placed in any period and are excluded here. They are usually projects imported with their history, or won before the move log existed." : ""} />

          <Stat label="Target vs achievement"
            value={fmtINRc(booked)} of={revTarget ? fmtINRc(revTarget) : "—"}
            pct={att == null ? 0 : Math.min(100, att * 100)}
            color={att == null ? "slate" : att >= 0.85 ? "green" : att >= 0.6 ? "amber" : "red"}
            sub={att == null
              ? "No revenue target set for the people in view"
              : Math.round(att * 100) + "% of target · " + (anyPeriodTarget ? "period target" : "standing target, not set per period")} />

          <Stat label="Active pipeline" value={fmtINRc(pipelineValue(scoped))}
            sub={open.length + " open " + (open.length === 1 ? "project" : "projects") + " — excludes won and lost"}
            onDrill={open.length ? () => show("Active pipeline", open, "Open projects only: neither won nor lost. This is the one figure not filtered by period — a project is open today regardless of when it last moved.") : null} />

          <Stat label="New leads" value={leadsNow.length}
            sub={leadsNow.length ? "Created in this period" : "No new project created in this period"}
            onDrill={leadsNow.length ? () => show("New leads · " + period.label, leadsNow, "Dated by the project's creation. Note createdAt is written by the browser on every save, so a wrong clock moves it.") : null} />

          <Stat label="Won / lost" value={wonNow.length + " / " + lostNow.length}
            color={lostNow.length > wonNow.length ? "red" : "blue"}
            sub={conv == null ? "Nothing closed either way" : "Closed this period"}
            onDrill={(wonNow.length + lostNow.length) ? () => show("Closed · " + period.label, [...wonNow, ...lostNow], "Won and lost together, dated by the move that closed each one.") : null} />

          <Stat label="Conversion rate"
            value={conv == null ? "—" : Math.round(conv * 100) + "%"}
            dim={conv == null}
            pct={conv == null ? null : conv * 100}
            color={conv == null ? "slate" : conv >= 0.5 ? "green" : conv >= 0.25 ? "amber" : "red"}
            sub={conv == null
              ? "No project closed either way in this period"
              : "Won ÷ decided (" + (wonNow.length + lostNow.length) + "). Adding a new lead does not move this."} />

          <Stat label="Expected closures · 30 days" value={closures.d30.count}
            sub={closures.d30.count
              ? fmtINRc(closures.d30.value) + (closures.overdue.count ? " · " + closures.overdue.count + " already overdue" : "")
              : (closures.overdue.count ? closures.overdue.count + " commitment(s) already overdue" : closures.undated.count + " open with no committed date")}
            onDrill={closures.d30.count ? () => show("Expected to close within 30 days", scoped.filter((d) => closures.d30.ids.includes(d.id)), "There is no expected-close field on a deal. This is the soonest date somebody actually committed to: the next step, or the earliest open task.") : null} />

          {quotesLive ? (
            <Stat label="Quotations submitted" value={quotesSent.length}
              sub={quotesSent.length
                ? "RFQ links carrying a price. No quote AMOUNT is recorded anywhere."
                : "No priced RFQ link sent in this period"} />
          ) : (
            <NoSource what="Quotations submitted"
              why="Not captured. An RFQ link records what was offered in its `offer` field, and the screen that creates one leaves that field empty — so no link has ever been marked as carrying a price. This counts by itself once the RFQ screen records an offer." />
          )}

          <NoSource what="Quotation value"
            why="No quotation record exists in this database — not one row, ever. The dormant sales.quotes table has never been written to." />
          <NoSource what="Invoiced revenue"
            why="No invoice amount, date or payment status exists in core or sales. Invoices can be filed in Drive but carry no figure." />
        </div>
      </div>

      <div>
        <SectionTitle>Growth</SectionTitle>
        <div className="bg-white border border-slate-200 rounded-xl grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          <Delta label="Orders" now={wonNow.length} before={wonBefore.length} />
          <Delta label="Sales value" now={booked} before={bookedBefore} money />
          <Delta label="New leads" now={leadsNow.length} before={leadsBefore.length} />
          <Delta label="Lost" now={lostNow.length} before={lostDeals(scoped, prev.from, prev.to).length} />
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          Compared with the period immediately before this one ({prev.label}). Switch the period above to read growth weekly, monthly, quarterly or by financial year.
        </p>
      </div>

      <div>
        <SectionTitle right={sinceScrum ? <span className="text-[11px] text-slate-400">since your scrum on {fmtDate(sinceScrum)}</span> : null}>
          Needs attention
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {/* Until the fetch lands, these show a dash. A "0" here reads as
              "nothing is overdue", which is a measurement nobody has taken
              yet — the one kind of number the dashboard must not print. */}
          <Stat label="Overdue commitments"
            value={commits == null ? "—" : overdueCommits.length}
            dim={commits == null}
            color={commits != null && overdueCommits.length ? "red" : "blue"}
            sub={commits == null ? "Reading the commitment log…" : overdueCommits.length
              ? "Promised to a client, past their date"
              : openCommits.length + " open, none overdue"} />

          <Stat label="Stalled projects" value={stale.length}
            color={stale.length ? "amber" : "blue"}
            sub={"Nothing has moved for " + STALE_RED + "+ days"}
            onDrill={stale.length ? () => show("Stalled " + STALE_RED + "+ days", stale, "Days since the last recorded move on the project — the same measure the pipeline board goes amber and red on.") : null} />

          <Stat label="No next action" value={adrift.length}
            color={adrift.length ? "red" : "blue"}
            sub="No owner, or no assigned task, or a date already passed"
            onDrill={adrift.length ? () => show("Projects adrift", adrift, "Open projects with no owner, no assigned task, or an assigned task whose date has passed. Same rule the deal card's red dot uses.") : null} />

          <Stat label="Done since last scrum"
            value={sessions == null || !sinceScrum ? "—" : doneSince.length}
            dim={sessions == null || !sinceScrum}
            sub={sessions == null ? "Reading your scrum history…" : sinceScrum ? "Tasks closed since " + fmtDate(sinceScrum) : "No earlier scrum on record for you"} />

          <Stat label="Missed since last scrum"
            value={sessions == null || !sinceScrum ? "—" : missedSince.length}
            dim={sessions == null || !sinceScrum}
            color={sessions != null && sinceScrum && missedSince.length ? "amber" : "blue"}
            sub={sessions == null ? "Reading your scrum history…" : sinceScrum ? "Due in that window, still open" : "Needs a previous scrum to compare against"} />

          <Stat label="Hot projects" value={open.filter((d) => phaseOfDeal(d) === "hot").length}
            sub="Client driving to commercials — the ones to raise first"
            onDrill={() => show("Hot projects", open.filter((d) => phaseOfDeal(d) === "hot"), "Open projects whose phase is Hot.")} />
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          “Since last scrum” compares against your own previous session; there is no stored snapshot of what was open at the time, so it is derived from task dates.
          <button className="ml-1 text-blue-600 hover:underline" onClick={() => openTasks("")}>Open My Tasks →</button>
        </p>
      </div>
    </div>
  );
}

/* ── B. PIPELINE & FUNNEL ──────────────────────────────────────────────────
   The funnel is Cold → Warm → RFQ → Hot → Won, with Lost beside it: the six
   buckets the pipeline board already draws and the team already drags cards
   between. It is not the ten-stage pipeline in src/data/stages.ts, and the
   note below says so on screen, because those ten stages are real for TASKS
   and inert for deals — every write to deals.stage is "lead" or "po", so a
   ten-column funnel would pile every open project into Lead and report eight
   conversion rates with a zero denominator.                               */
function DashFunnel({ data, period, scoped, duesByDeal, show, nameOf, compOf, openDeal }) {
  const { tasks, deals } = data;
  const rows = funnel(scoped);
  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  const conv = stageConversion(scoped);
  const age = ageing(scoped, undefined);
  const maxAge = Math.max(1, ...age.map((b) => b.count));
  const closures = expectedClosures(scoped, duesByDeal, undefined);
  const lost = lostDeals(scoped, period.from, period.to);
  const open = useMemo(() => scoped.filter(isOpen), [scoped]);
  const stale = open.filter((d) => ageDays(d) >= STALE_RED);
  const byId = (ids) => scoped.filter((d) => ids.includes(d.id));

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle right={<span className="text-[11px] text-slate-400">{scoped.length} projects</span>}>
          The funnel
        </SectionTitle>
        <div className="bg-white border border-slate-200 rounded-xl p-2">
          {rows.map((r) => (
            <RowBar key={r.phase} label={phaseLabel(r.phase)} count={r.count} value={r.value}
              pct={(r.count / maxCount) * 100} color={phaseChip(r.phase) === "slate" ? "slate" : phaseChip(r.phase)}
              onClick={r.count ? () => show(phaseLabel(r.phase), byId(r.ids), "Every project currently in this phase, under the filters above.") : null} />
          ))}
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
          These are the six phases the pipeline board uses. The ten-stage pipeline in Admin → Gates applies to <span className="font-medium">tasks</span>, not to projects: no code path moves a project through those stages, so a ten-column funnel here would show every open project sitting in Lead.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <SectionTitle>Stage-wise conversion</SectionTitle>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                <th className="py-2.5 px-4">Step</th><th className="py-2.5 px-4">Reached</th>
                <th className="py-2.5 px-4">Went on</th><th className="py-2.5 px-4">Rate</th>
                <th className="py-2.5 px-4">Corrected</th>
              </tr></thead>
              <tbody>
                {conv.map((c) => (
                  <tr key={c.from} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 px-4 text-slate-700">{phaseLabel(c.from)} → {phaseLabel(c.to)}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{c.reached}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{c.advanced}</td>
                    <td className="py-2.5 px-4">
                      {c.rate == null
                        ? <span className="text-slate-300 text-xs">—</span>
                        : <span className={cls("font-mono tabular-nums font-semibold", c.rate >= 0.5 ? "text-green-600" : c.rate >= 0.25 ? "text-amber-600" : "text-red-600")}>{Math.round(c.rate * 100)}%</span>}
                    </td>
                    {/* Shown, not hidden. A correction is excluded from the
                        rate on purpose, and a reader who cannot see how many
                        were excluded has no way to judge the rate. */}
                    <td className="py-2.5 px-4">
                      {c.corrected
                        ? <span className="font-mono tabular-nums text-slate-500" title="Projects that reached this phase by an administrative correction. Counted in “reached”, never as an advance.">{c.corrected}</span>
                        : <span className="text-slate-300 text-xs">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            “Reached” counts a project that has <em>ever</em> entered that phase, from its phase history — so it never falls when a project moves on.
            {" "}“Went on” counts only projects that <em>sold</em> their way to the next phase: an administrative correction moves a project and is listed under “Corrected”, never as an advance.
            {conv.some((c) => c.corrected > 0) && <> A step showing a low rate beside a high correction count is a filing backlog being cleared, not a sales problem.</>}
            {" "}Moves recorded before phase provenance existed are counted as conversions, because that is what they have always been counted as — they cannot now be told apart.
          </p>
        </div>

        <div>
          <SectionTitle>Ageing and stagnation</SectionTitle>
          <div className="bg-white border border-slate-200 rounded-xl p-2">
            {age.map((b) => (
              <RowBar key={b.bucket} label={b.bucket} count={b.count} value={b.value}
                pct={(b.count / maxAge) * 100}
                color={b.bucket === "90+ days" ? "red" : b.bucket === "31-90 days" ? "amber" : "green"}
                onClick={b.count ? () => show("Open " + b.bucket, byId(b.ids), "Days since anything was recorded as moving on the project.") : null} />
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Open projects only. Measured from the last recorded move.</p>
        </div>
      </div>

      <div>
        <SectionTitle>Expected closures</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Already overdue" value={closures.overdue.count}
            color={closures.overdue.count ? "red" : "blue"} dim={!closures.overdue.count}
            sub={closures.overdue.count ? fmtINRc(closures.overdue.value) : "Nothing has lapsed"}
            onDrill={closures.overdue.count ? () => show("Commitment already lapsed", byId(closures.overdue.ids), "The soonest date committed to on these projects is in the PAST. They are not forecast into any window — a date that has gone is not a forecast.") : null} />
          {[["Next 30 days", closures.d30, "green"], ["31–60 days", closures.d60, "blue"], ["61–90 days", closures.d90, "amber"]].map(([l, c, col]) => (
            <Stat key={l} label={l} value={c.count} color={col}
              sub={c.count ? fmtINRc(c.value) : "Nothing committed in this window"}
              onDrill={c.count ? () => show(l, byId(c.ids), "Ordered by the soonest date somebody committed to — the next step, or the earliest open task on the project.") : null} />
          ))}
          <Stat label="No committed date" value={closures.undated.count}
            color={closures.undated.count ? "amber" : "blue"} dim={!closures.undated.count}
            sub="Open, but nobody has dated anything on it"
            onDrill={closures.undated.count ? () => show("Open with no committed date", byId(closures.undated.ids), "No next-step date and no open task with a date. These are not forecast into any window — they are simply unknown.") : null} />
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">
          There is no expected-close field on a project in this database. These windows read the soonest date anybody actually committed to. A date that has already passed is NOT a forecast, so it is shown as overdue rather than counted into the next thirty days, and projects with no date at all are counted separately rather than guessed into a bucket.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <SectionTitle right={stale.length ? <Chip color="amber">{stale.length}</Chip> : null}>Overdue and inactive</SectionTitle>
          {!stale.length
            ? <Empty icon={Clock} title="Nothing stalled" sub={"Every open project has moved within " + STALE_RED + " days."} />
            : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                    <th className="py-2.5 px-4">Project</th><th className="py-2.5 px-4">Owner</th><th className="py-2.5 px-4">Value</th><th className="py-2.5 px-4">Idle</th>
                  </tr></thead>
                  <tbody>
                    {[...stale].sort((a, b) => ageDays(b) - ageDays(a)).slice(0, 12).map((d) => (
                      <tr key={d.id} onClick={() => openDeal(d.id)} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40 cursor-pointer">
                        <td className="py-2.5 px-4"><span className="font-medium text-slate-800">{compOf(d.companyId)}</span>{dealProduct(d) ? <span className="text-slate-500"> · {dealProduct(d)}</span> : null}</td>
                        <td className="py-2.5 px-4 text-slate-600">{nameOf(d.ownerId)}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{Number(d.value || 0) ? fmtINRc(d.value) : <span className="text-slate-300 text-xs">—</span>}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-red-600 font-semibold">{ageDays(d)}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {stale.length > 12 && <p className="px-4 py-2 text-[11px] text-slate-400 border-t border-slate-100">Showing the 12 idlest of {stale.length}.</p>}
              </div>
            )}
        </div>

        <div>
          <SectionTitle right={lost.length ? <Chip color="red">{lost.length}</Chip> : null}>Lost, and why</SectionTitle>
          {!lost.length
            ? <Empty icon={ThumbsDown} title="Nothing lost in this period" sub="Losses are dated by the move that closed them." />
            : (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {lost.slice(0, 10).map((d) => (
                  <button key={d.id} onClick={() => openDeal(d.id)} className="w-full text-left px-4 py-3 hover:bg-blue-50/40">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-slate-800 truncate">{compOf(d.companyId)}{dealProduct(d) ? " · " + dealProduct(d) : ""}</span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 flex-none">{fmtDate(lostAt(d))}{Number(d.value || 0) ? " · " + fmtINRc(d.value) : ""}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {(d.lostInfo && d.lostInfo.summary) || <span className="text-slate-400">No post-mortem recorded.</span>}
                    </p>
                  </button>
                ))}
              </div>
            )}
          <p className="text-[11px] text-slate-400 mt-1.5">
            Reasons are free prose from the post-mortem, so they cannot be grouped into a chart. A reason taxonomy would need a new field and somebody to choose the list.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── C. QUOTATIONS & ORDERS ────────────────────────────────────────────────
   The thinnest view, and deliberately so. This database has no quotation
   record and no order record. sales.quotes and sales.quote_lines exist in
   Postgres with the right shape — quote_no, subtotal, total, valid_until,
   status, version — and no line of this application has ever written to
   them. A PO is captured as one sentence of prose in the Closed-Won note.

   So the real records here are the RFQ links, which ARE written, and the
   won deals, whose value is the deal's estimate rather than a PO amount.
   Everything else states its absence. Parsing a rupee figure out of
   "CLOSED WON. PO #4471, ₹18.5L" would produce a number that looks exactly
   like a real one and is wrong whenever somebody phrased it differently. */
function DashQuotes({ data, period, scoped, duesByDeal, show, compOf, nameOf, openDeal }) {
  const { rfq, companies, deals } = data;

  /* Only the links belonging to projects the reader may see. */
  const visibleIds = useMemo(() => new Set(scoped.map((d) => d.id)), [scoped]);
  const visibleCos = useMemo(() => new Set(scoped.map((d) => d.companyId)), [scoped]);
  const links = useMemo(() => (rfq || []).filter((l) => l
    && (l.dealId ? visibleIds.has(l.dealId) : visibleCos.has(l.companyId))), [rfq, visibleIds, visibleCos]);
  const inP = links.filter((l) => inRange(l.createdAt, period.from, period.to));

  const priced = inP.filter((l) => (l.offer || []).some((o) => o && o.kind === "quote"));
  /* B1. Has this field EVER been written, anywhere? The RFQ creation screen
     writes `offer: []` and nothing adds to it, so until that changes a count
     of priced links is a field nobody fills rather than a measurement. */
  const quotesLive = (rfq || []).some((l) => l && (l.offer || []).some((o) => o && o.kind === "quote"));
  /* Dated by WHEN THE CLIENT SUBMITTED, not by when the link was created. A
     link raised in November and filled in this week belongs to this week —
     dating it by creation put the client's response in the wrong month and
     made a link raised this month but answered next month vanish from both. */
  const submitted = links.filter((l) => l.status === "submitted"
    && inRange(l.submittedAt || l.createdAt, period.from, period.to));
  const awaiting = links.filter((l) => l.status === "created" || l.status === "opened");

  const wonNow = scoped.filter((d) => isWon(d) && inRange(wonAt(d), period.from, period.to));
  /* Won, but carrying no PO move row, so there is no date to place them by.
     They are excluded from every windowed figure — and SAID to be, rather
     than silently dropped as they were before. */
  const undated = undatedWins(scoped);
  const booked = wonValue(scoped, period.from, period.to);
  const closures = expectedClosures(scoped, duesByDeal, undefined);
  const byId = (ids) => scoped.filter((d) => ids.includes(d.id));

  /* Repeat business, which IS derivable: a company with more than one won
     deal. It counts won PROJECTS, not purchase orders — a project carrying
     three POs is one row — and a project merged away by mergeDeals takes its
     history with it. Both stated on screen rather than in a comment. */
  const repeat = useMemo(() => {
    const byOrg = {};
    for (const d of scoped) if (isWon(d)) (byOrg[d.companyId] = byOrg[d.companyId] || []).push(d);
    return Object.entries(byOrg).filter(([, ds]) => ds.length > 1)
      .map(([orgId, ds]) => ({ orgId, deals: ds.sort((a, b) => (wonAt(a) < wonAt(b) ? -1 : 1)) }))
      .sort((a, b) => b.deals.length - a.deals.length);
  }, [scoped]);

  /* Top projects by value. Named for what it is: the brief asked for top
     quotations by value, and there are no quotation values, so this is the
     nearest true thing rather than the same chart with a wrong label. */
  const topOpen = [...scoped.filter(isOpen)].sort((a, b) => Number(b.value || 0) - Number(a.value || 0)).slice(0, 10);

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>RFQs — what the client was actually sent</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="RFQ links raised" value={inP.length}
            sub={inP.length ? "Sent to clients in this period" : "None sent in this period"} />
          {quotesLive ? (
            <Stat label="Carrying a price" value={priced.length}
              sub="Our closest thing to a quotation submitted" />
          ) : (
            <NoSource what="Carrying a price"
              why="Not captured. The screen that creates an RFQ link leaves its `offer` field empty, so no link has ever been marked as carrying a price. This counts by itself once an offer is recorded." />
          )}
          <Stat label="Filled in by the client" value={submitted.length}
            color={submitted.length ? "green" : "blue"}
            sub="Requirement received back — dated by when the client submitted it" />
          <Stat label="Awaiting the client" value={awaiting.length}
            color={awaiting.length ? "amber" : "blue"}
            sub="Sent or opened, not yet submitted — all time, not just this period" />
        </div>
      </div>

      <div>
        <SectionTitle>Quotations</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <NoSource what="Accepted / rejected / pending"
            why="A quotation has no outcome field because a quotation has no record. The dormant sales.quotes table carries a status column that nothing writes." />
          <NoSource what="Top 10 quotations by value"
            why="No quotation amount is stored anywhere. The panel below shows the largest open projects by deal value instead, which is a different measure and labelled as one." />
          <NoSource what="Quotation → order conversion"
            why="Needs a quotation count with outcomes. Won ÷ decided projects is on the Sales overview as the project conversion rate." />
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
          These three fill in by themselves the day quotations become records. Nothing here is estimated from the prose in a Closed-Won note: a figure parsed out of a sentence looks exactly like a measured one and is wrong the first time somebody words it differently.
        </p>
      </div>

      <div>
        <SectionTitle>Orders</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Confirmed orders" value={wonNow.length}
            sub={(wonNow.length ? "Reached PO in this period" : "None in this period")
              + (undated.length ? " · " + undated.length + " undated win(s) excluded" : "")}
            onDrill={wonNow.length ? () => show("Confirmed orders · " + period.label, wonNow, "Projects that reached PO, dated by that move.") : null} />
          <Stat label="Order value" value={fmtINRc(booked)}
            sub="Deal value at the win. The PO's own amount is prose, not a number." />
          <Stat label="Expected PO · 30 days" value={closures.d30.count}
            sub={closures.d30.count
              ? fmtINRc(closures.d30.value) + (closures.overdue.count ? " · " + closures.overdue.count + " already overdue" : "")
              : "Nothing dated inside 30 days"}
            onDrill={closures.d30.count ? () => show("PO expected within 30 days", byId(closures.d30.ids), "From the soonest committed date on the project, not from a forecast field.") : null} />
          <Stat label="Repeat customers" value={repeat.length}
            sub={repeat.length ? repeat.reduce((s, r) => s + r.deals.length - 1, 0) + " repeat orders across them" : "No company has won twice yet"} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <SectionTitle>Largest open projects</SectionTitle>
          {!topOpen.length
            ? <Empty icon={Receipt} title="No open projects" sub="Nothing open under the current filters." />
            : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                    <th className="py-2.5 px-4">Company</th><th className="py-2.5 px-4">Phase</th><th className="py-2.5 px-4">Value</th><th className="py-2.5 px-4">Owner</th>
                  </tr></thead>
                  <tbody>
                    {topOpen.map((d) => (
                      <tr key={d.id} onClick={() => openDeal(d.id)} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40 cursor-pointer">
                        <td className="py-2.5 px-4"><span className="font-medium text-slate-800">{compOf(d.companyId)}</span>{dealProduct(d) ? <span className="text-slate-500"> · {dealProduct(d)}</span> : null}</td>
                        <td className="py-2.5 px-4"><Chip color={phaseChip(phaseOfDeal(d))}>{phaseLabel(phaseOfDeal(d))}</Chip></td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{Number(d.value || 0) ? fmtINRc(d.value) : <span className="text-slate-300 text-xs">—</span>}</td>
                        <td className="py-2.5 px-4 text-slate-600">{nameOf(d.ownerId)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          <p className="text-[11px] text-slate-400 mt-1.5">By deal value, which is an estimate — not a quoted price.</p>
        </div>

        <div>
          <SectionTitle>Repeat business</SectionTitle>
          {!repeat.length
            ? <Empty icon={Building2} title="No repeat orders yet" sub="A company appears here once it has won a second project." />
            : (
              <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                {repeat.slice(0, 10).map((r) => (
                  <div key={r.orgId} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{compOf(r.orgId)}</p>
                      <p className="text-[11px] text-slate-500">first won {fmtDate(wonAt(r.deals[0]))} · latest {fmtDate(wonAt(r.deals[r.deals.length - 1]))}</p>
                    </div>
                    <Chip color="green">{r.deals.length} won</Chip>
                  </div>
                ))}
              </div>
            )}
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            Counts won <span className="font-medium">projects</span> per company, not purchase orders — a project carrying several POs is one row here, because only the project is recorded.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ── D. TEAM PERFORMANCE ───────────────────────────────────────────────────
   One row per salesperson, over the same filtered book as every other view.

   Attribution is ownerId. A project whose SECONDARY owner is this person is
   counted in its own column and never added to the same totals, because
   adding both is exactly how a team total comes to exceed the pipeline total
   it is meant to break down.

   It does not replace the Performance module: that screen holds the standing
   KPI targets, the training score and the work-log discipline score, and goes
   on holding them. This is the same people measured against the deal book,
   over any period, side by side.                                          */
/* Setting a revenue target for ONE named period. Deliberately separate from
   the Performance module's KpiModal, which owns the standing target set that
   every other screen reads: this writes period rows and cannot touch
   "default" — savePeriodTargets refuses that key outright.

   Only the revenue metric, on purpose. The brief asks for target versus
   achievement, and revenue is the only KPI the dashboard measures over an
   arbitrary period; the other six are counted by calendar month and already
   have a standing target on the Performance screen. Adding period rows for
   metrics nobody compares over a period would be six more numbers to keep
   true for no reader. */
function PeriodTargetModal({ team, period, current, standing, onClose, onSaved }) {
  const [vals, setVals] = useState(() => Object.fromEntries(team.map((u) => {
    const t = targetFor(current, standing, u.id, period.key, "revenue");
    return [u.id, t.source === "period" ? String(t.value) : ""];
  })));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const apply = async () => {
    setBusy(true); setErr("");
    const byPerson = {};
    for (const u of team) {
      const raw = String(vals[u.id] || "").trim();
      if (raw === "") continue; // left blank = fall back to the standing target
      const n = Number(raw.replace(/[^0-9.]/g, ""));
      if (!isFinite(n) || n < 0) { setErr("“" + raw + "” is not a number."); setBusy(false); return; }
      byPerson[u.id] = { revenue: n };
    }
    const okd = await savePeriodTargets(period.key, byPerson);
    setBusy(false);
    if (!okd) { setErr("Could not save. The period targets table refused the write — tell an admin."); return; }
    onSaved();
    onClose();
  };

  return (
    <Modal wide title={"Revenue target · " + period.label} onClose={onClose}
      footer={<>
        <Btn kind="ghost" onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={busy} onClick={apply}>
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Save target
        </Btn>
      </>}>
      <p className="text-xs text-slate-500 mb-3 leading-relaxed">
        A target for this period only, in rupees. Leave a row blank to keep using that person&rsquo;s standing target from the Performance screen — nothing here overwrites it.
        Period key <span className="font-mono text-[11px]">{period.key}</span>.
      </p>
      {err && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2 mb-3">{err}</p>}
      <div className="space-y-2">
        {team.map((u) => {
          const st = targetFor({}, standing, u.id, period.key, "revenue");
          return (
            <div key={u.id} className="flex items-center gap-3">
              <Avatar name={u.name} size="sm" />
              <span className="text-sm text-slate-700 flex-1 min-w-0 truncate">{u.name}</span>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums flex-none w-28 text-right">
                {st.value ? "standing " + fmtINRc(st.value) : "no standing target"}
              </span>
              <Input value={vals[u.id]} inputMode="numeric" placeholder="—"
                onChange={(e) => setVals((p) => ({ ...p, [u.id]: e.target.value }))}
                className="w-32 font-mono tabular-nums" />
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function DashTeam({ me, data, period, prev, scoped, visible, scopeIds, show, nameOf, compOf, commits, sessions, openDeal, reloadTargets }) {
  const { users, kpis, touches, rfq } = data;
  const [setTargets, setSetTargets] = useState(false);

  const team = useMemo(() => users
    .filter((u) => u.active !== false && scopeIds.includes(u.id) && u.role !== "finance")
    .sort((a, b) => (a.name || "").localeCompare(b.name || "")), [users, scopeIds]);
  const ids = team.map((u) => u.id);
  /* canSetTargets(me, u) asks "may I set a target FOR u", and nobody may set
     their own — so asking it about yourself is always false. The button
     belongs to whoever may set one for somebody in view, and the modal lists
     exactly those people. */
  const settable = useMemo(() => team.filter((u) => canSetTargets(me, u)), [team, me.role, me.dept]);

  /* "Supporting" is counted off the VISIBILITY set, not the filtered one.
     B3 rightly narrowed the salesperson filter to the owner, so that money is
     never credited twice — but `scoped` is also what builds this table, and
     with the filter on a person, no deal they merely SUPPORT survives it.
     Their supporting count then read 0 on the one view that had singled them
     out, while reading 3 with no filter. The owned figures follow the filter;
     the support figure follows what exists. */
  const rows = useMemo(() => {
    const r = perPerson(scoped, ids, period.from, period.to);
    const all = perPerson(visible || scoped, ids, period.from, period.to);
    for (const id of ids) if (r[id] && all[id]) r[id].supporting = all[id].supporting;
    return r;
  }, [scoped, visible, ids.join(","), period.key]);
  const before = useMemo(() => perPerson(scoped, ids, prev.from, prev.to), [scoped, ids.join(","), prev.key]);

  /* The month-bucketed activity metrics. They are monthly by construction —
     actualsForId has always bucketed by a "YYYY-MM" prefix — so for any
     period that is not a single month this reads the period's OPENING month
     and the header says which. Pretending otherwise would be the easiest
     wrong number on the whole screen. */
  const monthPrefix = period.from.slice(0, 7);
  const spansOneMonth = period.from.slice(0, 7) === period.to.slice(0, 7);
  const acts = useMemo(() => Object.fromEntries(
    ids.map((id) => [id, activityActuals(id, touches, rfq, monthPrefix)])), [ids.join(","), touches, rfq, monthPrefix]);

  const overdueByOwner = useMemo(() => {
    const out = {};
    for (const c of commits || []) {
      if (!c || c.status !== "open" || !c.due || c.due >= todayIST()) continue;
      out[c.ownerId] = (out[c.ownerId] || 0) + 1;
    }
    return out;
  }, [commits]);

  const scrumByPerson = useMemo(() => {
    const out = {};
    for (const s of sessions || []) {
      if (!s) continue;
      const r = out[s.personId] || { days: 0, onTime: 0 };
      r.days++; if (s.onTime) r.onTime++;
      out[s.personId] = r;
    }
    return out;
  }, [sessions]);

  const maxWon = Math.max(1, ...team.map((u) => rows[u.id].wonValue));
  const totalOwned = team.reduce((s, u) => s + rows[u.id].ownedValue, 0);

  /* Six months of booked value for the whole team in view — the only trend
     the data supports without a stored target history. Bars, not a line:
     this codebase has no SVG and no charting library, and a bar is the idiom
     its dark theme already knows how to recolour. */
  const trend = useMemo(() => {
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const anchor = new Date();
      anchor.setDate(1); anchor.setMonth(anchor.getMonth() - i);
      const p = periodOf("month", localISO(anchor));
      out.push({ key: p.key, label: p.label.split(" ")[0].slice(0, 3), value: wonValue(scoped, p.from, p.to), p });
    }
    return out;
  }, [scoped]);
  const maxTrend = Math.max(1, ...trend.map((t) => t.value));

  if (!team.length) return <Empty icon={Users} title="Nobody in view" sub="Widen the scope above, or ask an admin to put people on the sales roster." />;

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle right={
          settable.length
            ? <Btn kind="ghost" size="sm" onClick={() => setSetTargets(true)}><Target size={12} /> Set target for {period.label}</Btn>
            : <span className="text-[11px] text-slate-400">{period.label}</span>
        }>
          Target versus achievement
        </SectionTitle>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                <th className="py-2.5 px-4">Person</th>
                <th className="py-2.5 px-4">Achieved / target</th>
                <th className="py-2.5 px-4">Orders</th>
                <th className="py-2.5 px-4">Leads</th>
                <th className="py-2.5 px-4">Pipeline</th>
                <th className="py-2.5 px-4">Meetings</th>
                <th className="py-2.5 px-4">RFQs</th>
                <th className="py-2.5 px-4">Quotes</th>
                <th className="py-2.5 px-4">Win rate</th>
                <th className="py-2.5 px-4">Cycle</th>
                <th className="py-2.5 px-4">Overdue</th>
              </tr></thead>
              <tbody>
                {team.map((u) => {
                  const r = rows[u.id];
                  const t = targetFor(data.targetsByPeriod || {}, kpis, u.id, period.key, "revenue");
                  const att = attainment(r.wonValue, t.value);
                  const col = att == null ? "slate" : att >= 0.85 ? "green" : att >= 0.6 ? "amber" : "red";
                  const a = acts[u.id] || { meetings: 0, rfqs: 0, quotes: 0 };
                  const od = overdueByOwner[u.id] || 0;
                  const owned = scoped.filter((d) => d.ownerId === u.id);
                  return (
                    <tr key={u.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <Avatar name={u.name} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate">{u.name}</p>
                            <p className="text-[10.5px] text-slate-400">{roleLabel(u.role)}{r.supporting ? " · supporting " + r.supporting : ""}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-mono tabular-nums text-slate-800">{fmtINRc(r.wonValue)}<span className="text-slate-400 text-xs"> / {t.value ? fmtINRc(t.value) : "—"}</span></p>
                        <div className="w-24 mt-1"><Bar pct={att == null ? 0 : Math.min(100, att * 100)} color={col} /></div>
                        <p className="text-[10.5px] text-slate-400 mt-0.5">{att == null ? "no target set" : Math.round(att * 100) + "%" + (t.source === "standing" ? " · standing" : "")}</p>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{r.won || <span className="text-slate-300 text-xs">—</span>}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{r.leads || <span className="text-slate-300 text-xs">—</span>}</td>
                      <td className="py-2.5 px-4">
                        <button onClick={() => show(u.name + " · open pipeline", owned.filter(isOpen), "Projects this person owns outright. Projects where they are the secondary owner are counted as “supporting” and are deliberately not added here.")}
                          className="font-mono tabular-nums text-slate-700 hover:text-blue-700 hover:underline">{r.openValue ? fmtINRc(r.openValue) : "—"}</button>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{a.meetings || <span className="text-slate-300 text-xs">—</span>}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{a.rfqs || <span className="text-slate-300 text-xs">—</span>}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700">{a.quotes || <span className="text-slate-300 text-xs">—</span>}</td>
                      <td className="py-2.5 px-4">
                        {r.winRate == null ? <span className="text-slate-300 text-xs">—</span>
                          : <span className={cls("font-mono tabular-nums font-semibold", r.winRate >= 0.5 ? "text-green-600" : r.winRate >= 0.25 ? "text-amber-600" : "text-red-600")}>{Math.round(r.winRate * 100)}%</span>}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">{r.cycleDays == null ? <span className="text-slate-300 text-xs">—</span> : r.cycleDays + "d"}</td>
                      <td className="py-2.5 px-4">{od ? <Chip color="red">{od}</Chip> : <span className="text-slate-300 text-xs">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
          Orders, leads, win rate and cycle follow the period above. Meetings, RFQs and quotes are counted by calendar month{spansOneMonth ? "" : <span className="text-amber-600 font-medium"> — showing {monthPrefix}, the opening month of this period</span>}.
          Win rate is wins ÷ decided, so a new lead never moves it. Cycle is creation to PO, averaged over this period's wins only.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <SectionTitle>Share of the book</SectionTitle>
          <div className="bg-white border border-slate-200 rounded-xl p-2">
            {team.map((u) => (
              <RowBar key={u.id} label={u.name}
                pct={totalOwned ? (rows[u.id].ownedValue / totalOwned) * 100 : 0}
                color="blue"
                right={<>{rows[u.id].owned} · {fmtINRc(rows[u.id].ownedValue)}</>}
                onClick={rows[u.id].owned ? () => show(u.name + " · every project owned", scoped.filter((d) => d.ownerId === u.id), "Won, lost and open together — the whole book this person owns under the current filters.") : null} />
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Every project owned, by value. These shares add to the whole book exactly once.</p>
        </div>

        <div>
          <SectionTitle>Booked value, last six months</SectionTitle>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-end gap-2 h-32">
              {trend.map((t) => (
                <button key={t.key} onClick={() => t.value && show("Won in " + t.p.label, scoped.filter((d) => isWon(d) && inRange(wonAt(d), t.p.from, t.p.to)), "Dated by the PO move.")}
                  className="flex-1 flex flex-col items-center justify-end h-full group">
                  <span className="text-[10px] font-mono tabular-nums text-slate-400 mb-1 opacity-0 group-hover:opacity-100 transition">{t.value ? fmtINRc(t.value) : ""}</span>
                  <div className={cls("w-full rounded-t transition-all", t.value ? "bg-blue-500 group-hover:bg-blue-600" : "bg-slate-200")}
                    style={{ height: Math.max(2, (t.value / maxTrend) * 100) + "%" }} />
                  <span className="text-[10.5px] text-slate-500 mt-1">{t.label}</span>
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            Achievement only. There is no history of what each month's target was — targets have never been dated, so a past target cannot be recovered.
          </p>
        </div>
      </div>

      {sessions != null && Object.keys(scrumByPerson).length > 0 && (
        <div>
          <SectionTitle right={<span className="text-[11px] text-slate-400">last 30 days</span>}>Scrum discipline</SectionTitle>
          <div className="bg-white border border-slate-200 rounded-xl p-2">
            {team.filter((u) => scrumByPerson[u.id]).map((u) => {
              const s = scrumByPerson[u.id];
              const pct = s.days ? (s.onTime / s.days) * 100 : 0;
              return (
                <RowBar key={u.id} label={u.name} pct={pct}
                  color={pct >= 80 ? "green" : pct >= 50 ? "amber" : "red"}
                  right={<>{s.onTime}/{s.days} on time</>} />
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">Sessions recorded in the last 30 days, against the 10:30 IST cut-off the scrum panel already applies. People with no session recorded are not listed.</p>
        </div>
      )}

      {setTargets && (
        <PeriodTargetModal team={settable} period={period}
          current={data.targetsByPeriod || {}} standing={kpis}
          onClose={() => setSetTargets(false)}
          onSaved={() => { if (reloadTargets) reloadTargets(); }} />
      )}
    </div>
  );
}

function PipelineView({ me, data, saveDeals, saveCompanies, saveTasks, openCompany, openDealId, clearOpenDeal, openTasks }) {
  // `tasks` is here because the board's commitment state reads them — an
  // assigned task is what makes a deal committed, on the card as in the room.
  const { users, companies, deals, gates, rfq, tasks } = data;
  const rfqBadge = (d) => { const b = rfqBadgeFor(d, rfq, deals); return b ? <Chip color={b.color}>{b.label}</Chip> : null; };
  const [scope, setScope] = useState(me.role === "agent" ? "mine" : "team");
  const [gate, setGate] = useState(null); // {deal, from, to, mode} — the lost post-mortem
  const [newDeal, setNewDeal] = useState(false);
  const [room, setRoom] = useState(null); // deal id open in the Deal Room
  /* Arrived from a mail link. Waits for the deal to exist in memory —
     the workspace may still be loading when the page opens — and only
     opens a deal that is really there, so a stale link lands on the board
     rather than on a blank room. */
  useEffect(() => {
    if (!openDealId || !clearOpenDeal) return;
    if (!(data.deals || []).some((x) => x.id === openDealId)) return;
    setRoom(openDealId);
    clearOpenDeal();
  }, [openDealId, data.deals]);
  const [tempMove, setTempMove] = useState(null); // {deal, to} awaiting the why
  const [winning, setWinning] = useState(null);   // deal being closed-won
  const dragId = useRef(null);

  const [view, setView] = useState("board");      // board | list
  const [personF, setPersonF] = useState("all");
  const [companyF, setCompanyF] = useState("all");
  const [expOnly, setExpOnly] = useState(false);  // only exploratory projects
  const scopeIds = scope === "mine" ? [me.id]
    : me.role === "dept_head" ? [me.id, ...teamOf(me, users).map((u) => u.id)]
    : users.map((u) => u.id);
  // A deal whose owner left the roster must never vanish — surface it as
  // unassigned (outside "Mine") so someone can claim it in the Deal Room.
  const rosterIds = new Set(users.map((u) => u.id));
  /* "Mine" means a deal I am ON, as primary OR secondary — one shared
     definition in lib/scope.ts rather than `d.ownerId === me.id` written
     out here. The secondary exists precisely so the deal reaches a second
     person's board; testing only the primary here would add the field and
     change nothing anyone can see. */
  const inScope = (d) => onDealAny(d, scopeIds)
    || (scope !== "mine" && !dealPeople(d).some((id) => rosterIds.has(id)));
  const matchesPerson = (d) => personF === "all" || onDeal(d, personF);
  const visible = deals.filter((d) => inScope(d) && matchesPerson(d)
    && (companyF === "all" || d.companyId === companyF)
    && (!expOnly || isExploratory(d)));
  // How many there are to find, computed BEFORE the filter — otherwise the
  // button's own count drops to itself the moment it is pressed.
  const expCount = deals.filter((d) => inScope(d) && matchesPerson(d)
    && (companyF === "all" || d.companyId === companyF)
    && isExploratory(d)).length;
  const phaseOf = (d) => d.lost ? "lost" : d.stage === "po" ? "won" : (d.temperature || "cold");

  const onDrop = (toKey) => {
    const d = deals.find((x) => x.id === dragId.current);
    dragId.current = null;
    if (!d || d.lost || d.stage === "po") return;
    if (phaseOf(d) === toKey) return;
    if (toKey === "lost") { setGate({ deal: d, from: d.stage, to: "lost", mode: "lost" }); return; }
    if (toKey === "won") { setWinning(d); return; }
    setTempMove({ deal: d, to: toKey });
  };

  const applyMove = (deal, to, entryExtra) => {
    const entry = { from: deal.stage, to, at: nowTS(), by: me.id, ...entryExtra };
    const nextDeals = deals.map((x) => x.id === deal.id
      ? { ...x, stage: to === "lost" ? x.stage : to, lost: to === "lost" ? true : x.lost, lostInfo: to === "lost" ? entryExtra : x.lostInfo, updatedAt: nowTS(), history: [...(x.history || []), entry] }
      : x);
    saveDeals(nextDeals);
    const c = companies.find((x) => x.id === deal.companyId);
    if (c) {
      const text = to === "lost"
        ? "Deal " + deal.did + " marked LOST. " + (entryExtra.summary || "")
        : "Deal " + deal.did + " moved " + stageName(deal.stage) + " → " + stageName(to) + ". " + (entryExtra.summary || "");
      saveCompanies(companies.map((x) => x.id === c.id ? { ...x, activity: [...(x.activity || []), { at: nowTS(), by: me.id, text }] } : x));
    }
    setGate(null);
  };

  const createDeal = (value, ownerId, companyId, product) => {
    const comp = companies.find((x) => x.id === companyId);
    const d = {
      id: uid(), did: comp ? sopDealCode(comp, deals) : nextSeq(deals, "did", "EB-D-"), companyId, ownerId, value: dealValue(value),
      product: product || "",
      stage: "lead", createdAt: nowTS(), updatedAt: nowTS(), lost: false,
      history: [{ from: null, to: "lead", at: nowTS(), by: me.id, summary: "Deal created." }],
    };
    saveDeals([d, ...deals]); setNewDeal(false);
    if (comp) {
      const ownerU = users.find((u) => u.id === ownerId);
      fileDealFootprint(comp, d, ownerU ? ownerU.name : me.name, null);
    }
  };

  const totalOpen = visible.filter((d) => !d.lost).reduce((s, d) => s + Number(d.value || 0), 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-1">Pipeline</h1>
        <span className="font-mono text-xs text-slate-400 mr-auto">{visible.length} deals · {fmtINRc(totalOpen)}</span>
        {me.role !== "agent" && (
          <div className="flex rounded-md border border-slate-300 overflow-hidden">
            {[["mine", "Mine"], ["team", me.role === "admin" ? "Everyone" : "My team"]].map(([k, l]) => (
              <button key={k} onClick={() => setScope(k)} className={cls("px-2.5 py-1 text-xs font-medium", scope === k ? "bg-blue-600 text-white" : "bg-white text-slate-600 hover:bg-slate-100")}>{l}</button>
            ))}
          </div>
        )}
        <Btn kind="primary" onClick={() => setNewDeal(true)}><Plus size={15} /> New deal</Btn>
      </div>

      <p className="text-xs text-slate-500 mb-3 flex items-center gap-1.5"><Sparkles size={13} className="text-blue-600" /> Cold → Warm → RFQ → Hot. Drag a card to move it — you will be asked what the client did to earn it. Click a card for the Deal Room.</p>

      {/* the PMS filter bar: view toggle · person · company · count */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 flex flex-wrap items-center gap-2.5">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
          {[["board", "Board", Columns], ["list", "List", ListTodo]].map(([k, l, I]) => (
            <button key={k} onClick={() => setView(k)} className={cls("px-3 py-1.5 font-medium flex items-center gap-1", view === k ? "bg-blue-600 text-white" : "bg-white text-slate-600")}>
              <I size={12} /> {l}
            </button>
          ))}
        </div>
        <Sel className="w-44" value={personF} onChange={(e) => setPersonF(e.target.value)}>
          <option value="all">All people</option>
          {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Sel>
        <Sel className="w-48" value={companyF} onChange={(e) => setCompanyF(e.target.value)}>
          <option value="all">All companies</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Sel>
        {/* Exploratory: a toggle, not a column. It narrows every phase at
            once, so an exploratory deal that has gone warm still shows.
            Disabled rather than hidden when there are none — "no exploratory
            deals" is an answer, and a button that vanishes gives no answer. */}
        <button onClick={() => setExpOnly(!expOnly)} disabled={!expCount && !expOnly}
          title={expCount ? "Show only projects whose “What are we building?” says exploratory"
            : "No deal currently says exploratory in “What are we building?”"}
          className={cls("px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5",
            expOnly ? "bg-blue-600 border-blue-600 text-white"
              : expCount ? "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                : "bg-white border-slate-200 text-slate-300 cursor-not-allowed")}>
          <Compass size={12} /> Exploratory
          <span className="font-mono tabular-nums opacity-70">{expCount}</span>
          {expOnly && <X size={11} />}
        </button>
        <span className="ml-auto text-xs text-slate-500"><b className="text-slate-800 font-mono tabular-nums">{visible.length}</b> deal{visible.length !== 1 ? "s" : ""}{expOnly ? " · exploratory only" : ""}</span>
      </div>

      {view === "list" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden mb-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                <th className="py-2.5 px-4">Deal</th><th className="py-2.5 px-4">Company</th>
                <th className="py-2.5 px-4">Phase</th><th className="py-2.5 px-4">Value</th>
                <th className="py-2.5 px-4">Owner</th><th className="py-2.5 px-4">Next step</th>
                <th className="py-2.5 px-4">RFQ</th><th className="py-2.5 px-4">Started</th><th className="py-2.5 px-4">Age</th>
              </tr></thead>
              <tbody>
                {[...visible].sort((a, b) => {
                  const order = { hot: 0, rfq: 1, warm: 2, cold: 3, won: 4, lost: 5 };
                  return (order[phaseOf(a)] ?? 9) - (order[phaseOf(b)] ?? 9) || Number(b.value || 0) - Number(a.value || 0);
                }).map((d) => {
                  const c = companies.find((x) => x.id === d.companyId);
                  const o = users.find((u) => u.id === d.ownerId);
                  const sec = d.secondaryOwnerId ? users.find((u) => u.id === d.secondaryOwnerId) : null;
                  const ns = nextStepState(d, tasks, deals);
                  const pk = phaseOf(d);
                  return (
                    <tr key={d.id} onClick={() => setRoom(d.id)} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40 cursor-pointer">
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{d.did}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {c ? c.name : "?"}
                        <DealProduct deal={d} />
                      </td>
                      <td className="py-2.5 px-4"><Chip color={pk === "won" ? "green" : pk === "lost" ? "slate" : tempColor(d.temperature)}>{pk === "won" ? "WON" : pk === "lost" ? "LOST" : pk.toUpperCase()}</Chip></td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{fmtINRc(d.value)}</td>
                      <td className="py-2.5 px-4">
                        {o
                          ? <span className="flex items-center gap-1.5"><Avatar name={o.name} size="sm" /><span className="text-xs">{o.name}</span></span>
                          : <span className="text-xs font-semibold text-red-600">unassigned</span>}
                        {sec && <span className="flex items-center gap-1.5 mt-0.5 opacity-60" title="Secondary">
                          <Avatar name={sec.name} size="sm" /><span className="text-xs">{sec.name}</span>
                        </span>}
                      </td>
                      <td className="py-2.5 px-4 max-w-56">
                        {d.lost || d.stage === "po" ? <span className="text-slate-300 text-xs">—</span>
                          : ns.key === "overdue" ? <span className="text-xs font-semibold text-red-600 flex items-center gap-1"><AlertTriangle size={11} /> overdue {fmtDate(ns.due)}</span>
                          : ns.key === "none" ? <span className="text-xs text-amber-700">{ns.unowned ? ns.unowned + " unassigned" : "not committed"}</span>
                          : <span className="text-xs text-slate-600 truncate block">{commitLine(d, ns)}</span>}
                      </td>
                      <td className="py-2.5 px-4">{rfqBadge(d) || <span className="text-slate-300 text-xs">—</span>}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums">{d.createdAt ? fmtDate(d.createdAt) : "—"}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-400 tabular-nums">{dealStaleDays(d)}d</td>
                    </tr>
                  );
                })}
                {visible.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-sm text-slate-400">No deals match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === "board" && (
      <div className="flex gap-3 overflow-x-auto pb-4 items-start">
        {PHASES.map(([key, label, defn]) => {
          const col = visible.filter((d) => phaseOf(d) === key);
          const colVal = col.reduce((sum, d) => sum + Number(d.value || 0), 0);
          return (
            <div key={key} className="w-64 flex-none bg-slate-50 border border-slate-200 rounded-xl"
              onDragOver={(e) => e.preventDefault()} onDrop={() => onDrop(key)}>
              <div className={cls("px-3 py-2 border-b rounded-t-xl",
                key === "hot" ? "border-red-200 bg-red-50/60" : key === "rfq" ? "border-purple-200 bg-purple-50/60"
                : key === "warm" ? "border-amber-200 bg-amber-50/60" : key === "won" ? "border-green-200 bg-green-50/60"
                : key === "lost" ? "border-slate-300 bg-slate-100" : "border-slate-200")}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">{label}</span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{col.length}{colVal > 0 ? " · " + fmtINRc(colVal) : ""}</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-snug mt-0.5">{defn}</p>
              </div>
              <div className="p-2 space-y-2 min-h-16">
                {col.map((d) => {
                  const c = companies.find((x) => x.id === d.companyId);
                  const o = users.find((u) => u.id === d.ownerId);
                  const sec = d.secondaryOwnerId ? users.find((u) => u.id === d.secondaryOwnerId) : null;
                  const stale = dealStaleDays(d);
                  const ns = nextStepState(d, tasks, deals);
                  /* The same rule the Deal Room uses, from one place, so the
                     card and the room can never again say different things
                     about the same deal. Staleness keeps its own clock to
                     the right; it no longer overrules a kept commitment. */
                  const sc = dealSignal(d, ns);
                  const compPct = c ? completeness(c) : 0;
                  return (
                    <div key={d.id} draggable={!d.lost && d.stage !== "po"} onDragStart={() => (dragId.current = d.id)}
                      onClick={() => setRoom(d.id)}
                      className={cls("bg-white border rounded-md p-2.5 cursor-grab active:cursor-grabbing border-l-4",
                        sc === "red" ? "border-slate-200 border-l-red-600" : sc === "amber" ? "border-slate-200 border-l-amber-500" : "border-slate-200 border-l-green-500")}>
                      <div className="flex items-start justify-between gap-2">
                        <button onClick={(e) => { e.stopPropagation(); c && openCompany(c.id); }} className="font-medium text-sm text-slate-900 hover:text-blue-700 text-left truncate">{c ? c.name : "?"}</button>
                        <span className="font-mono text-xs text-slate-400 flex-none">{d.did}</span>
                      </div>
                      <DealProduct deal={d} className="mt-0.5" />
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="font-mono text-sm tabular-nums text-slate-800">{fmtINRc(d.value)}</span>
                        <span className="flex items-center gap-1.5">
                          {rfqBadge(d)}
                          <span className={cls("flex items-center gap-1 font-mono text-xs tabular-nums", stale >= STALE_RED ? "text-red-600 font-semibold" : stale >= STALE_AMBER ? "text-amber-600" : "text-slate-400")}>
                            <Clock size={11} /> {stale}d
                          </span>
                        </span>
                      </div>
                      {!d.lost && (ns.key === "overdue"
                        ? <p className="mt-1.5 text-[11px] font-semibold text-red-600 flex items-center gap-1"><AlertTriangle size={11} /> committed {fmtDate(ns.due)} — overdue</p>
                        : ns.key === "none"
                        ? <p className="mt-1.5 text-[11px] text-amber-700">{ns.unowned ? ns.unowned + " task" + (ns.unowned === 1 ? "" : "s") + " with nobody on " + (ns.unowned === 1 ? "it" : "them") : "nothing committed"}</p>
                        : ns.key === "committed"
                        ? <p className="mt-1.5 text-[11px] text-slate-500 truncate">next: {commitLine(d, ns)}</p>
                        : null)}
                      <div className="flex items-center justify-between mt-2">
                        {/* Both people, primary first. The secondary is
                            dimmed rather than captioned — at card size a
                            label costs more room than it earns, and the
                            tooltip says which is which. */}
                        <span className="flex items-center gap-1 text-xs text-slate-500">
                          {o ? <span title={o.name + " · primary"}><Avatar name={o.name} size="sm" /></span>
                             : <span className="text-[10px] font-semibold text-red-600 uppercase">unassigned</span>}
                          {sec && <span title={sec.name + " · secondary"} className="opacity-55 -ml-1.5"><Avatar name={sec.name} size="sm" /></span>}
                        </span>
                        <div className="flex items-center gap-2">
                          {c && stageIdx(d.stage) >= stageIdx("rfq") && !d.lost && (
                            <button onClick={(e) => { e.stopPropagation(); openCompany(c.id); }} className="text-xs text-blue-600 hover:underline flex items-center gap-0.5" title="RFQ in hand? Apply for the official Project ID — ULM sanctions it."><Rocket size={11} /> Project ID</button>
                          )}
                          {c && compPct < 70 && <span title="Company data incomplete"><AlertTriangle size={13} className="text-red-500" /></span>}
                          {!d.lost && (
                            <button onClick={(e) => { e.stopPropagation(); setGate({ deal: d, from: d.stage, to: "lost", mode: "lost" }); }}
                              className="text-xs text-slate-400 hover:text-red-600" title="Mark lost">lost?</button>
                          )}
                        </div>
                      </div>
                      {d.lost && <p className="mt-1.5 text-xs text-red-600 line-clamp-2">{(d.lostInfo && d.lostInfo.summary) || "Lost."}</p>}
                    </div>
                  );
                })}
                {col.length === 0 && <p className="text-xs text-slate-300 text-center py-3">—</p>}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {gate && gate.mode === "back" && (
        <BackMoveModal gate={gate} onClose={() => setGate(null)} onConfirm={(reason) => applyMove(gate.deal, gate.to, { summary: "Moved back: " + reason })} />
      )}
      {room && <DealRoom me={me} data={data} deal={room} onClose={() => setRoom(null)} saveDeals={saveDeals} saveTasks={saveTasks} saveCompanies={saveCompanies} openCompany={openCompany} openTasks={openTasks} />}
      {tempMove && <PhaseMoveChat me={me} move={tempMove} data={data} deals={deals} saveDeals={saveDeals} saveTasks={saveTasks} saveCompanies={saveCompanies} onClose={() => setTempMove(null)} />}
      {winning && <PhaseMoveChat me={me} move={{ deal: winning, to: "won" }} data={data} deals={deals} saveDeals={saveDeals} saveTasks={saveTasks} saveCompanies={saveCompanies} onClose={() => setWinning(null)} />}
      {gate && (gate.mode === "advance" || gate.mode === "lost") && (
        <StageGateModal me={me} data={data} gate={gate} onClose={() => setGate(null)} onComplete={(payload) => applyMove(gate.deal, gate.mode === "lost" ? "lost" : gate.to, payload)} />
      )}
      {newDeal && <NewDealModal me={me} data={data} onClose={() => setNewDeal(false)} onCreate={createDeal} />}
    </div>
  );
}

function BackMoveModal({ gate, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={"Move back to " + stageName(gate.to)} onClose={onClose}
      footer={<>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="danger" disabled={reason.trim().length < 10} onClick={() => onConfirm(reason.trim())}>Confirm downgrade</Btn>
      </>}>
      <p className="text-sm text-slate-600 mb-2">Moving a deal backwards is a downgrade. Say exactly why (min 10 characters) — this goes on permanent record.</p>
      <TA value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Client paused budget till next quarter; RFQ withdrawn." />
    </Modal>
  );
}

function StageGateModal({ me, data, gate, onClose, onComplete }) {
  const { users, companies, gates } = data;
  const { deal, from, to, mode } = gate;
  const company = companies.find((c) => c.id === deal.companyId) || {};
  const isLost = mode === "lost";
  const marker = isLost ? "LOST_COMPLETE" : "STAGE_COMPLETE";
  const reqs = isLost
    ? ["What exactly did you pitch", "The story / angle you used", "The exact objection and who said it", "Competitor or alternative they chose", "What would revive this deal"]
    : (gates[to] && gates[to].length ? gates[to] : DEFAULT_GATES[to] || []);

  const [msgs, setMsgs] = useState([]); // {role:'user'|'assistant', content}
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(null); // parsed JSON
  const [forceReason, setForceReason] = useState("");
  const [showForce, setShowForce] = useState(false);
  const bodyRef = useRef(null);
  const speech = useSpeech((t) => setInput((p) => (p ? p + " " : "") + t));

  const system = useMemo(() => {
    const histTail = (deal.history || []).slice(-5).map((h) => fmtDate(h.at) + " " + (h.from ? stageName(h.from) + "→" : "") + stageName(h.to) + ": " + (h.summary || "")).join("\n");
    const compJSON = JSON.stringify({
      name: company.name, contact: company.contactPerson, designation: company.designation, phone: company.phone,
      city: company.city, industry: company.industry, whatTheyDo: company.whatTheyDo, source: company.source,
      potential: company.potential, custom: company.custom, dataCompleteness: completeness(company) + "%", missing: missingFields(company),
    });
    return [
      "You are the sales-ops gatekeeper at Elecbits, an Indian electronics ODM/EMS company (design + manufacturing).",
      isLost
        ? "A sales agent wants to mark a deal LOST. Your job: extract the full post-mortem so the team learns something. Do not let them off easy."
        : "A sales agent wants to move a deal from \"" + stageName(from) + "\" to \"" + stageName(to) + "\". Your job: extract complete, specific information before the move is allowed.",
      "COMPANY RECORD: " + compJSON,
      "DEAL: " + deal.did + ", value " + fmtINR(deal.value) + ", currently in " + stageName(deal.stage) + " for " + dealStaleDays(deal) + " days.",
      "RECENT HISTORY:\n" + (histTail || "(none)"),
      "REQUIRED BEFORE " + (isLost ? "MARKING LOST" : "\"" + stageName(to) + "\"") + ":\n- " + reqs.join("\n- "),
      "RULES:",
      "- Ask ONE short, pointed question at a time. You already know the company record — never ask for what is already there; reference it to sound informed.",
      "- Tone: a sharp, fair sales head who hates vague answers. Professional, a little tough, never rude.",
      "- If an answer is vague (\"client not interested\", \"meeting was ok\", \"will see\"), probe immediately: what exactly was pitched, what story was used, what was the precise objection, who said it.",
      "- Never accept one-word or evasive answers for a required item. Push back once, then accept their best honest answer and move on.",
      "- If one answer covers several required items, accept them all and continue.",
      "- Keep every reply under 60 words.",
      "- When ALL required items are covered with specifics, reply with ONLY this on one line and nothing else: " + marker + " {\"summary\":\"2-3 sentence factual summary\",\"facts\":{\"key\":\"value pairs of what you learned\"},\"risks\":[\"risk strings\"],\"next_action\":\"single concrete next step with timeframe\"}",
      "- The JSON must be valid. Do not use markdown.",
    ].join("\n");
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setBusy(true);
      try {
        const first = await askClaude(system, [{ role: "user", content: "Begin the gate check now. Ask your first question." }]);
        if (alive) setMsgs([{ role: "assistant", content: first }]);
      } catch (e) { if (alive) setErr("Could not reach the AI gate. Check connection and retry."); }
      if (alive) setBusy(false);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, busy, done]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy || done) return;
    setInput(""); setErr("");
    const nextMsgs = [...msgs, { role: "user", content: text }];
    setMsgs(nextMsgs); setBusy(true);
    try {
      const reply = await askClaude(system, [{ role: "user", content: "Begin the gate check now. Ask your first question." }, ...nextMsgs.map((m) => ({ role: m.role, content: m.content }))]);
      const parsed = extractMarkedJSON(reply, marker);
      if (parsed) { setDone(parsed); setMsgs([...nextMsgs, { role: "assistant", content: "Gate cleared. Review the summary below and confirm." }]); }
      else setMsgs([...nextMsgs, { role: "assistant", content: reply }]);
    } catch (e) { setErr("AI call failed. Your last answer is kept — press send again to retry."); setInput(text); setMsgs(msgs); }
    setBusy(false);
  };

  const confirm = () => {
    onComplete({
      summary: done.summary || "", facts: done.facts || {}, risks: done.risks || [], next_action: done.next_action || "",
      transcript: msgs.map((m) => (m.role === "user" ? "Agent: " : "Gate: ") + m.content),
      gated: true,
    });
  };
  const force = () => {
    onComplete({ summary: "FORCED by " + me.name + ": " + forceReason.trim(), facts: {}, risks: ["Gate bypassed by admin"], next_action: "", forced: true });
  };

  return (
    <Modal wide onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Sparkles size={16} className="text-blue-600" />
          {isLost ? "Lost post-mortem — " + (company.name || deal.did) : (company.name || deal.did) + ": " + stageName(from) + " → " + stageName(to)}
        </span>
      }>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {reqs.map((r, i) => <Chip key={i} color="slate">{r}</Chip>)}
      </div>
      <div ref={bodyRef} className="h-80 overflow-y-auto border border-slate-200 rounded-xl bg-slate-50 p-3 space-y-3">
        {msgs.map((m, i) => (
          <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cls("max-w-md rounded-lg px-3 py-2 text-sm whitespace-pre-wrap",
              m.role === "user" ? "bg-blue-600 text-white" : "bg-white border border-slate-200 text-slate-800")}>
              {m.content}
            </div>
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-xs text-slate-400 font-mono"><Loader2 size={13} className="animate-spin" /> gate is thinking…</div>}
        {err && <div className="text-xs text-red-600 flex items-center gap-1.5"><AlertCircle size={13} /> {err}</div>}
        {done && (
          <div className="bg-white border-2 border-green-500 rounded-lg p-3">
            <p className="flex items-center gap-1.5 text-green-700 font-semibold text-sm"><CheckCircle2 size={15} /> Gate cleared</p>
            <p className="text-sm text-slate-800 mt-1.5">{done.summary}</p>
            {done.facts && Object.keys(done.facts).length > 0 && (
              <div className="mt-2 grid sm:grid-cols-2 gap-x-4 gap-y-1">
                {Object.entries(done.facts).map(([k, v]) => (
                  <p key={k} className="text-xs"><span className="text-slate-400">{k}:</span> <span className="text-slate-700">{String(v)}</span></p>
                ))}
              </div>
            )}
            {done.risks && done.risks.length > 0 && (
              <p className="text-xs text-amber-700 mt-2 flex items-start gap-1"><AlertTriangle size={12} className="mt-0.5 flex-none" /> {done.risks.join(" · ")}</p>
            )}
            {done.next_action && <p className="text-xs text-slate-600 mt-1.5"><span className="font-semibold">Next:</span> {done.next_action}</p>}
          </div>
        )}
      </div>

      {!done ? (
        <div className="mt-3">
          <div className="flex gap-2 items-end">
            <TA value={input} onChange={(e) => setInput(e.target.value)} placeholder={speech.on ? "Listening… speak your answer" : "Type your answer, or use the mic"}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} className="flex-1 min-h-12" />
            {speech.supported && (
              <Btn kind={speech.on ? "danger" : "ghost"} onClick={speech.toggle} title={speech.on ? "Stop recording" : "Record answer"}>
                {speech.on ? <MicOff size={15} /> : <Mic size={15} />}
              </Btn>
            )}
            <Btn kind="primary" disabled={busy || !input.trim()} onClick={send}><Send size={15} /></Btn>
          </div>
          <div className="flex items-center justify-between mt-2">
            <p className="text-xs text-slate-400">Enter to send · Shift+Enter for a new line{speech.supported ? " · mic transcribes as you speak" : ""}</p>
            {me.role === "admin" && !showForce && <button onClick={() => setShowForce(true)} className="text-xs text-slate-400 hover:text-red-600">Force move (admin)</button>}
          </div>
          {showForce && (
            <div className="mt-2 flex gap-2">
              <Input placeholder="Reason for bypassing the gate (goes on record)" value={forceReason} onChange={(e) => setForceReason(e.target.value)} />
              <Btn kind="danger" size="sm" disabled={forceReason.trim().length < 10} onClick={force}>Force</Btn>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 flex justify-end gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind="success" onClick={confirm}><Check size={15} /> {isLost ? "Confirm lost" : "Confirm move to " + stageName(to)}</Btn>
        </div>
      )}
    </Modal>
  );
}

/* ============================================================
   PERFORMANCE — KPI · TRAINING · WORK UPDATE SHEET
   ============================================================ */

function canSetTargets(me, u) {
  if (me.role === "admin") return u.role === "dept_head" || u.role === "agent";
  if (me.role === "dept_head") return u.role === "agent" && u.dept === me.dept;
  return false;
}

function PerformanceView({ me, data, saveKpis, saveTrainings, saveWorklogs, fixNow, goFix }) {
  const { users } = data;
  const [viewId, setViewId] = useState(me.id);
  const [ptab, setPtab] = useState("kpi");
  const team = teamOf(me, users);
  const viewUser = users.find((u) => u.id === viewId) || me;

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-auto">Performance</h1>
        {team.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {[me, ...team].map((u) => (
              <button key={u.id} onClick={() => setViewId(u.id)}
                className={cls("px-2.5 py-1 rounded-lg text-xs font-medium border", viewId === u.id ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100")}>
                {u.id === me.id ? "Me" : u.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {team.length > 0 && <TeamTable me={me} data={data} team={team} onPick={setViewId} />}

      <div className="flex gap-1 border-b border-slate-200 mb-4 mt-2">
        {[["kpi", "KPI", TrendingUp], ["training", "Training", GraduationCap], ["worklog", "Work update sheet", ClipboardList], ["ideas", "Ideas & contribution", Lightbulb]].map(([k, l, I]) => (
          <button key={k} onClick={() => setPtab(k)}
            className={cls("flex items-center gap-1.5 px-3 py-2 text-sm border-b-2 -mb-px", ptab === k ? "border-blue-600 text-blue-700 font-medium" : "border-transparent text-slate-500 hover:text-slate-800")}>
            <I size={14} /> {l}
          </button>
        ))}
      </div>

      {ptab === "kpi" && <KpiTab me={me} viewUser={viewUser} data={data} saveKpis={saveKpis} goFix={goFix} />}
      {ptab === "training" && <TrainingTab me={me} viewUser={viewUser} data={data} saveTrainings={saveTrainings} />}
      {ptab === "worklog" && <WorklogTab me={me} viewUser={viewUser} data={data} saveWorklogs={saveWorklogs} />}
      {ptab === "ideas" && <IdeasTab viewUser={viewUser} data={data} />}
    </div>
  );
}

function TeamTable({ me, data, team, onPick }) {
  const { users, companies, deals, kpis, trainings, worklogs, touches, rfq } = data;
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden mb-4">
      <div className="px-4 py-2 border-b border-slate-200 flex items-center gap-2">
        <Users size={14} className="text-slate-400" />
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Team status — red rows need action today</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400 border-b border-slate-100">
              <th className="px-4 py-2 font-medium">Person</th>
              <th className="px-4 py-2 font-medium">Health</th>
              <th className="px-4 py-2 font-medium">KPI pace</th>
              <th className="px-4 py-2 font-medium">Missed logs (7d)</th>
              <th className="px-4 py-2 font-medium">Overdue training</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {team.map((u) => {
              const h = healthOf(u, data);
              const hc = healthColor(h);
              const pace = kpiPace(u, users, companies, deals, kpis, touches, rfq);
              const missed = disciplineScore(u.id, worklogs).missed.length;
              const od = trainingScore(u.id, trainings).overdue.length;
              return (
                <tr key={u.id} className={cls("border-b border-slate-50", hc === "red" && "bg-red-50")}>
                  <td className="px-4 py-2"><span className="flex items-center gap-2"><Avatar name={u.name} size="sm" /> {u.name}<span className="text-xs text-slate-400">· {roleLabel(u.role)}</span></span></td>
                  <td className="px-4 py-2"><span className="flex items-center gap-1.5 font-mono tabular-nums"><Dot color={hc} pulse={hc === "red"} />{h == null ? "—" : h + "%"}</span></td>
                  <td className="px-4 py-2 font-mono tabular-nums">{pace == null ? "no targets" : Math.round(pace * 100) + "%"}</td>
                  <td className={cls("px-4 py-2 font-mono tabular-nums", missed > 0 ? "text-red-600 font-semibold" : "text-slate-500")}>{missed}</td>
                  <td className={cls("px-4 py-2 font-mono tabular-nums", od > 0 ? "text-red-600 font-semibold" : "text-slate-500")}>{od}</td>
                  <td className="px-4 py-2 text-right"><Btn size="sm" onClick={() => onPick(u.id)}>Open <ArrowRight size={12} /></Btn></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function KpiTab({ me, viewUser, data, saveKpis, goFix }) {
  const { users, companies, deals, kpis, touches, rfq } = data;
  const [editTargets, setEditTargets] = useState(false);
  if (viewUser.role === "admin" || viewUser.role === "finance") {
    return <Empty icon={TrendingUp} title="No KPI targets for this role" sub="Pick a team member above to review their numbers." />;
  }
  const t = kpis[viewUser.id];
  const mk = monthKey();
  const a = actualsForUser(viewUser, users, companies, deals, mk, touches, rfq);
  const now = new Date();
  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const frac = Math.max(0.05, now.getDate() / dim);
  const pace = kpiPace(viewUser, users, companies, deals, kpis, touches, rfq);
  const alarm = pace != null && pace < 0.6;
  const items = fixNowItems(viewUser, data);
  const setterAllowed = canSetTargets(me, viewUser);
  const monthLabel = now.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  return (
    <div>
      {alarm && (
        <div className="rounded-lg bg-red-700 text-white p-4 mb-4">
          <p className="flex items-center gap-2 font-semibold"><Flame size={18} className="text-amber-300" /> {viewUser.id === me.id ? "YOU ARE BEHIND TARGET" : viewUser.name.toUpperCase() + " IS BEHIND TARGET"} — pace {Math.round(pace * 100)}%</p>
          <p className="text-sm text-red-100 mt-1">This board stays red until the items below are cleared. {viewUser.role === "dept_head" ? "Team numbers roll up to you." : "Every day behind pace makes the month harder."}</p>
          <ul className="mt-3 space-y-1">
            {items.slice(0, 8).map((it, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <XCircle size={14} className="mt-0.5 flex-none text-red-200" />
                <button onClick={() => goFix(it)} className="text-left hover:underline">{it.label}</button>
              </li>
            ))}
            {items.length === 0 && <li className="text-sm text-red-100">KPI pace is the gap — add companies, book meetings, push deals forward.</li>}
          </ul>
        </div>
      )}

      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-slate-500">{monthLabel} · day {now.getDate()} of {dim} · pace expectation <span className="font-mono tabular-nums">{Math.round(frac * 100)}%</span> of monthly target{viewUser.role === "dept_head" ? " · team roll-up" : ""}</p>
        {setterAllowed && <Btn size="sm" onClick={() => setEditTargets(true)}><Pencil size={13} /> Set targets</Btn>}
      </div>

      {!t ? (
        <Empty icon={TrendingUp} title="No targets set yet"
          sub={viewUser.id === me.id ? "Ask your " + (viewUser.role === "dept_head" ? "admin" : "department head") + " to set your monthly targets." : "Set monthly targets to activate pace tracking and the alarm system."}
          action={setterAllowed ? <Btn kind="primary" onClick={() => setEditTargets(true)}><Plus size={14} /> Set targets</Btn> : null} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {KPI_METRICS.map((m) => {
            const target = Number(t[m.key] || 0);
            if (target <= 0) return null;
            const actual = a[m.key];
            const expected = m.pace ? target * frac : target;
            const ratio = clamp01(actual / Math.max(0.0001, expected));
            const color = ratio >= 0.85 ? "green" : ratio >= 0.6 ? "amber" : "red";
            const fmt = (v) => m.money ? fmtINRc(v) : Math.round(v) + (m.pct ? "%" : "");
            return (
              <div key={m.key} className={cls("bg-white border rounded-lg p-4", color === "red" ? "border-red-300 ring-1 ring-red-200" : "border-slate-200")}>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-500">{m.label}</p>
                  <Dot color={color} pulse={color === "red"} />
                </div>
                <p className="mt-2 font-mono tabular-nums text-2xl text-slate-900">{fmt(actual)}<span className="text-sm text-slate-400"> / {fmt(target)}</span></p>
                <Bar pct={target > 0 ? (actual / target) * 100 : 0} color={color} className="mt-2" />
                <p className="text-xs text-slate-400 mt-1.5">{m.pace ? "Pace by today: " + fmt(expected) : "Fixed standard, no pace"} · <span className={cls("font-mono tabular-nums", color === "red" ? "text-red-600 font-semibold" : color === "amber" ? "text-amber-600" : "text-green-600")}>{Math.round(ratio * 100)}%</span></p>
              </div>
            );
          })}
        </div>
      )}

      {editTargets && <KpiModal viewUser={viewUser} kpis={kpis} onClose={() => setEditTargets(false)} onSave={(vals) => { saveKpis({ ...kpis, [viewUser.id]: vals }); setEditTargets(false); }} />}
    </div>
  );
}

function KpiModal({ viewUser, kpis, onClose, onSave }) {
  const [v, setV] = useState(() => ({ ...(kpis[viewUser.id] || {}) }));
  return (
    <Modal title={"Monthly targets — " + viewUser.name} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" onClick={() => onSave(v)}><Check size={15} /> Save targets</Btn></>}>
      <p className="text-xs text-slate-500 mb-3">Set 0 to skip a metric. Pace is measured daily against these — falling behind turns the dashboard red immediately, not at month end.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        {KPI_METRICS.map((m) => (
          <Field key={m.key} label={m.label + (m.money ? " (₹)" : m.pct ? " (%)" : "")}>
            <Input type="number" value={v[m.key] == null ? "" : v[m.key]} onChange={(e) => setV((p) => ({ ...p, [m.key]: e.target.value === "" ? 0 : Number(e.target.value) }))} />
          </Field>
        ))}
      </div>
    </Modal>
  );
}

function TrainingTab({ me, viewUser, data, saveTrainings }) {
  const { users, trainings, knowledge } = data;
  const [assign, setAssign] = useState(false);
  const mine = trainings.filter((t) => t.assignedTo === viewUser.id);
  const canAssign = me.role === "admin" || me.role === "dept_head";
  const canUpdate = (t) => me.id === viewUser.id || me.role === "admin" || t.assignedBy === me.id;
  const setStatus = (t, status) => saveTrainings(trainings.map((x) => x.id === t.id ? { ...x, status } : x));
  const remove = (t) => saveTrainings(trainings.filter((x) => x.id !== t.id));

  return (
    <div>
      <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
        <p className="text-sm text-slate-500">Assigned learning for <span className="font-medium text-slate-800">{viewUser.id === me.id ? "you" : viewUser.name}</span>. Overdue items pull the health score down like a missed KPI.</p>
        {canAssign && <Btn size="sm" kind="primary" onClick={() => setAssign(true)}><Plus size={13} /> Assign training</Btn>}
      </div>
      {mine.length === 0 ? (
        <Empty icon={GraduationCap} title="No training assigned" sub="Knowledge is power — random pitching is not a strategy. Assign product and commercial modules from the knowledge base." action={canAssign ? <Btn kind="primary" onClick={() => setAssign(true)}><Plus size={14} /> Assign training</Btn> : null} />
      ) : (
        <div className="space-y-2">
          {mine.map((t) => {
            const overdue = t.status !== "done" && t.due && t.due < todayStr();
            const k = knowledge.find((x) => x.id === t.knowledgeId);
            const by = users.find((u) => u.id === t.assignedBy);
            return (
              <div key={t.id} className={cls("bg-white border rounded-lg p-3 flex flex-wrap items-center gap-3", overdue ? "border-red-300 ring-1 ring-red-200" : "border-slate-200")}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm text-slate-900">{t.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">Due {fmtDate(t.due)} · by {by ? by.name : "?"}{k ? " · material: " + k.title : ""}</p>
                </div>
                {overdue && <Chip color="red"><AlertTriangle size={11} /> Overdue</Chip>}
                {t.status === "done" ? <Chip color="green"><Check size={11} /> Done</Chip>
                  : canUpdate(t) ? (
                    <Sel value={t.status} onChange={(e) => setStatus(t, e.target.value)} className="w-36">
                      <option value="assigned">Assigned</option>
                      <option value="in_progress">In progress</option>
                      <option value="done">Done</option>
                    </Sel>
                  ) : <Chip color={t.status === "in_progress" ? "blue" : "slate"}>{t.status === "in_progress" ? "In progress" : "Assigned"}</Chip>}
                {(me.role === "admin" || t.assignedBy === me.id) && <Btn size="sm" onClick={() => remove(t)} title="Remove"><Trash2 size={13} /></Btn>}
              </div>
            );
          })}
        </div>
      )}
      {assign && <AssignTrainingModal me={me} data={data} defaultTo={viewUser.role === "agent" ? viewUser.id : ""} onClose={() => setAssign(false)}
        onSave={(t) => { saveTrainings([{ ...t, id: uid(), assignedBy: me.id, status: "assigned" }, ...trainings]); setAssign(false); }} />}
    </div>
  );
}

function AssignTrainingModal({ me, data, defaultTo, onClose, onSave }) {
  const { users, knowledge } = data;
  const pool = me.role === "admin" ? users.filter((u) => u.role === "agent" || u.role === "dept_head") : teamOf(me, users);
  const [f, setF] = useState({ title: "", assignedTo: defaultTo || (pool[0] ? pool[0].id : ""), due: todayStr(), knowledgeId: "" });
  return (
    <Modal title="Assign training" onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={!f.title.trim() || !f.assignedTo} onClick={() => onSave(f)}><Check size={15} /> Assign</Btn></>}>
      <div className="space-y-3">
        <Field label="Title" req><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. ESL product line deep-dive" /></Field>
        <Field label="Assign to" req>
          <Sel value={f.assignedTo} onChange={(e) => setF({ ...f, assignedTo: e.target.value })}>
            {pool.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Sel>
        </Field>
        <Field label="Due date"><Input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} /></Field>
        <Field label="Link knowledge material (optional)">
          <Sel value={f.knowledgeId} onChange={(e) => setF({ ...f, knowledgeId: e.target.value })}>
            <option value="">— none —</option>
            {knowledge.map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}
          </Sel>
        </Field>
      </div>
    </Modal>
  );
}

/* Ideas credited from brainstorming write-ups — per person + across the team
   (the PMS Ideas & contribution tab). */
function IdeasTab({ viewUser, data }) {
  const { companies } = data;
  const [ideas, setIdeas] = useState(null);
  useEffect(() => { let a = true; loadAllIdeas().then((x) => a && setIdeas(x)); return () => { a = false; }; }, []);
  const first = (n) => String(n || "").trim().toLowerCase().split(" ")[0];
  const mineList = (ideas || []).filter((x) => x.authorId === viewUser.id || (x.by && first(x.by) === first(viewUser.name)));
  const compName = (id) => (companies.find((c) => c.id === id) || {}).name || "";
  const IdeaRow = ({ x, showBy }) => (
    <div className="border-l-2 border-purple-300 pl-3 py-1.5">
      <p className="text-sm text-slate-800">{showBy && <Chip color="purple" className="mr-1.5">{x.by || "?"}</Chip>}{x.idea} {x.value && <span className="font-mono text-xs text-purple-600">· {x.value}/5</span>}</p>
      <p className="text-xs text-slate-400 mt-0.5">{[x.why, compName(x.companyId), fmtDate(x.date)].filter(Boolean).join(" · ")}</p>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle><span className="flex items-center gap-2"><Lightbulb size={15} className="text-purple-600" /> {viewUser.name}</span></SectionTitle>
        {ideas === null ? <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p>
          : mineList.length === 0 ? (
            <div className="text-center py-8">
              <Lightbulb size={28} className="mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-700">No ideas credited yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">Ideas are credited when a client conversation is written up with AI in a company's Client Comms tab — and only when the suggestion actually changed the approach, saved time or money, caught a risk, or lifted quality.</p>
            </div>
          ) : <div className="space-y-1">{mineList.map((x) => <IdeaRow key={x.id} x={x} />)}</div>}
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle>Across the team</SectionTitle>
        {ideas === null ? null
          : ideas.length === 0 ? <p className="text-sm text-slate-400">Nothing written up yet.</p>
          : <div className="space-y-1">{ideas.slice(0, 20).map((x) => <IdeaRow key={x.id} x={x} showBy />)}</div>}
      </div>
    </div>
  );
}

function last7Days() {
  return [...Array(7)].map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400000);
    return { date: localISO(d), dow: d.getDay(), label: d.toLocaleDateString("en-IN", { weekday: "short" }), dnum: d.getDate() };
  });
}

function WorklogTab({ me, viewUser, data, saveWorklogs }) {
  const { users, worklogs } = data;
  const days = last7Days();
  const today = todayStr();
  const existing = worklogs.find((w) => w.userId === me.id && w.date === today);
  // The work update is now a single open-ended doc, stored in `progress`
  // (older logs with structured fields still read fine).
  const [doc, setDoc] = useState(() => (existing ? existing.progress || "" : ""));
  const [saved, setSaved] = useState(false);
  const [viewLog, setViewLog] = useState(null);
  // EVERY person writes the day — admins included. Viewing someone else's
  // page hides the editor, nothing else does.
  const isSelf = viewUser.id === me.id;
  const team = teamOf(me, users);

  const [scoring, setScoring] = useState(false);
  const submit = async () => {
    if (!String(doc || "").trim() || scoring) return;
    setScoring(true);
    // The PMS pattern: submitting runs the AI against your KPI targets and
    // stores the score + feedback with the day. Scoring failure never blocks
    // the log — the entry saves either way.
    let score = null, feedback = "";
    try {
      const t = data.kpis[me.id] || {};
      const sys = [
        "You score a salesperson's daily work update against their KPI targets, 1-10, like a fair but demanding sales head.",
        "THEIR MONTHLY KPI TARGETS: " + JSON.stringify(t),
        "Reward concrete movement (calls made, meetings held, RFQs advanced, blockers cleared, honest lessons). Punish vagueness and activity theatre.",
        "Reply ONLY: SCORE_JSON {\"score\":1-10,\"feedback\":\"two blunt sentences: what aligned with the KPI, what to do differently tomorrow\"}",
      ].join("\n");
      const reply = await askClaude(sys, [{ role: "user", content: doc.trim() }]);
      const v = extractMarkedJSON(reply, "SCORE_JSON");
      if (v && v.score) { score = Number(v.score); feedback = v.feedback || ""; }
    } catch (e) { /* save unscored */ }
    const entry = { id: existing ? existing.id : uid(), userId: me.id, date: today, progress: doc.trim(), score, feedback };
    const next = worklogs.some((w) => w.id === entry.id) ? worklogs.map((w) => (w.id === entry.id ? entry : w)) : [entry, ...worklogs];
    saveWorklogs(next); setScoring(false); setSaved(true); setTimeout(() => setSaved(false), 2500);
  };

  const DOC_PROMPTS = "Open-ended — write the day like a doc.\n\n· What moved forward today…\n· What I learned…\n· Which decisions went wrong, and why…\n· Blockers and what's next…\n\nThis is the mistake & learning vault — the more honest it is, the more it teaches.";

  const cellFor = (userId, d) => {
    const log = worklogs.find((w) => w.userId === userId && w.date === d.date);
    if (d.dow === 0) return { state: "off" };
    if (log) return { state: "ok", log };
    if (d.date === today) return { state: "due" };
    return { state: "miss" };
  };

  return (
    <div>
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">{viewUser.id === me.id ? "Your" : viewUser.name + "'s"} last 7 days — a red X is a missed day, on record</p>
        <div className="flex gap-2 flex-wrap">
          {days.map((d) => {
            const c = cellFor(viewUser.id, d);
            return (
              <button key={d.date} onClick={() => c.log && setViewLog(c.log)} disabled={!c.log}
                className={cls("w-16 rounded-md border px-2 py-1.5 text-center", c.log && "hover:border-blue-500",
                  c.state === "ok" ? "bg-green-50 border-green-200" : c.state === "miss" ? "bg-red-50 border-red-300" : c.state === "due" ? "bg-amber-50 border-amber-300" : "bg-slate-50 border-slate-200")}>
                <span className="block text-xs text-slate-500">{d.label}</span>
                <span className="mt-0.5 flex justify-center">
                  {c.state === "ok" && <Check size={14} className="text-green-600" />}
                  {c.state === "miss" && <X size={14} className="text-red-600" />}
                  {c.state === "due" && <Clock size={14} className="text-amber-600" />}
                  {c.state === "off" && <span className="text-xs text-slate-300">off</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {isSelf && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-semibold text-slate-800 flex items-center gap-2"><FileText size={15} className="text-slate-400" /> Work update — {fmtDate(today)}</p>
            {existing ? <Chip color="green"><Check size={11} /> Logged, editable</Chip> : <Chip color="amber"><Clock size={11} /> Not logged yet</Chip>}
          </div>
          <TA value={doc} onChange={(e) => setDoc(e.target.value)} placeholder={DOC_PROMPTS} className="min-h-64 leading-relaxed" />
          <div className="flex items-center justify-between gap-2 mt-3">
            <p className="text-xs text-slate-400">The mistake &amp; learning vault — honest notes today save the deal tomorrow.</p>
            <span className="flex items-center gap-2">
              {saved && <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle2 size={13} /> Logged{existing && existing.score ? " · scored" : ""}</span>}
              <Btn kind="primary" disabled={!String(doc || "").trim() || scoring} onClick={submit}>
                {scoring ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {scoring ? "Scoring vs KPI…" : "Submit — AI scores it vs your KPI"}
              </Btn>
            </span>
          </div>
          {existing && existing.score != null && (
            <div className={cls("mt-3 rounded-lg border px-3 py-2 text-sm flex items-start gap-2",
              existing.score >= 7 ? "bg-green-50 border-green-200 text-green-800" : existing.score >= 4 ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-red-50 border-red-200 text-red-800")}>
              <Gauge size={15} className="mt-0.5 flex-none" />
              <span><b className="font-mono">{existing.score}/10</b> vs your KPI — {existing.feedback}</span>
            </div>
          )}
        </div>
      )}

      {team.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2 border-b border-slate-200"><span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Team sheet — click a green day to read the log</span></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-100">
                <th className="px-4 py-2 font-medium">Agent</th>
                {days.map((d) => <th key={d.date} className="px-2 py-2 font-mono font-medium text-center">{d.label} {d.dnum}</th>)}
              </tr></thead>
              <tbody>
                {team.map((u) => (
                  <tr key={u.id} className="border-b border-slate-50">
                    <td className="px-4 py-2"><span className="flex items-center gap-2"><Avatar name={u.name} size="sm" />{u.name}</span></td>
                    {days.map((d) => {
                      const c = cellFor(u.id, d);
                      return (
                        <td key={d.date} className="px-2 py-2 text-center">
                          <button onClick={() => c.log && setViewLog(c.log)} disabled={!c.log}
                            className={cls("inline-flex items-center justify-center w-7 h-7 rounded", c.log && "hover:ring-2 hover:ring-blue-400",
                              c.state === "ok" ? "bg-green-100" : c.state === "miss" ? "bg-red-100" : c.state === "due" ? "bg-amber-100" : "bg-slate-100")}>
                            {c.state === "ok" && <Check size={13} className="text-green-700" />}
                            {c.state === "miss" && <X size={13} className="text-red-600" />}
                            {c.state === "due" && <Clock size={13} className="text-amber-600" />}
                            {c.state === "off" && <span className="text-slate-300 text-xs">·</span>}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewLog && (
        <Modal wide title={"Work update — " + ((users.find((u) => u.id === viewLog.userId) || {}).name || "") + " · " + fmtDate(viewLog.date)} onClose={() => setViewLog(null)}>
          <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">{viewLog.progress || "—"}</p>
          {/* Legacy structured fields, shown only if an older log has them. */}
          {(viewLog.companiesWorked || viewLog.calls || viewLog.meetings || viewLog.blockers || viewLog.next) && (
            <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-sm">
              {viewLog.companiesWorked && <p><span className="text-slate-400">Companies:</span> {viewLog.companiesWorked}</p>}
              {(viewLog.calls || viewLog.meetings) ? <p><span className="text-slate-400">Calls:</span> <span className="font-mono">{viewLog.calls || 0}</span> · <span className="text-slate-400">Meetings:</span> <span className="font-mono">{viewLog.meetings || 0}</span></p> : null}
              {viewLog.blockers && <p><span className="text-slate-400">Blockers:</span> {viewLog.blockers}</p>}
              {viewLog.next && <p><span className="text-slate-400">Next:</span> {viewLog.next}</p>}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

/* ============================================================
   PRODUCT / SERVICE — KNOWLEDGE CHAT + TEMPLATES
   ============================================================ */

const TEMPLATE_TYPES = ["Intro email", "WhatsApp follow-up", "Capability one-pager", "Quote cover note"];

function KnowledgeView({ me, data, saveKnowledge }) {
  const { companies, knowledge } = data;
  const canManage = me.role === "admin" || me.role === "dept_head";
  const canSee = (k) => k.access === "all" || (k.access === "leadership" && (me.role === "admin" || me.role === "dept_head")) || (k.access === "admin" && me.role === "admin");
  const accessible = knowledge.filter(canSee);

  const [editing, setEditing] = useState(null); // entry | "new"
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [tpl, setTpl] = useState(null); // {type, text}
  const [tplBusy, setTplBusy] = useState("");
  const [stage, setStage] = useState("");
  const bodyRef = useRef(null);
  const speech = useSpeech((t) => setInput((p) => (p ? p + " " : "") + t));

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, busy]);

  /* THREE SOURCES, IN ORDER OF AUTHORITY.

     1. Curated entries — a human wrote them for this purpose. If one covers
        the question it IS the answer, and it outranks anything crawled.
     2. Drive passages — real text the crawler read. Quotable, must be cited
        by filename so the reader can check it.
     3. Files matched by name only — a .pptx or PDF nobody can read. These
        answer "which file is it", never "what does it say".

     The separation is the point. An answer that quotes a deck it never
     opened is worse than no answer, because the agent repeats it to a
     client. The prompt says so in those terms rather than hoping. */
  const buildSystem = (brain) => {
    const kb = accessible.map((k) => "### " + k.title + "\n" + String(k.content || "").slice(0, 4000)).join("\n\n").slice(0, 15000);
    const comp = companies.find((c) => c.id === companyId);
    const ctx = brain ? brainContext(brain) : "";
    return [
      "You are the Elecbits sales brain: product, capability and commercial knowledge for the sales team. Today: " + todayStr() + ".",
      "SOURCES, IN ORDER OF AUTHORITY. 1) CURATED ENTRIES — written by hand for this purpose; where one covers the question, it is the answer and overrides everything else. 2) DRIVE PASSAGES — real text read out of the company Drive; quotable, but always name the file. 3) FILES MATCHED BY NAME — the contents were NOT read.",
      "NEVER state or imply what is inside a file listed as name-only. Say \"this looks like the right file\" and hand over the link. Inventing a figure from a filename is the one failure that reaches a client.",
      "If two sources disagree, say so and name both. Never average two numbers into one you have not seen.",
      "If nothing here answers it, say plainly what is missing and where it should live — a curated entry, or a document in Drive. Do not guess at specs, prices, lead times or terms.",
      "Be tight and practical: short paragraphs or bullets. The reader is usually mid-conversation with a client.",
      comp ? "The agent is preparing for this client — tailor the framing, but the facts still come only from the sources: " + JSON.stringify({ name: comp.name, industry: comp.industry, city: comp.city, whatTheyDo: comp.whatTheyDo, potential: comp.potential }) : "",
      "CURATED ENTRIES:\n" + (kb || "(none yet)"),
      ctx || "DRIVE: nothing in the indexed Drive matched this question.",
      "You can also look around the Drive yourself when the search above missed — folder and file names, not contents.",
      DRIVE_TOOL_PROMPT,
    ].filter(Boolean).join("\n\n");
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput(""); setErr("");
    const next = [...msgs, { role: "user", content: text }];
    setMsgs(next); setBusy(true); setStage("searching the Drive…");
    try {
      /* Retrieve, then answer. The search is scoped server-side to what
         this person's role may see — finance, commercial and HR folders
         are simply not in the results, so there is nothing for the model
         to leak. The filter is not a prompt instruction. */
      const brain = await searchBrain(text, 6);
      setStage("writing the answer…");
      const { reply, notes } = await askWithDrive(buildSystem(brain),
        next.map((m) => ({ role: m.role, content: m.content })));
      /* Sources are rendered from the RETRIEVED data, as real anchors —
         never parsed out of the model's prose. A link the model typed is a
         link the model can invent. */
      setMsgs([...next, {
        role: "assistant",
        content: stripToolLines(reply) + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : ""),
        sources: [...brain.hits, ...brain.files],
      }]);
    } catch (e) { setErr("AI call failed — try again."); setInput(text); setMsgs(msgs); }
    setBusy(false); setStage("");
  };

  const templatise = async (type) => {
    const lastA = [...msgs].reverse().find((m) => m.role === "assistant");
    const lastQ = [...msgs].reverse().find((m) => m.role === "user");
    if (!lastA) return;
    setTplBusy(type);
    try {
      const comp = companies.find((c) => c.id === companyId);
      const sys = "You write client-ready sales collateral for Elecbits, an Indian electronics ODM/EMS company. Output plain text only — ready to paste and send. No markdown symbols, no commentary, no labels except 'Subject:' when writing an email. Confident, concise Indian business English.";
      const usr = "Turn this Q&A into a " + type + (comp ? " addressed to " + comp.name + " (" + (comp.industry || "client") + ", contact: " + (comp.contactPerson || "the client") + ")" : "") + ".\n\nQuestion: " + (lastQ ? lastQ.content : "") + "\n\nAnswer to base it on:\n" + lastA.content;
      const out = await askClaude(sys, [{ role: "user", content: usr }]);
      setTpl({ type, text: out });
    } catch (e) { setErr("Template generation failed — try again."); }
    setTplBusy("");
  };

  const upsertEntry = (k) => {
    const exists = knowledge.some((x) => x.id === k.id);
    saveKnowledge(exists ? knowledge.map((x) => (x.id === k.id ? k : x)) : [k, ...knowledge]);
    setEditing(null);
  };

  return (
    <div className="max-w-6xl mx-auto grid lg:grid-cols-5 gap-4 items-start">
      <div className="lg:col-span-2">
        <SectionTitle right={canManage ? <Btn size="sm" kind="primary" onClick={() => setEditing("new")}><Plus size={13} /> Add entry</Btn> : null}>
          Knowledge base
        </SectionTitle>
        {accessible.length === 0 ? (
          <Empty icon={BookOpen} title="No curated entries yet" sub="The chat still answers from the Drive — but an entry written by hand outranks anything crawled, so this is where MOQ, payment terms and discount authority belong." action={canManage ? <Btn kind="primary" onClick={() => setEditing("new")}><Plus size={14} /> Add entry</Btn> : null} />
        ) : (
          <div className="space-y-2">
            {accessible.map((k) => (
              <div key={k.id} className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-sm text-slate-900">{k.title}</p>
                  <div className="flex items-center gap-1.5 flex-none">
                    <Chip color={k.access === "all" ? "green" : k.access === "leadership" ? "blue" : "slate"}>{k.access === "all" ? "Everyone" : k.access === "leadership" ? "Leadership" : "Admin only"}</Chip>
                    {canManage && <>
                      <button onClick={() => setEditing(k)} className="text-slate-400 hover:text-slate-700"><Pencil size={13} /></button>
                      <button onClick={() => saveKnowledge(knowledge.filter((x) => x.id !== k.id))} className="text-slate-400 hover:text-red-600"><Trash2 size={13} /></button>
                    </>}
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-1 line-clamp-3">{k.content}</p>
                <p className="font-mono text-xs text-slate-300 mt-1.5">updated {fmtDate(k.updatedAt)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-3">
        <SectionTitle right={
          <Sel value={companyId} onChange={(e) => setCompanyId(e.target.value)} className="w-52">
            <option value="">Context: none</option>
            {companies.map((c) => <option key={c.id} value={c.id}>For: {c.name}</option>)}
          </Sel>
        }>Ask the company brain</SectionTitle>
        <div className="bg-white border border-slate-200 rounded-xl flex flex-col">
          <div ref={bodyRef} className="h-96 overflow-y-auto p-3 space-y-3">
            {msgs.length === 0 && (
              <div className="text-sm text-slate-400 p-4">
                <p className="font-medium text-slate-500 mb-2">Ask anything the company should know:</p>
                <ul className="space-y-1 list-disc pl-4">
                  <li>"What's our MOQ for consumer devices?"</li>
                  <li>"Send me the ODM capability deck"</li>
                  <li>"What's our standard PCBA turnaround?"</li>
                  <li>"How do I pitch ESL to a 40-store retail chain?"</li>
                </ul>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={cls("flex flex-col", m.role === "user" ? "items-end" : "items-start")}>
                <div className={cls("max-w-lg rounded-lg px-3 py-2 text-sm whitespace-pre-wrap", m.role === "user" ? "bg-blue-600 text-white" : "bg-slate-50 border border-slate-200 text-slate-800")}>{m.content}</div>
                {/* SOURCES, rendered from what was retrieved — not from the
                    model's prose. A link the model wrote is a link it could
                    have invented; these are the real files the answer was
                    built from, and the ones it was only shown the names of
                    are labelled as such so nobody forwards a deck believing
                    the assistant read it. */}
                {m.role === "assistant" && (m.sources || []).length > 0 && (
                  <div className="max-w-lg mt-1.5 border-l-2 border-slate-200 pl-2.5 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">From the Drive</p>
                    {m.sources.map((s) => (
                      <a key={s.fileId} href={s.link} target="_blank" rel="noreferrer"
                        className="block text-[11.5px] text-blue-600 hover:underline leading-snug">
                        {s.fileName}
                        {s.folder && <span className="text-slate-400"> · {s.folder}</span>}
                        {s.kind === "file" && <span className="text-amber-600" title="A PowerPoint, PDF or image — the file was found by name; nothing inside it has been read"> · name only</span>}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="flex items-center gap-2 text-xs text-slate-400 font-mono"><Loader2 size={13} className="animate-spin" /> {stage || "thinking…"}</div>}
            {err && <p className="text-xs text-red-600 flex items-center gap-1.5"><AlertCircle size={13} /> {err}</p>}
            {msgs.some((m) => m.role === "assistant") && !busy && (
              <div className="flex flex-wrap gap-1.5 pt-1 items-center">
                <span className="text-xs text-slate-400 flex items-center gap-1"><Sparkles size={12} className="text-blue-600" /> Templatise last answer:</span>
                {TEMPLATE_TYPES.map((t) => (
                  <Btn key={t} size="sm" kind="subtle" disabled={!!tplBusy} onClick={() => templatise(t)}>
                    {tplBusy === t ? <Loader2 size={12} className="animate-spin" /> : null} {t}
                  </Btn>
                ))}
              </div>
            )}
          </div>
          <div className="border-t border-slate-200 p-3 flex gap-2 items-end">
            <TA value={input} onChange={(e) => setInput(e.target.value)} placeholder={speech.on ? "Listening…" : "Ask about products, pricing rules, capabilities…"}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} className="flex-1 min-h-10" />
            {speech.supported && <Btn kind={speech.on ? "danger" : "ghost"} onClick={speech.toggle}>{speech.on ? <MicOff size={15} /> : <Mic size={15} />}</Btn>}
            <Btn kind="primary" disabled={busy || !input.trim()} onClick={send}><Send size={15} /></Btn>
          </div>
        </div>
      </div>

      {editing && <KnowledgeModal entry={editing === "new" ? null : editing} me={me} onClose={() => setEditing(null)} onSave={upsertEntry} />}
      {tpl && <TemplateModal tpl={tpl} onClose={() => setTpl(null)} />}
    </div>
  );
}

function KnowledgeModal({ entry, me, onClose, onSave }) {
  const [f, setF] = useState(() => entry || { id: uid(), title: "", content: "", access: "all", createdBy: me.id });
  return (
    <Modal wide title={entry ? "Edit entry" : "Add knowledge entry"} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={!f.title.trim() || !f.content.trim()} onClick={() => onSave({ ...f, updatedAt: nowTS() })}><Check size={15} /> Save entry</Btn></>}>
      <div className="space-y-3">
        <Field label="Title" req><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. ESL pricing structure" /></Field>
        <Field label="Content" req hint="Paste specs, pitch angles, pricing rules, FAQs. The chat can only answer from what you put here.">
          <TA value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} className="min-h-48" />
        </Field>
        <Field label="Who can access this">
          <Sel value={f.access} onChange={(e) => setF({ ...f, access: e.target.value })}>
            <option value="all">Everyone</option>
            <option value="leadership">Leadership (dept heads + admin)</option>
            <option value="admin">Admin only</option>
          </Sel>
        </Field>
      </div>
    </Modal>
  );
}

function TemplateModal({ tpl, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(tpl.text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (e) {}
  };
  return (
    <Modal wide title={tpl.type + " — ready to send"} onClose={onClose}
      footer={<><Btn onClick={onClose}>Close</Btn><Btn kind="primary" onClick={copy}><Copy size={14} /> {copied ? "Copied" : "Copy text"}</Btn></>}>
      <TA readOnly value={tpl.text} className="min-h-64 font-mono text-xs" />
    </Modal>
  );
}

/* ============================================================
   EXPENSES
   ============================================================ */

function ExpensesView({ me, data, saveExpenses }) {
  const { users, companies, expenses } = data;
  const [creating, setCreating] = useState(false);
  const [notes, setNotes] = useState({});
  const isApprover = me.role === "admin" || me.role === "finance";
  const mine = expenses.filter((e) => e.userId === me.id);
  const pendingQueue = expenses.filter((e) => e.status === "pending" && e.userId !== me.id);
  const decided = expenses.filter((e) => e.status !== "pending");

  const decide = (e, status) => {
    saveExpenses(expenses.map((x) => x.id === e.id ? { ...x, status, decidedBy: me.id, decidedAt: nowTS(), decisionNote: (notes[e.id] || "").trim() } : x));
  };

  const StatusChip = ({ s }) => s === "approved" ? <Chip color="green"><CheckCircle2 size={11} /> Approved</Chip>
    : s === "rejected" ? <Chip color="red"><XCircle size={11} /> Rejected</Chip>
    : <Chip color="amber"><Clock size={11} /> Pending</Chip>;

  /* Called as a function below, not mounted as <ExpCard/>. It is declared
     inside a render, so as a component its TYPE changes every keystroke and
     React remounts it — which drops focus from the approver's note field
     after each letter. It holds no hooks, so calling it inlines the JSX
     into this render and the input keeps focus. (Same defect the comms
     approval sheet had.) */
  const ExpCard = ({ e, actions, key: _k }) => {
    const u = users.find((x) => x.id === e.userId);
    const c = companies.find((x) => x.id === e.companyId);
    const d = users.find((x) => x.id === e.decidedBy);
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium text-sm text-slate-900">{e.purpose}</p>
            <p className="text-xs text-slate-500 mt-0.5">{u ? u.name : "?"}{c ? " · " + c.name : ""} · {e.city} · {fmtDate(e.from)} → {fmtDate(e.to)} · {e.mode}</p>
            {e.notes && <p className="text-xs text-slate-400 mt-1">{e.notes}</p>}
            {e.status !== "pending" && <p className="text-xs text-slate-500 mt-1.5">{e.status === "approved" ? "Approved" : "Rejected"} by {d ? d.name : "?"}{e.decisionNote ? " — " + e.decisionNote : ""}</p>}
          </div>
          <div className="text-right flex-none">
            <p className="font-mono tabular-nums text-lg text-slate-900">{fmtINR(e.estimate)}</p>
            <div className="mt-1"><StatusChip s={e.status} /></div>
          </div>
        </div>
        {actions && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
            <Input placeholder="Note (optional): budget line, conditions…" value={notes[e.id] || ""} onChange={(ev) => setNotes({ ...notes, [e.id]: ev.target.value })} className="flex-1 min-w-40" />
            <Btn kind="success" size="sm" onClick={() => decide(e, "approved")}><Check size={13} /> Approve</Btn>
            <Btn kind="danger" size="sm" onClick={() => decide(e, "rejected")}><X size={13} /> Reject</Btn>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-auto">Expenses</h1>
        <Btn kind="primary" onClick={() => setCreating(true)}><Plus size={15} /> New travel request</Btn>
      </div>

      {isApprover && (
        <div className="mb-6">
          <SectionTitle>Approval queue</SectionTitle>
          {pendingQueue.length === 0 ? <p className="text-sm text-slate-400 bg-white border border-slate-200 rounded-xl p-4">Queue is clear.</p>
            : <div className="space-y-2">{pendingQueue.map((e) => <React.Fragment key={e.id}>{ExpCard({ e, actions: true })}</React.Fragment>)}</div>}
        </div>
      )}

      <SectionTitle>My requests</SectionTitle>
      {mine.length === 0 ? (
        <Empty icon={Receipt} title="No requests yet" sub="Travelling to meet a client? Raise it here — admin or finance approves before you book." action={<Btn kind="primary" onClick={() => setCreating(true)}><Plus size={14} /> New travel request</Btn>} />
      ) : <div className="space-y-2">{mine.map((e) => <React.Fragment key={e.id}>{ExpCard({ e })}</React.Fragment>)}</div>}

      {isApprover && decided.length > 0 && (
        <div className="mt-6">
          <SectionTitle>Decision history</SectionTitle>
          <div className="space-y-2">{decided.slice(0, 20).map((e) => <React.Fragment key={e.id}>{ExpCard({ e })}</React.Fragment>)}</div>
        </div>
      )}

      {creating && <ExpenseModal me={me} data={data} onClose={() => setCreating(false)}
        onSave={(f) => { saveExpenses([{ ...f, id: uid(), userId: me.id, status: "pending", createdAt: nowTS(), decidedBy: null, decisionNote: "" }, ...expenses]); setCreating(false); }} />}
    </div>
  );
}

function ExpenseModal({ me, data, onClose, onSave }) {
  const { companies } = data;
  const [f, setF] = useState({ purpose: "", companyId: "", city: "", from: todayStr(), to: todayStr(), mode: "Cab", estimate: "", notes: "" });
  const ok = f.purpose.trim() && f.city.trim() && Number(f.estimate) > 0;
  return (
    <Modal title="New travel request" onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={!ok} onClick={() => onSave({ ...f, estimate: Number(f.estimate) })}><Check size={15} /> Submit for approval</Btn></>}>
      <div className="space-y-3">
        <Field label="Purpose" req><Input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="e.g. ESL demo at client HQ" /></Field>
        <Field label="Linked company">
          <Sel value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value })}>
            <option value="">— none —</option>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Sel>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City" req><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          <Field label="Mode">
            <Sel value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>
              {["Cab", "Train", "Flight", "Bus", "Own vehicle", "Other"].map((m) => <option key={m}>{m}</option>)}
            </Sel>
          </Field>
          <Field label="From"><Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
        </div>
        <Field label="Estimated cost (₹)" req><Input type="number" value={f.estimate} onChange={(e) => setF({ ...f, estimate: e.target.value })} /></Field>
        <Field label="Notes"><TA value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="What you're carrying, who you're meeting…" /></Field>
      </div>
    </Modal>
  );
}

/* ============================================================
   DAILY SCRUM — write it as it comes → AI-organised tasks
   ============================================================ */

/* An if/else contingency, shown as a branch rather than a sentence. Ported
   from the PMS: the point is that a reader can see at a glance that this task
   has a fork in it, and how long they have before the fork matters. */
function ConditionRail({ conditions }) {
  if (!conditions || !conditions.length) return null;
  return (
    <div className="flex flex-col gap-1.5 mt-2">
      {conditions.map((c, i) => (
        <div key={i} className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-xs">
          <div className="flex items-start gap-1.5 flex-wrap">
            <Chip color="amber"><GitBranch size={10} /> IF</Chip>
            <span className="text-slate-700 flex-1 min-w-[140px]">{c.if}</span>
          </div>
          <div className="flex items-start gap-1.5 flex-wrap mt-1">
            <Chip color="blue"><ArrowRight size={10} /> THEN</Chip>
            <span className="text-slate-700 flex-1 min-w-[140px]">{c.then}</span>
            {c.timeboxMinutes ? <Chip color="purple"><Clock size={10} /> {c.timeboxMinutes}m</Chip> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── The stand-up that nobody had to type ──────────────────────────────────
   Fireflies sits in the call and writes down what was said. This panel brings
   that in: the day's meetings are listed, and picking one APPENDS its
   transcript to the box.

   Appending, never replacing, is the whole design. A stand-up is usually a
   call plus a few things somebody typed afterwards, and silently eating what
   is already in the box would be the worst possible behaviour here — the
   previous version auto-picked one meeting and overwrote whatever was there. */
/* ── Start the call from here ──────────────────────────────────────────────
   The event is created on the CALLER'S own Google Calendar, so it lands in
   their diary and the invitees see who called it. Ticking the notetaker is
   what makes the transcript come back on its own — which is the whole loop:
   schedule here, talk there, read it in the scrum tomorrow morning.

   Hidden entirely when /api/meet is not configured: an inert button that
   always errors is worse than no button. */
/* ── A feature that exists but is switched off ─────────────────────────────
   Hiding an unconfigured control makes "not set up" and "not built" look
   identical, and the only way to tell them apart is to read the source. So the
   control stays on the page, greyed, wearing its own reason and the fix.

   The rule: never render nothing. Either the working control, or this. */
function OffNotice({ icon: Ic, title, why, fix }) {
  return (
    <div className="border border-dashed border-slate-300 rounded-lg px-3 py-2.5 bg-slate-50/60">
      <div className="flex items-center gap-2 flex-wrap">
        {Ic ? <Ic size={13} className="text-slate-400 flex-none" /> : null}
        <span className="text-[12.5px] font-semibold text-slate-400">{title}</span>
        <Chip color="slate">not configured</Chip>
      </div>
      {why && <p className="text-[11px] text-slate-500 mt-1">{why}</p>}
      {fix && <p className="text-[11px] text-slate-400 mt-0.5">{fix}</p>}
    </div>
  );
}

function ScheduleMeet({ date, users, present, onScheduled }) {
  // Typed: the inferred {connected:boolean} has no notetaker field, and the
  // guest-list line below reads it.
  const [cfg, setCfg] = useState<meet.MeetStatus>({ connected: false });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [title, setTitle] = useState("Eb — Daily scrum");
  const [start, setStart] = useState("09:30");
  const [end, setEnd] = useState("10:00");
  const [record, setRecord] = useState(true);

  useEffect(() => { meet.status().then(setCfg).catch(() => {}); }, []);

  if (!cfg.connected) {
    return (
      <OffNotice icon={Video} title="Start a Google Meet"
        why={cfg.reason ? "The scheduler is not connected — " + cfg.reason + "." : "The scheduler is not connected."}
        fix="This uses the PMS's deployed meet function on the shared Supabase project — Sales holds no Google keys for it. If it is failing, check that function's secrets and its Calendar delegation, not Vercel." />
    );
  }

  const invitees = users.filter((u) => u.active !== false && present[u.id] && u.email).map((u) => u.email);

  const go = async () => {
    setBusy(true); setErr("");
    const r = await meet.create({
      date, startTime: start, endTime: end, title,
      attendees: invitees, recordWithFireflies: record,
    });
    if (r.error) { setErr(r.error); setBusy(false); return; }
    onScheduled(r);
    setOpen(false); setBusy(false);
  };

  return (
    <div className="mt-2">
      {!open ? (
        <Btn size="sm" onClick={() => setOpen(true)}><Video size={12} /> Start a Google Meet</Btn>
      ) : (
        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex flex-col gap-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meeting title" />
          <div className="flex flex-wrap items-center gap-2">
            <Input type="time" className="w-28 font-mono" value={start} onChange={(e) => setStart(e.target.value)} />
            <ArrowRight size={13} className="text-slate-300" />
            <Input type="time" className="w-28 font-mono" value={end} onChange={(e) => setEnd(e.target.value)} />
            <label className="flex items-center gap-1.5 text-xs text-slate-600 ml-1">
              <input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} />
              Invite the notetaker
            </label>
          </div>
          <p className="text-[11px] text-slate-400">
            {invitees.length
              ? invitees.length + " invitee" + (invitees.length === 1 ? "" : "s") + " — whoever is ticked as present above"
              : "Nobody is ticked as present, so nobody will be invited."}
            {record && cfg.notetaker ? " · plus " + cfg.notetaker : ""}
          </p>
          {err && <p className="text-[11px] text-red-600">{err}</p>}
          <div className="flex items-center gap-2">
            <Btn size="sm" kind="primary" disabled={busy} onClick={go}>
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Create the meeting
            </Btn>
            <Btn size="sm" kind="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Audio from a call the notetaker missed ────────────────────────────────
   A phone call, a laptop recording, a site visit on a handset. The file goes
   into a PRIVATE bucket; playing it back needs a signed link that expires, so
   a leaked path is not a leaked recording.

   Transcription is deliberately a separate, manual step — handing Fireflies a
   signed URL to a client call should be somebody's decision, not a side
   effect of dragging a file in. */
function UploadRecording({ date }) {
  const [on, setOn] = useState(null);          // null = not checked yet
  const [why, setWhy] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef(null);

  const refresh = React.useCallback(async (d) => {
    setItems(await recordings.list(d));
  }, []);

  useEffect(() => {
    let alive = true;
    recordings.available().then((r) => {
      if (!alive) return;
      setOn(r.ok); setWhy(r.reason);
      if (r.ok) refresh(date);
    });
    return () => { alive = false; };
  }, [date, refresh]);

  // null = the check has not answered yet; showing a notice then retracting it
  // would flicker. false = genuinely off, and that gets said out loud.
  if (on === null) return null;
  if (on === false) {
    return (
      <OffNotice icon={Mic} title="Upload a recording" why={why}
        fix="For a call the notetaker could not join — a phone call, a laptop recording, a site visit." />
    );
  }

  const pick = async (f) => {
    if (!f) return;
    setBusy(true); setErr("");
    const r = await recordings.upload(f, date);
    if (!r.ok) setErr(r.error || "Upload failed.");
    else await refresh(date);
    setBusy(false);
  };

  const play = async (path) => {
    const url = await recordings.signedUrl(path);
    if (url) window.open(url, "_blank");
    else setErr("Could not sign a link for that file.");
  };

  return (
    <div className="mt-2">
      <input ref={fileRef} type="file" hidden accept="audio/*,video/mp4,video/webm"
        onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex items-center gap-2 flex-wrap">
        <Btn size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Mic size={12} />} Upload a recording
        </Btn>
        <span className="text-[11px] text-slate-400">Private — playback is a signed link that expires.</span>
      </div>
      {err && <p className="text-[11px] text-red-600 mt-1">{err}</p>}
      {items.length > 0 && (
        <div className="flex flex-col gap-1 mt-2">
          {items.map((f) => (
            <div key={f.path} className="flex items-center gap-2 text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
              <span className="truncate flex-1 text-slate-700">{f.name}</span>
              <span className="text-slate-400 font-mono text-[11px] flex-none">{recordings.humanSize(f.size)}</span>
              <button onClick={() => play(f.path)} className="text-blue-600 hover:underline flex-none">play</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MeetingsPanel({ date, users, present, onUse, onScheduled, usedIds }) {
  const [ff, setFf] = useState<fireflies.FfStatus>({ on: false });
  const [items, setItems] = useState(null);   // null = not looked yet
  const [open, setOpen] = useState(false);    // ODM2's Show / Hide
  const [busy, setBusy] = useState(false);
  const [pulling, setPulling] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => { fireflies.status().then(setFf).catch(() => {}); }, []);
  // A new day is a new list — never show yesterday's meetings under today.
  useEffect(() => { setItems(null); setErr(""); }, [date]);

  const look = async () => {
    setBusy(true); setErr("");
    try {
      const { from, to } = fireflies.dayRange(date);
      const list = await fireflies.list(from, to);
      setItems(list);
      if (!list.length) setErr("Fireflies recorded nothing on " + fmtDate(date) + ".");
    } catch (e) { setErr("Could not reach Fireflies."); }
    setBusy(false);
  };

  const use = async (m) => {
    setPulling(m.id); setErr("");
    try {
      const t = await fireflies.transcript(m.id);
      if (t.error) { setErr("Fireflies: " + t.error); setPulling(""); return; }
      if (!String(t.text || "").trim()) { setErr("That meeting has no transcript text yet."); setPulling(""); return; }
      onUse(t.text, m, t.url || "");
    } catch (e) { setErr("Could not read that meeting."); }
    setPulling("");
  };

  /* The panel ALWAYS renders. Which half is switched on is a deployment
     detail, and a reader should be able to see that a feature exists and is
     merely off — not be left guessing whether it was ever built. */
  return (
    <div className="border border-slate-200 rounded-lg p-3 mb-3 bg-slate-50">
      <div className="flex items-center gap-2 flex-wrap">
        <Video size={14} className="text-blue-600" />
        <span className="text-[13px] font-semibold text-slate-700">Meeting transcripts</span>
        <span className="text-[11.5px] text-slate-500">Google Meet, captured by Fireflies</span>
        {usedIds.length > 0 && <Chip color="green">{usedIds.length} pulled in</Chip>}
        <div className="ml-auto flex items-center gap-2">
          {open && ff.on && (
            <Btn size="sm" kind="ghost" disabled={busy} onClick={look}>
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />} {busy ? "Looking…" : "Find meetings"}
            </Btn>
          )}
          <Btn size="sm" kind="ghost" onClick={() => setOpen((v) => !v)}>{open ? "Hide" : "Show"}</Btn>
        </div>
      </div>

      {open && (
      <div className="mt-3 flex flex-col gap-2">
      {/* Fireflies: the day's calls, or why there are none to show. */}
      {!ff.on && (
        <OffNotice icon={Sparkles} title="Find recorded meetings"
          why={ff.why ? "Fireflies is not connected — " + ff.why + "." : "Fireflies is not connected."}
          fix="Set FIREFLIES_API_KEY in Vercel. API access needs a paid Fireflies plan." />
      )}
      {ff.on && items !== null && items.length === 0 && !err && (
        <p className="text-[12.5px] text-slate-500">No meetings recorded on {fmtDate(date)}. Fireflies only sees calls it was invited to.</p>
      )}

      {ff.on && items !== null && items.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {items.map((m) => {
            const used = usedIds.includes(m.id);
            return (
              <div key={m.id} className="flex items-center gap-2 bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
                <span className="text-xs text-slate-700 truncate flex-1" title={m.title || "Untitled"}>{m.title || "Untitled call"}</span>
                {m.duration ? <span className="text-[11px] text-slate-400 font-mono flex-none">{Math.round(m.duration)}m</span> : null}
                <Btn size="sm" kind={used ? "ghost" : "primary"} disabled={!!pulling}
                  onClick={() => use(m)} title={used ? "Already added — this will append it again" : "Append this call's transcript"}>
                  {pulling === m.id ? <Loader2 size={11} className="animate-spin" /> : used ? <Check size={11} /> : <Plus size={11} />}
                  {used ? " added" : " use"}
                </Btn>
              </div>
            );
          })}
        </div>
      )}
      {err && <p className="text-[11px] text-amber-600">{err}</p>}
      {ff.on && <p className="text-[11px] text-slate-400">Picking a call adds it to the box below — it never replaces what is already there.</p>}

      {/* Start one, and hand over a recording of one that happened off the
          books. Each says so itself when its backend is not configured. */}
      <UploadRecording date={date} />
      <ScheduleMeet date={date} users={users} present={present} onScheduled={onScheduled} />
      </div>
      )}
    </div>
  );
}

function DailyScrumView({ me, data, saveScrums, saveTasks }) {
  // A scrum line becomes a real task: owner matched to the roster by name
  // (unmatched → the note's author), due = the scrum's date.
  const scrumToTasks = (s) => {
    const { users, tasks } = data;
    const fresh = (s.tasks || []).filter((t) => t.include !== false).map((t) => {
      // Preview edits win over name-matching: assigneeId/start/end may already
      // be set by the "AI organised" card before saving.
      const owner = (t.assigneeId && users.find((u) => u.id === t.assigneeId))
        || users.find((u) => t.owner && u.name.toLowerCase().startsWith(String(t.owner).trim().toLowerCase().split(" ")[0]));
      const win = t.start || t.end ? { start: t.start || "", end: t.end || "" } : parseWin(t.window);
      return {
        id: uid(), companyId: t.companyId || "",
        /* THE BUG THIS LINE WAS. It read `dealId: ""`, unconditionally, so
           every task a scrum ever raised was company-level — even when the
           note said "for the HMI project with Schneider Electric" and the
           preview had the project on screen. On a client with one live
           project the lone-deal fallback hid it; on a client with several,
           belongsToDeal matches none of them and the task appears in no
           deal room at all. The work was filed where nobody looks. */
        dealId: t.dealId || soleDealId(t.companyId, data.deals),
        assignee: owner ? owner.id : s.userId, author: me.id,
        title: t.task,
        details: "",
        // The day the work is FOR, not the day the note was written. This is
        // the whole point of resolving "tomorrow" in the organiser.
        due: t.date || s.date || todayStr(),
        windowStart: win.start, windowEnd: win.end,
        steps: Array.isArray(t.steps) ? t.steps : [],
        conditions: Array.isArray(t.conditions) ? t.conditions : [],
        work: {}, ai: {}, escalated: false, branchedFrom: "",
        status: "open", source: s.source === "transcript" ? "transcript" : "scrum",
        scrumNoteId: s.id, createdAt: nowTS(),
      };
    });
    if (fresh.length) saveTasks([...fresh, ...tasks]);
    return fresh.length;
  };
  return <DailyScrumInner me={me} data={data} saveScrums={saveScrums} scrumToTasks={scrumToTasks} />;
}

/* THE PREVIEW IS NOT A SAVE — and losing it used to cost the whole note.

   `organise()` writes nothing. It calls the model, builds a preview, and
   the note exists only once somebody presses Save. Meanwhile the box was
   emptied the instant the AI answered, and `<main>` is keyed on the tab,
   so this whole view remounts when you leave it. Organise the scrum,
   glance at Pipeline, come back: the typing and the AI's work are both
   gone and nothing was ever stored. That is how minutes disappear.

   So the draft outlives the mount. localStorage, because it is one
   person's unsaved work on one browser and belongs nowhere else; read and
   written inside try/catch because a private window throws on access
   rather than returning null. */
const SCRUM_DRAFT_KEY = "sales:scrum-draft";
const readScrumDraft = () => {
  try { return JSON.parse(localStorage.getItem(SCRUM_DRAFT_KEY) || "null") || {}; } catch (e) { return {}; }
};

function DailyScrumInner({ me, data, saveScrums, scrumToTasks }) {
  const { users, scrums } = data;
  const [date, setDate] = useState(todayStr());
  const [raw, setRaw] = useState(() => readScrumDraft().raw || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // AI-organised note awaiting review — restored if one was left behind.
  const [pending, setPending] = useState(() => readScrumDraft().pending || null);
  const [mode, setMode] = useState("write");    // write | transcript
  const [link, setLink] = useState(() => (scrums.find((s) => s.link) || {}).link || "");
  const [present, setPresent] = useState({});   // personId -> true
  const [guests, setGuests] = useState([]);
  const [guestName, setGuestName] = useState("");
  const [tr, setTr] = useState("");             // raw transcript
  const [trUrl, setTrUrl] = useState("");
  const trFileRef = useRef(null);
  // Which recorded calls fed this note, so the saved note can point back at
  // the transcripts it came from.
  const [fromMeetings, setFromMeetings] = useState([]);

  /* A pulled call is APPENDED, never a replacement — a stand-up is often a
     call plus a few things somebody typed, and silently eating what was
     already in the box would be the worst possible behaviour here. */
  const useMeeting = useCallback((text, meeting, url) => {
    if (!String(text || "").trim()) return;
    setTr((d) => (d.trim() ? d.trim() + "\n\n" + text : text));
    if (url) setTrUrl((u) => u || url);
    if (meeting?.id) setFromMeetings((m) => (m.includes(meeting.id) ? m : [...m, meeting.id]));
    setMode("transcript");
    setErr("");
  }, []);
  const norm = useMemo(() => normaliseTranscript(tr), [tr]);
  const attendanceObj = () => ({
    present: Object.keys(present).filter((k) => present[k]),
    absent: users.filter((u) => u.active !== false && !present[u.id]).map((u) => u.id),
    guests, markedBy: me.id, markedAt: nowTS(),
  });
  // Keep the draft in step with the box and the preview. Removed outright
  // once there is nothing unsaved, so a stale draft cannot reappear days
  // later over an empty form.
  useEffect(() => {
    try {
      if (pending || raw.trim()) localStorage.setItem(SCRUM_DRAFT_KEY, JSON.stringify({ raw, pending }));
      else localStorage.removeItem(SCRUM_DRAFT_KEY);
    } catch (e) { /* private window or quota — the draft is a convenience, not the record */ }
  }, [raw, pending]);
  const clearDraft = () => { try { localStorage.removeItem(SCRUM_DRAFT_KEY); } catch (e) {} };

  const setPendingTask = (i, patch) => setPending({ ...pending, tasks: pending.tasks.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const savePending = (withTasks) => {
    // Unticked rows never become tasks and are not kept on the note — the
    // preview is the last place to say "not that one".
    const kept = (pending.tasks || []).filter((t) => t.include !== false);
    // "Note 1, Note 2…" within the day, so a note has a human reference that
    // survives being one of six written that morning.
    const sameDay = scrums.filter((x) => x.date === pending.date);
    const note = { ...pending, tasks: kept, noteNo: sameDay.length + 1, time: nowHM() };
    note.tasked = withTasks ? scrumToTasks(note) > 0 : false;
    saveScrums([note, ...scrums]);
    // Now, and only now, is it safe to empty the box: the note is in the
    // list and on its way to the database.
    setPending(null); setRaw(""); setFromMeetings([]); setTr(""); setTrUrl(""); clearDraft();
  };
  const speech = useSpeech((t) => setRaw((p) => (p ? p + " " : "") + t));

  const scopeIds = me.role === "admin" ? users.map((u) => u.id)
    : me.role === "dept_head" ? [me.id, ...teamOf(me, users).map((u) => u.id)]
    : [me.id];
  const dayNotes = scrums
    .filter((s) => s.date === date && scopeIds.includes(s.userId))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const organise = async () => {
    const text = mode === "transcript" ? norm.text : raw.trim();
    if (!text || busy) return;
    setBusy(true); setErr("");
    const { users, companies } = data;
    const system = [
      "You organise a typed/spoken daily sales scrum at Elecbits into clear, assigned, time-boxed tasks. Extract EVERY actionable item — a scrum line with no task extracted is a failure.",
      "TEAM ROSTER (match owners to these people; default owner = the note's author): " + users.filter((u) => u.active !== false).map((u) => u.name).join(", "),
      "COMPANIES with their account owners (match any client mentioned, even loosely — 'Sunrise Company' means 'Sunrise Retail Tech'): " + companies.map((c) => { const o = users.find((u) => u.id === c.accountOwner); return c.name + (o ? " (owner: " + o.name + ")" : ""); }).join(", "),
      /* A client can have several live projects at once, and a task on the
         wrong one is as bad as a task on the wrong client. "for the HMI
         project with Schneider" names it outright — so ask for it. */
      "LIVE PROJECTS per client — when the note names one, put its exact product text in \"project\"; leave \"project\" empty only when the work genuinely spans the whole account:\n"
        + companies.map((c) => {
            const live = (data.deals || []).filter((x) => x.companyId === c.id && !x.lost && x.stage !== "po");
            return live.length ? "  " + c.name + ": " + live.map((x) => (dealProduct(x) || x.did)).join(" | ") : "";
          }).filter(Boolean).join("\n"),
      "ROLE REFERENCES: 'the account owner' / 'the owner' of a company means that company's owner from the list above — put their actual roster NAME in owner, never the phrase.",
      "TIME WINDOWS: normalise everything to 24h HH:MM. 'by 2pm' / 'before 2' → end 14:00 with empty start. '12 to 1pm' → 12:00–13:00. 'today' with no time → empty window.",
      "WHEN — resolve the day and put it in \"date\" as YYYY-MM-DD. 'today' or no day mentioned = " + date + "; 'tomorrow' = the day after " + date + "; a weekday name = the next such day on or after " + date + ". A note written today can raise work for tomorrow, and the task must land on the day the work is FOR — never on the day the note was written.",
      "STEPS — where the note spells out how something is to be done, break it into short imperative steps. Omit steps entirely for a one-action task; do not pad.",
      "CONDITIONS — capture every if/else contingency as a STRUCTURED row: what the condition is, what to do when it holds, and a timebox in minutes when one is stated ('in an hour' = 60, 'within 30 mins' = 30). Do not bury a contingency in the task text.",
      "Keep task text short and action-first ('Send Sunrise Retail the pilot quote'). Preserve IDs, part numbers and figures verbatim.",
      "Reply with ONLY one line: SCRUM_JSON {\"tasks\":[{\"owner\":\"roster name or empty\",\"task\":\"...\",\"company\":\"exact company name from the list or empty\",\"project\":\"exact project text from the list or empty\",\"date\":\"YYYY-MM-DD\",\"start\":\"HH:MM or empty\",\"end\":\"HH:MM or empty\",\"steps\":[\"\"],\"conditions\":[{\"if\":\"\",\"then\":\"\",\"timeboxMinutes\":60}]}],\"summary\":\"one-line summary\"}",
      "Valid JSON. No markdown.",
    ].join("\n");
    try {
      const isTr = mode === "transcript";
      const sys = isTr ? scrumTranscriptSystem(date, users, companies,
        Object.keys(present).filter((k) => present[k]).map((id) => (users.find((u) => u.id === id) || {}).name).filter(Boolean).join(", ")) : system;
      /* 4000 either way. The typed path had 1500, which is not enough: a
         rambling two-minute dictation yields several tasks, each carrying
         steps[] and conditions[], and the reply runs past the limit. It is
         then cut mid-JSON, JSON.parse throws, extractMarkedJSON returns
         null — and the preview below shows "AI organised" over an empty
         list, which reads exactly like "the AI found nothing in your note".
         The same truncation bug cost a client write-up earlier. */
      const reply = await askClaude(sys, [{ role: "user", content: text }], { maxTokens: 4000 });
      let parsed = extractMarkedJSON(reply, "SCRUM_JSON");

      /* ONE LEANER RETRY. Telling somebody to "try again" is useless advice
         when the failure is deterministic — the same note and the same
         prompt truncate at the same place every time. So the retry asks for
         a SMALLER answer: who, what, when, and nothing else. Dropping
         steps[] and conditions[] is most of the output on a note with
         several tasks, and a task without its sub-steps beats no task. */
      if (!parsed) {
        try {
          const lean = await askClaude(
            sys + "\n\nYOUR LAST REPLY COULD NOT BE PARSED — it was almost certainly too long."
              + " Answer again, MUCH shorter. Omit \"steps\" and \"conditions\" entirely."
              + " Keep every task, but one line each: owner, task, company, project, date.",
            [{ role: "user", content: text }], { maxTokens: 2000 });
          parsed = extractMarkedJSON(lean, "SCRUM_JSON");
        } catch (e2) { /* the banner below handles it */ }
      }

      /* UNREADABLE IS NOT EMPTY. A reply we could not parse and a note with
         genuinely no tasks in it are different events with different
         answers — retry one, save the other — and showing both as a blank
         preview makes the tool look broken in one case and silently lossy
         in the other. Carried onto the note so the banner can say which. */
      const unreadable = !parsed;
      const p = parsed || {};
      const note = {
        id: uid(), userId: me.id, date,
        raw: mode === "transcript" ? (p.summary || "Read from the call transcript.") : text,
        tasks: (Array.isArray(p.tasks) ? p.tasks : []).map((t) => {
          const owner = users.find((u) => t.owner && u.name.toLowerCase().startsWith(String(t.owner).trim().toLowerCase().split(" ")[0]));
          const comp = matchCompany(t.company, companies) || matchCompany(t.task, companies);
          /* WHICH PROJECT. What the model named, else what the task text
             says, else the client's only live one. Left empty when a
             multi-project client is genuinely ambiguous — the preview then
             asks rather than filing it somewhere plausible and wrong. */
          const dl = comp ? (matchDeal(t.project, data.deals, comp.id)
                          || matchDeal(t.task, data.deals, comp.id)) : null;
          // "the account owner" without a name resolves to the matched
          // company's owner — never to the note's author by accident.
          const compOwner = comp && !owner && /owner/i.test(String(t.owner || "") + " " + String(t.task || ""))
            ? users.find((u) => u.id === comp.accountOwner) : null;
          const win = t.start || t.end ? { start: t.start || "", end: t.end || "" } : parseWin(t.window);
          const assigneeId = owner ? owner.id : (compOwner ? compOwner.id : me.id);
          return {
            ...t, assigneeId, companyId: comp ? comp.id : "", dealId: dl ? dl.id : "",
            start: win.start, end: win.end,
            // Every row starts included and can be unticked. Deleting was the
            // only way to drop one before, which is destructive and has no undo.
            include: true,
            // The day the work is FOR. A note written today can raise work for
            // tomorrow; the model resolves it, and this is the floor when it
            // answers with something that is not a date.
            date: isoDay(t.date) || dayFor(String(t.task || ""), date) || date,
            steps: Array.isArray(t.steps) ? t.steps.filter(Boolean) : [],
            // Structured rows. A flat `condition` string from an older note
            // (or an older model reply) is lifted into the same shape so the
            // rail renders one thing, not two.
            conditions: Array.isArray(t.conditions) && t.conditions.length
              ? t.conditions.filter((c) => c && (c.if || c.then))
              : (t.condition ? [{ if: String(t.condition), then: "follow the contingency as written", timeboxMinutes: null }] : []),
            // Assigning work on an account to someone who does not own it is
            // usually a mis-read of "the account owner" — say so before saving.
            /* "Is this really who you meant?" — asked against the PROJECT
               when we know it, because that is who works it. Garvit being
               second on the HMI project makes him a perfectly ordinary
               person to give HMI work to, even though he does not own the
               Schneider account. Only fall back to the account owner when
               no project was resolved. */
            offAccount: dl
              ? !!(dealPeople(dl).length && !onDeal(dl, assigneeId))
              : !!(comp && comp.accountOwner && assigneeId !== comp.accountOwner),
          };
        }),
        summary: p.summary || "", createdAt: nowTS(),
        blockers: Array.isArray(p.blockers) ? p.blockers : [],
        decisions: Array.isArray(p.decisions) ? p.decisions : [],
        ignored: p.ignored || "",
        engine: unreadable ? "unreadable" : "ai",
        link, attendance: attendanceObj(),
        source: mode === "transcript" ? "transcript" : "typed",
        origin: fromMeetings.length ? "meeting" : "manual", meetingIds: fromMeetings,
        transcript: mode === "transcript" ? norm.text : "",
        transcriptUrl: mode === "transcript" ? trUrl : "",
      };
      /* The PMS preview: adjust assignee + time windows before anything
         saves. The box is deliberately NOT cleared here — nothing has been
         stored yet, and emptying it now is what turned a discarded preview
         into a lost scrum. savePending() clears it. */
      setPending(note);
    } catch (e) {
      // The AI is unreachable. The person has just typed the day's plan —
      // failing the save loses it. Parse it crudely instead, flag the preview
      // as an offline parse, and let them correct it.
      const fb = fallbackScrum(text, date, users, companies);
      setPending({
        id: uid(), userId: me.id, date, raw: text, engine: "offline",
        tasks: fb.tasks.map((t) => {
          const owner = users.find((u) => t.owner && u.name.toLowerCase().startsWith(String(t.owner).trim().toLowerCase().split(" ")[0]));
          const comp = matchCompany(t.company, companies) || matchCompany(t.task, companies);
          // No model to name the project, so the task text is all there is —
          // which still catches "the HMI project" and the lone-deal case.
          const dl = comp ? matchDeal(t.task, data.deals, comp.id) : null;
          const assigneeId = owner ? owner.id : me.id;
          return { ...t, assigneeId, companyId: comp ? comp.id : "", dealId: dl ? dl.id : "", include: true,
                   offAccount: dl
                     ? !!(dealPeople(dl).length && !onDeal(dl, assigneeId))
                     : !!(comp && comp.accountOwner && assigneeId !== comp.accountOwner) };
        }),
        summary: fb.summary, createdAt: nowTS(),
        blockers: [], decisions: [], ignored: "",
        link, attendance: attendanceObj(),
        source: mode === "transcript" ? "transcript" : "typed",
        origin: fromMeetings.length ? "meeting" : "manual", meetingIds: fromMeetings,
        transcript: mode === "transcript" ? norm.text : "",
        transcriptUrl: mode === "transcript" ? trUrl : "",
      });
      setErr("AI unreachable — this is an offline parse. Check every row before saving.");
      // Same reasoning as the success path, and more so: the AI just failed,
      // so what they typed is the only good copy of it.
    }
    setBusy(false);
  };

  const saveRawOnly = () => {
    const text = mode === "transcript" ? norm.text : raw.trim();
    if (!text) return;
    saveScrums([{ id: uid(), userId: me.id, date, raw: text, tasks: [], summary: "", createdAt: nowTS() }, ...scrums]);
    setRaw(""); setTr(""); setTrUrl(""); clearDraft();
  };
  const remove = (id) => { deleteScrum(id); saveScrums(scrums.filter((s) => s.id !== id)); };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <h1 className="text-lg font-semibold mr-auto">Daily Scrum</h1>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls + " w-auto"} />
      </div>
      <p className="text-sm text-slate-500 mb-4">Write it as it comes — the AI turns it into assigned, time-boxed, if/else-aware tasks.</p>

      {/* the call itself — link, who was on it */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
        <Lbl>The scrum call</Lbl>
        <div className="flex flex-wrap items-end gap-2 mt-2">
          <div className="flex-1 min-w-[260px]">
            <p className="text-[12.5px] text-slate-700 mb-1.5">Meet link</p>
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/xxx-xxxx-xxx" />
          </div>
          {/^https?:\/\//.test(link) && <Btn onClick={() => window.open(link, "_blank")}><ExternalLink size={13} /> Join</Btn>}
        </div>
        <p className="text-[11px] text-slate-400 mt-1">Remembered from the last note — same link every morning.</p>
        <div className="mt-3">
          <p className="text-[12.5px] text-slate-700 mb-1.5">Who was on it</p>
          <div className="flex flex-wrap gap-1.5">
            {users.filter((u) => u.active !== false).map((u) => (
              <button key={u.id} onClick={() => setPresent({ ...present, [u.id]: !present[u.id] })}
                className={cls("px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                  present[u.id] ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-500 border-slate-300 hover:border-blue-400")}>
                {present[u.id] ? "✓ " : ""}{u.name}
              </button>
            ))}
            {guests.map((g, i) => (
              <span key={i} className="px-2.5 py-1 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200 inline-flex items-center gap-1">
                {g}<button onClick={() => setGuests(guests.filter((_, j) => j !== i))} className="hover:text-red-500"><X size={10} /></button>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <Input className="w-52" value={guestName} onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && guestName.trim()) { setGuests([...guests, guestName.trim()]); setGuestName(""); } }}
              placeholder="guest — client, PMS…" />
            <Btn size="sm" disabled={!guestName.trim()} onClick={() => { setGuests([...guests, guestName.trim()]); setGuestName(""); }}>Add</Btn>
            <button onClick={() => { const all = {}; users.filter((u) => u.active !== false).forEach((u) => (all[u.id] = true)); setPresent(all); }}
              className="text-xs text-blue-600 hover:underline ml-auto">Mark everyone present</button>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            {Object.values(present).filter(Boolean).length} of {users.filter((u) => u.active !== false).length} present
            {users.filter((u) => u.active !== false && !present[u.id]).length > 0 &&
              " · absent: " + users.filter((u) => u.active !== false && !present[u.id]).map((u) => u.name).join(", ")}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <CalendarCheck2 size={16} className="text-blue-600" />
          <p className="text-sm font-semibold text-slate-800 mr-auto">{mode === "write" ? "Daily scrum — write it as it comes" : "Read the call"}</p>
          <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
            {[["write", "Write the note"], ["transcript", "Paste the call transcript"]].map(([k, l]) => (
              <button key={k} onClick={() => setMode(k)} className={cls("px-3 py-1.5 font-medium", mode === k ? "bg-blue-600 text-white" : "bg-white text-slate-600")}>{l}</button>
            ))}
          </div>
        </div>
        <MeetingsPanel date={date} users={users} present={present} onUse={useMeeting} usedIds={fromMeetings}
          onScheduled={(m) => {
            if (m.meetLink) setLink(m.meetLink);
            setErr(m.warning || (m.recording && !m.notetakerInvited
              ? "Meeting created, but the notetaker was dropped from the guest list — this Workspace may block external guests, so the call will not be transcribed."
              : ""));
          }} />
        {mode === "transcript" ? (
          <div className="space-y-2">
            <input ref={trFileRef} type="file" hidden accept=".txt,.vtt,.srt,.md,.json,.csv"
              onChange={(e) => { const f = e.target.files[0]; if (f) { const r = new FileReader(); r.onload = () => setTr(String(r.result)); r.readAsText(f); } e.target.value = ""; }} />
            <div className="flex items-center gap-2">
              <Btn size="sm" onClick={() => trFileRef.current?.click()}><Paperclip size={12} /> Upload a file</Btn>
              {tr && <button onClick={() => setTr("")} className="text-xs text-slate-400 hover:text-red-500 ml-auto">clear</button>}
            </div>
            <TA value={tr} onChange={(e) => setTr(e.target.value)} className="min-h-40 font-mono text-xs"
              placeholder="Paste the transcript — Fireflies, Meet captions, a .vtt/.srt file's contents, or what someone typed up. Speaker names help but are not required." />
            <div>
              <p className="text-[12.5px] text-slate-700 mb-1.5">Where it came from</p>
              <Input value={trUrl} onChange={(e) => setTrUrl(e.target.value)} placeholder="https://app.fireflies.ai/view/… — kept as the source of record" />
              <p className="text-[11px] text-slate-400 mt-1">The link alone is not readable by the tool — paste or upload the text as well.</p>
            </div>
            {tr && (
              <p className="text-[11px] text-slate-500 font-mono">
                {norm.words.toLocaleString()} words · {norm.speakers.length || "no"} speaker{norm.speakers.length === 1 ? "" : "s"}
                {norm.speakers.length > 0 && " (" + norm.speakers.slice(0, 6).join(", ") + ")"}
                {norm.chars > 60000 && <span className="text-amber-600"> · very long — the reader may miss the tail</span>}
              </p>
            )}
          </div>
        ) : (
        <TA value={raw} onChange={(e) => setRaw(e.target.value)} className="min-h-32"
          placeholder={speech.on ? "Listening… speak the scrum" : SCRUM_PLACEHOLDER} />
        )}
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <Btn kind="primary" disabled={busy || !(mode === "transcript" ? tr.trim() : raw.trim())} onClick={organise}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {mode === "transcript" ? " Read the call and pull out the tasks" : " Organise with AI"}
          </Btn>
          {speech.supported && <Btn kind={speech.on ? "danger" : "ghost"} onClick={speech.toggle}>{speech.on ? <MicOff size={14} /> : <Mic size={14} />}</Btn>}
          <Btn kind="ghost" disabled={busy || !(mode === "transcript" ? tr.trim() : raw.trim())} onClick={saveRawOnly}>
            {mode === "transcript" ? "Save transcript only" : "Save raw note"}
          </Btn>
          <span className="text-xs text-slate-400 ml-auto">Mention project ID, people, time windows and any if/else.</span>
        </div>
        {busy && (
          <div className="flex items-center gap-2 mt-3 text-xs text-slate-500">
            <Loader2 size={13} className="animate-spin" />
            Splitting the note into tasks, matching people and companies, resolving days and extracting contingencies…
          </div>
        )}
        {err && <p className="text-xs text-red-600 mt-2 flex items-center gap-1.5"><AlertCircle size={13} /> {err}</p>}

        {pending && (
          <div className="mt-4 border-t border-dashed border-slate-200 pt-4">
            {/* Said plainly, because it was being missed: organising is not
                saving, and the note does not exist until a button below is
                pressed. The preview looked finished, so people left. */}
            <p className="text-[11px] font-semibold text-amber-700 mb-2 flex items-center gap-1.5">
              <AlertTriangle size={12} /> Not saved yet — review it, then press Save at the bottom.
              {/* A draft restored from another day saves under THAT day and
                  will not appear in the list below, which is exactly the
                  "where did my note go" this banner exists to prevent. */}
              {pending.date && pending.date !== date && (
                <span className="font-normal">This one is for {fmtDate(pending.date)}, not the day you are looking at.</span>
              )}
            </p>
            <p className="text-xs mb-2">
              {pending.engine === "offline"
                ? <Chip color="amber"><AlertTriangle size={10} /> Offline parse — review carefully</Chip>
                : pending.engine === "unreadable"
                ? <Chip color="red" className=""><AlertTriangle size={10} /> Could not read the AI's reply</Chip>
                : <Chip color="purple">AI organised</Chip>}
              <span className="text-slate-500 italic ml-1">{pending.summary}</span></p>
            {/* THE TWO BLANK PREVIEWS LOOK IDENTICAL AND ARE NOT. One is a
                reply we could not parse — retry it. The other is a note the
                AI read and found no task in — save it and move on. Leaving
                both as an empty list under a confident chip is what made
                this read as "the scrum note is not saving". */}
            {pending.engine === "unreadable" && (
              <p className="text-[11px] text-red-700 mb-2 leading-relaxed">
                The reply came back malformed — usually too long and cut off — and a shorter second attempt failed too.
                Nothing is lost: your note is still in the box above. <b>Save note only</b> files it as written, and the
                tasks can be added by hand; splitting a very long dictation into two notes also tends to work.
              </p>
            )}
            {pending.engine !== "unreadable" && !(pending.tasks || []).length && (
              <p className="text-[11px] text-amber-800 mb-2 leading-relaxed">
                No tasks were found in this note — nothing in it reads as work for a named person by a date.
                <b> Save note only</b> files it as written.
              </p>
            )}
            {pending.ignored && <p className="text-[11px] text-slate-400 mb-2">Left out: {pending.ignored}</p>}
            {(pending.blockers || []).length > 0 && (
              <p className="text-[11px] text-red-600 mb-2">Blockers raised: {pending.blockers.map((b) => b.what + (b.who ? " (" + b.who + ")" : "")).join(" · ")}</p>
            )}
            <div className="space-y-2">
              {pending.tasks.map((t, i) => (
                <div key={i} className={cls("border border-slate-200 rounded-lg p-3 flex items-start gap-2.5",
                  t.include === false && "opacity-45")}>
                  {/* Untick to leave a row out. Deleting is still there, but
                      unticking is reversible and this is a review step. */}
                  <input type="checkbox" checked={t.include !== false} className="mt-1 flex-none"
                    onChange={(e) => setPendingTask(i, { include: e.target.checked })}
                    aria-label={"Include: " + t.task} />
                  <div className="flex-1 min-w-0">
                    <Input className="font-medium mb-2" value={t.task}
                      onChange={(e) => setPendingTask(i, { task: e.target.value })} />
                    {t.agreed === false && <span className="text-[10px] text-amber-600 uppercase">not accepted in the call</span>}
                    {t.said && <p className="text-[11px] text-slate-400 italic mb-2 border-l-2 border-slate-200 pl-2">“{t.said}”</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      <Sel className="w-40" value={t.assigneeId} onChange={(e) => setPendingTask(i, { assigneeId: e.target.value })}>
                        {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </Sel>
                      {/* Changing the client invalidates the project: the
                          old one belongs to somebody else now. */}
                      <Sel className="w-44" value={t.companyId || ""} onChange={(e) => setPendingTask(i, { companyId: e.target.value, dealId: "" })}>
                        <option value="">— no company —</option>
                        {data.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </Sel>
                      {/* WHICH PROJECT. A task filed on a client with
                          several live projects and no project named reaches
                          none of their deal rooms — it is not "filed
                          loosely", it is filed where nobody looks. So the
                          picker is here, defaulted to what the note said. */}
                      {(() => {
                        const live = (data.deals || []).filter((x) => x.companyId === t.companyId && !x.lost && x.stage !== "po");
                        if (!t.companyId || !live.length) return null;
                        return (
                          <Sel className={cls("w-48", live.length > 1 && !t.dealId && "border-amber-400")}
                            value={t.dealId || ""} title="Which project this task belongs to"
                            onChange={(e) => setPendingTask(i, { dealId: e.target.value })}>
                            <option value="">{live.length > 1 ? "— pick a project —" : "— company-wide —"}</option>
                            {live.map((x) => <option key={x.id} value={x.id}>{dealProduct(x) || x.did}</option>)}
                          </Sel>
                        );
                      })()}
                      {/* The day the work is FOR. A note written today can
                          raise work for tomorrow, and that has to be visible
                          and correctable before it is saved. */}
                      <Input type="date" className="w-36 font-mono" value={t.date || date}
                        onChange={(e) => setPendingTask(i, { date: e.target.value })} />
                      <Input type="time" className="w-28 font-mono" value={t.start || ""} onChange={(e) => setPendingTask(i, { start: e.target.value })} />
                      <ArrowRight size={13} className="text-slate-300" />
                      <Input type="time" className="w-28 font-mono" value={t.end || ""} onChange={(e) => setPendingTask(i, { end: e.target.value })} />
                      <button onClick={() => setPending({ ...pending, tasks: pending.tasks.filter((_, j) => j !== i) })}
                        className="text-slate-300 hover:text-red-500 ml-auto" title="Remove this row"><Trash2 size={13} /></button>
                    </div>
                    {/* Said before saving, because afterwards the task is
                        simply missing from every deal room and nothing
                        explains why. */}
                    {(() => {
                      const live = (data.deals || []).filter((x) => x.companyId === t.companyId && !x.lost && x.stage !== "po");
                      if (!t.companyId || t.dealId || live.length < 2) return null;
                      return (
                        <p className="mt-1.5 text-[11px] text-amber-700 flex items-start gap-1.5">
                          <AlertTriangle size={11} className="mt-0.5 flex-none" />
                          <span>{(data.companies.find((c) => c.id === t.companyId) || {}).name} has {live.length} live projects and none is picked — this task will sit on the account and show in none of their deal rooms. Pick one unless it really spans all of them.</span>
                        </p>
                      );
                    })()}
                    {t.offAccount && (
                      <p className="mt-1.5 text-[11px] text-amber-600 flex items-center gap-1.5">
                        <AlertTriangle size={11} />
                        {(users.find((u) => u.id === t.assigneeId) || {}).name || "That person"} is not on{" "}
                        {t.dealId
                          ? (dealProduct((data.deals || []).find((x) => x.id === t.dealId)) || "that project")
                          : ((data.companies.find((c) => c.id === t.companyId) || {}).name || "this account")}
                        {" "}— check this is who you meant.
                      </p>
                    )}
                    {t.date && t.date !== date && (
                      <p className="mt-1 text-[11px] text-slate-500">Scheduled for {fmtDate(t.date)}, not the note's day.</p>
                    )}
                    {(t.steps || []).length > 0 && (
                      <div className="mt-2 flex flex-col gap-1">
                        {t.steps.map((st, si) => (
                          <div key={si} className="text-xs text-slate-600 flex gap-2">
                            <span className="text-slate-400 font-mono text-[11px]">{si + 1}.</span>{st}
                          </div>
                        ))}
                      </div>
                    )}
                    <ConditionRail conditions={t.conditions} />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 mt-3">
              <Btn onClick={() => savePending(false)}>Save note only</Btn>
              <Btn kind="primary" disabled={pending.tasks.filter((t) => t.include !== false).length === 0}
                onClick={() => savePending(true)}><ListTodo size={14} /> Save note + create {pending.tasks.filter((t) => t.include !== false).length} task{pending.tasks.filter((t) => t.include !== false).length === 1 ? "" : "s"}</Btn>
              {/* Drops the AI's version only. What was typed stays in the
                  box above, so "discard" never means "lose the scrum". */}
              <Btn kind="ghost" title="Throw away the AI's version — your text stays in the box"
                onClick={() => setPending(null)}>Discard the preview</Btn>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 mt-6 mb-3">
        <ClipboardList size={15} className="text-slate-400" />
        <h2 className="text-sm font-semibold text-slate-700">Notes — {fmtDate(date)}</h2>
        <Chip color="slate">{dayNotes.length}</Chip>
      </div>
      {dayNotes.length === 0 ? (
        <Empty icon={CalendarCheck2} title="No scrum notes for this day" sub="Type the day's plan above and let the AI break it into assigned, time-boxed tasks." />
      ) : (
        <div className="space-y-3">
          {dayNotes.map((s) => {
            const by = users.find((u) => u.id === s.userId);
            return (
              <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-4 border-l-4 border-l-blue-500">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  {/* "Note 1, Note 2…" within the day — the reference people
                      actually use when a morning produced six of them. */}
                  {s.noteNo ? <span className="font-semibold text-sm text-slate-900">Note {s.noteNo}</span> : null}
                  <span className="font-mono text-xs text-slate-400">{s.time || new Date(s.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
                  <Chip color="slate">{by ? by.name : "?"}</Chip>
                  {(() => { const n = (s.tasks || []).filter((t) => t.include !== false).length;
                    return n > 0 ? <Chip color="blue">{n} task{n === 1 ? "" : "s"}</Chip> : <Chip color="slate">raw note</Chip>; })()}
                  {s.engine === "offline" && <Chip color="amber"><AlertTriangle size={10} /> offline parse</Chip>}
                  {s.source === "transcript" && <Chip color="purple">from the call</Chip>}
                  {s.attendance && (s.attendance.present || []).length > 0 && (
                    <span className="text-[11px] text-slate-400">{s.attendance.present.length} on the call</span>
                  )}
                  {s.transcriptUrl && <a href={s.transcriptUrl} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 hover:underline">transcript ↗</a>}
                  {(me.role === "admin" || s.userId === me.id) && (
                    <button onClick={() => remove(s.id)} className="ml-auto text-slate-400 hover:text-red-600" title="Delete"><Trash2 size={13} /></button>
                  )}
                </div>
                {s.tasks && s.tasks.length > 0 ? (
                  <div className="space-y-2">
                    {s.summary && <p className="text-xs text-slate-500 italic">{s.summary}</p>}
                    {s.tasks.filter((t) => t.include !== false).map((t, i) => {
                      const owner = users.find((u) => u.id === t.assigneeId);
                      const comp = data.companies.find((c) => c.id === t.companyId);
                      // The day the work is FOR. Shown only when it differs
                      // from the note's own day — otherwise it is noise, and
                      // when it differs it is the single most important thing
                      // on the row.
                      const otherDay = t.date && t.date !== s.date;
                      const win = t.start || t.end
                        ? (t.start || "") + "–" + (t.end || "")
                        : (t.window || "");
                      return (
                        <div key={i} className="flex items-start gap-2 text-sm flex-wrap">
                          <span className="font-mono text-[10.5px] text-slate-400 mt-1 flex-none">{String(i + 1).padStart(2, "0")}</span>
                          <span className="text-slate-800 flex-1 min-w-[160px]">{t.task}</span>
                          <span className="inline-flex flex-wrap gap-1.5 items-center">
                            {(owner || t.owner) && <Chip color="blue">{owner ? owner.name : t.owner}</Chip>}
                            {comp && <Chip color="slate">{comp.name}</Chip>}
                            {otherDay && <Chip color="purple"><CalendarCheck2 size={10} /> {fmtDate(t.date)}</Chip>}
                            {win && <Chip color="slate"><Clock size={10} /> {win}</Chip>}
                            {(t.conditions || []).length > 0 &&
                              <Chip color="amber"><GitBranch size={10} /> {t.conditions.length} if/else</Chip>}
                            {(t.steps || []).length > 0 &&
                              <Chip color="slate"><ListTodo size={10} /> {t.steps.length} step{t.steps.length === 1 ? "" : "s"}</Chip>}
                          </span>
                          {(t.conditions || []).length > 0 && (
                            <div className="w-full pl-6"><ConditionRail conditions={t.conditions} /></div>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex items-center gap-3 mt-1">
                      {s.tasked
                        ? <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle2 size={12} /> in My Tasks</span>
                        : <Btn size="sm" onClick={() => { const n = scrumToTasks(s); if (n) saveScrums(scrums.map((x) => x.id === s.id ? { ...x, tasked: true } : x)); }}><ListTodo size={12} /> Send to My Tasks</Btn>}
                      <details>
                        <summary className="text-xs text-slate-400 cursor-pointer hover:text-slate-600">Original note</summary>
                        <p className="text-xs text-slate-500 whitespace-pre-wrap mt-1">{s.raw}</p>
                      </details>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{s.raw}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   ASSISTANT (admin) — chat over the workspace + system memory
   ============================================================ */

function AssistantView({ me, data, saveTasks, saveCompanies, saveDeals, saveMemory, saveScrums }) {
  const { users, companies, deals, kpis, memory, tasks, scrums } = data;
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [date, setDate] = useState(todayStr());
  const [dates, setDates] = useState([]);
  const bodyRef = useRef(null);
  const speech = useSpeech((t) => setInput((p) => (p ? p + " " : "") + t));

  // The touch log, across every client. Fetched once here rather than
  // per-company, because this assistant is asked about any of them.
  const [recentTouches, setRecentTouches] = useState([]);
  useEffect(() => {
    let a = true;
    loadRecentTouches(150).then((x) => a && setRecentTouches(x)).catch(() => {});
    return () => { a = false; };
  }, []);

  // Date-wise threads: each day is its own saved conversation, like the PMS.
  useEffect(() => {
    let alive = true;
    loadChat(me.id, date).then((m) => { if (alive) setMsgs(m); });
    loadChatDates(me.id).then((d) => { if (alive) setDates(d); });
    return () => { alive = false; };
  }, [me.id, date]);
  const persist = (m) => { setMsgs(m); saveChat(me.id, date, m).catch(() => {}); };

  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, busy]);

  const buildSystem = () => {
    const compSnap = companies.slice(0, 60).map((c) => ({
      name: c.name, city: c.city, industry: c.industry, potential: c.potential,
      owner: (users.find((u) => u.id === c.accountOwner) || {}).name, complete: completeness(c) + "%",
    }));
    const dealSnap = deals.slice(0, 80).map((d) => ({
      company: (companies.find((c) => c.id === d.companyId) || {}).name,
      // product and temperature matter as much as the stage: one client can
      // run several projects, and "lead" says nothing about client intent.
      project: dealProduct(d) || undefined,
      stage: d.lost ? "lost" : stageName(d.stage),
      phase: d.lost ? "lost" : (d.temperature || "cold"),
      value: d.value,
      owner: (users.find((u) => u.id === d.ownerId) || {}).name,
      // Named differently from `owner` on purpose: asked "whose deal is
      // this", the answer is still one person.
      secondary: (users.find((u) => u.id === d.secondaryOwnerId) || {}).name,
      staleDays: dealStaleDays(d),
    }));
    const openTasks = (tasks || []).filter((t) => t.status !== "done").slice(0, 40).map((t) => ({
      title: t.title, company: (companies.find((c) => c.id === t.companyId) || {}).name,
      who: (users.find((u) => u.id === t.assignee) || {}).name, due: t.due || "",
    }));
    const mem = (memory || []).map((m) => "• " + m.title + ": " + m.text).join("\n");
    return [
      "You are the Elecbits Sales OS assistant for the admin/leadership team.",
      "Answer using the workspace snapshot and system memory below. Be concise and practical — short paragraphs or bullet lists. If something isn't in the data, say so plainly rather than inventing it.",
      "SYSTEM MEMORY (durable facts & rules):\n" + (mem || "(none)"),
      "COMPANIES: " + JSON.stringify(compSnap),
      "DEALS: " + JSON.stringify(dealSnap),
      "OPEN TASKS: " + JSON.stringify(openTasks),
      // The part that was missing. Without it the assistant could only
      // describe the CRM fields, and said so — accurately, and uselessly.
      "WHAT HAS ACTUALLY HAPPENED — every logged call, mail, meeting and visit, newest first:\n"
        + (touchLines(recentTouches, companies) || "(nothing logged yet)"),
      "When asked what is happening with a client, lead with THE TOUCH LOG — the last conversation and what was said in it. Stage, value and profile completeness are context, not the answer. Say 'nothing logged' only when the log above genuinely holds nothing for that client.",
      "TEAM: " + JSON.stringify(users.map((u) => ({ name: u.name, role: roleLabel(u.role), dept: u.dept }))),
      "YOU RUN THE WHOLE TOOL. When the user asks you to DO something, do it by ending your reply with one line: ACTIONS_JSON [ ... ] where each action is one of:",
      "{\"type\":\"task\",\"title\":\"...\",\"company\":\"name or empty\",\"assignee\":\"name or empty\",\"due\":\"YYYY-MM-DD or empty\"} · {\"type\":\"company\",\"name\":\"...\",\"industry\":\"\",\"city\":\"\",\"contact\":\"\"} · {\"type\":\"deal\",\"company\":\"existing company name\",\"value\":0,\"owner\":\"name or empty\"} · {\"type\":\"memory\",\"title\":\"...\",\"text\":\"...\"} · {\"type\":\"scrum\",\"text\":\"the scrum note to file for today\"}",
      "Confirm in plain words what you did BEFORE the ACTIONS_JSON line. Never invent companies for tasks — leave company empty if unsure.",
      "GOOGLE DRIVE: you CAN read the sales Drive (folders and file listings — names, dates, links; not file contents yet).",
      "To look something up, reply with ONLY one line and nothing else: DRIVE_JSON {\"action\":\"root\"} to list the top-level folders · DRIVE_JSON {\"action\":\"list\",\"name\":\"<exact folder name>\"} for a folder's files · DRIVE_JSON {\"action\":\"search\",\"q\":\"<term>\"} to find files by name.",
      "You'll get the listing back as data and can then answer, citing file names and links. Company folders are named '<client-ID> — <company name>'.",
    ].join("\n\n");
  };

  const [atts, setAtts] = useState([]);
  const fileRef = useRef(null);
  const addFiles = (files) => { [...files].forEach((f) => fileToBlock(f).then((b) => b && setAtts((a) => [...a, b]))); };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.items || [])].map((it) => it.getAsFile && it.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };

  const send = async () => {
    const text = input.trim();
    if ((!text && !atts.length) || busy) return;
    setInput(""); setErr("");
    const content = atts.length
      ? [...atts.map(({ _name, ...b }) => b), { type: "text", text: text || "See the attached file." }]
      : text;
    const display = (text || "") + (atts.length ? "\n" + atts.map((a) => "📎 " + a._name).join("  ") : "");
    setAtts([]);
    const next = [...msgs, { role: "user", content, display }];
    setMsgs(next); setBusy(true);
    try {
      const convo = next.map((m) => ({ role: m.role, content: m.content }));
      let { reply, notes } = await askWithDrive(buildSystem(), convo);
      // Agentic: execute any actions the model returned, then confirm.
      const actions = extractMarkedJSON(reply, "ACTIONS_JSON");
      let doneNote = "";
      if (Array.isArray(actions) && actions.length) {
        const byName = (n, list, key = "name") => list.find((x) => n && String(x[key] || "").toLowerCase().startsWith(String(n).trim().toLowerCase().split(" ")[0]));
        const results = [];
        let nextTasks = [...tasks], nextCompanies = [...companies], nextDeals = [...deals], nextMemory = [...memory], nextScrums = [...scrums];
        for (const a of actions) {
          try {
            if (a.type === "task" && a.title) {
              const comp = byName(a.company, nextCompanies) || matchCompany(a.title, nextCompanies);
              const who = byName(a.assignee, users) || me;
              if (!openTaskDupe(nextTasks, comp ? comp.id : "", a.title))
                nextTasks = [makeTask({ companyId: comp ? comp.id : "", dealId: soleDealId(comp ? comp.id : "", deals), assignee: who.id, author: me.id, title: a.title, details: "Via Assistant", due: a.due || localISO(new Date(Date.now() + 86400000)), source: "chat" }), ...nextTasks];
              results.push("✓ task: " + a.title + (who ? " → " + who.name : ""));
            } else if (a.type === "company" && a.name && !byName(a.name, nextCompanies)) {
              // The Assistant path runs the SAME SOP pipeline as the other
              // creation doors: org row → EB-C mint → register row → folder.
              const co = { id: uid(), cid: nextSeq(nextCompanies, "cid", "EB-C-"), name: a.name, contactPerson: a.contact || "", designation: "", phone: "", email: "", city: a.city || "", industry: a.industry || "", whatTheyDo: "", source: "Assistant", potential: 0, website: "", address: "", accountOwner: me.id, createdBy: me.id, createdAt: nowTS(), custom: [], activity: [{ at: nowTS(), by: me.id, text: "Company created via Assistant." }] };
              await syncCompanies([co]);
              const cid = await mintSopId(co.id, "");
              if (cid) {
                co.cid = cid; co.official = true;
                co.activity.push({ at: nowTS(), by: me.id, text: "Official client ID minted: " + cid });
                registerClient({ clientId: cid, legacyId: "", name: co.name, sector: co.industry || "", orgSize: "", addedBy: me.name, poc: co.contactPerson || "", notes: "" }).catch(() => {});
              }
              nextCompanies = [co, ...nextCompanies];
              results.push("✓ company: " + a.name + (cid ? " (" + cid + ")" : " (official ID pending — mint from the company page)"));
            } else if (a.type === "deal" && a.company) {
              const comp = byName(a.company, nextCompanies);
              if (comp) {
                const owner = byName(a.owner, users) || me;
                const nd = { id: uid(), did: sopDealCode(comp, nextDeals), companyId: comp.id, ownerId: owner.id, value: dealValue(a.value), stage: "lead", createdAt: nowTS(), updatedAt: nowTS(), lost: false, history: [{ from: null, to: "lead", at: nowTS(), by: me.id, summary: "Deal created via Assistant." }] };
                nextDeals = [nd, ...nextDeals];
                fileDealFootprint(comp, nd, owner.name, null);
                results.push("✓ deal on " + comp.name + " (" + nd.did + ")");
              }
            } else if (a.type === "memory" && a.text) {
              nextMemory = [{ id: uid(), title: a.title || "Note", text: a.text, updatedAt: nowTS(), by: me.id }, ...nextMemory];
              results.push("✓ remembered: " + (a.title || a.text.slice(0, 40)));
            } else if (a.type === "scrum" && a.text) {
              nextScrums = [{ id: uid(), userId: me.id, date: todayStr(), raw: a.text, tasks: [], summary: "", tasked: false, createdAt: nowTS() }, ...nextScrums];
              results.push("✓ scrum note filed for today");
            }
          } catch (e) { /* skip bad action */ }
        }
        if (nextTasks !== tasks) saveTasks(nextTasks);
        if (nextCompanies !== companies) saveCompanies(nextCompanies);
        if (nextDeals !== deals) saveDeals(nextDeals);
        if (nextMemory !== memory) saveMemory(nextMemory);
        if (nextScrums !== scrums) saveScrums(nextScrums);
        doneNote = results.length ? "\n\n" + results.join("\n") : "";
      }
      const shown = stripToolLines(reply)
        + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : "")
        + doneNote;
      persist([...next, { role: "assistant", content: shown, at: nowTS() }]);
    } catch (e) { setErr("AI call failed — try again."); setInput(text); setMsgs(msgs); }
    setBusy(false);
  };

  const suggestions = [
    "Create a task: follow up with Sunrise Retail tomorrow about the pilot",
    "Add company Acme Devices, Bengaluru, consumer IoT",
    "What files are in the Sunrise Retail folder?",
    "Remember: quotes are valid 30 days, 50% advance with PO",
    "Which deals are stuck the longest?",
    "Who on the team is behind and why?",
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-lg font-semibold mr-auto flex items-center gap-2"><Bot size={18} className="text-blue-600" /> Assistant</h1>
        <Chip color="blue"><Sparkles size={11} /> Runs the whole tool</Chip>
        <Chip color="green"><Database size={11} /> Reads the workspace</Chip>
        <Chip color="blue"><FolderOpen size={11} /> Reads Google Drive</Chip>
        <Sel className="w-auto text-xs" value={date} onChange={(e) => setDate(e.target.value)} title="Chats are saved per day — browse any earlier day">
          {[todayStr(), ...dates.filter((d) => d !== todayStr())].map((d) => (
            <option key={d} value={d}>{d === todayStr() ? "Today" : fmtDate(d)}</option>
          ))}
        </Sel>
      </div>
      <p className="text-sm text-slate-500 mb-4">Say it in plain words — it adds companies, raises tasks, starts deals, files the scrum, remembers, and reads the Drive. Answers come from live workspace data and system memory.</p>

      <div className="bg-white border border-slate-200 rounded-xl flex flex-col">
        <div ref={bodyRef} className="h-[28rem] overflow-y-auto p-4 space-y-3">
          {msgs.length === 0 && (
            <div className="text-sm">
              <p className="text-slate-700 leading-relaxed max-w-2xl">Hi {me.name.split(" ")[0]} — write it the way you'd say it out loud. I'll add companies, raise tasks, start deals, file today's scrum, remember what you tell me, and read the sales Drive. Everything we say here is kept day by day.</p>
              <div className="flex flex-col items-start gap-1.5 mt-4">
                {suggestions.map((s) => (
                  <button key={s} onClick={() => setInput(s)} className="px-3 py-1.5 rounded-full border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:border-blue-400 hover:text-blue-700 transition-colors">{s}</button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-lg rounded-lg px-3 py-2 text-sm whitespace-pre-wrap", m.role === "user" ? "bg-blue-600 text-white" : "bg-slate-50 border border-slate-200 text-slate-800")}>{m.display || contentText(m.content)}</div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-xs text-slate-400 font-mono"><Loader2 size={13} className="animate-spin" /> thinking…</div>}
          {err && <p className="text-xs text-red-600 flex items-center gap-1.5"><AlertCircle size={13} /> {err}</p>}
        </div>
        <div className="border-t border-slate-200 p-3">
          <AttachChips atts={atts} setAtts={setAtts} />
          <div className="flex gap-2 items-end">
            <input ref={fileRef} type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <Btn kind="ghost" title="Attach an image or PDF — or just paste a screenshot" onClick={() => fileRef.current?.click()}><Paperclip size={15} /></Btn>
            <TA value={input} onChange={(e) => setInput(e.target.value)} onPaste={onPaste}
              placeholder={speech.on ? "Listening…" : "Ask, or paste a screenshot — e.g. a client's mail or an RFQ page"}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} className="flex-1 min-h-10" />
            {speech.supported && <Btn kind={speech.on ? "danger" : "ghost"} onClick={speech.toggle}>{speech.on ? <MicOff size={15} /> : <Mic size={15} />}</Btn>}
            <Btn kind="primary" disabled={busy || (!input.trim() && !atts.length)} onClick={send}><Send size={15} /></Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   SYSTEM MEMORY (admin) — durable facts the Assistant remembers
   ============================================================ */

/* THE BRAIN'S CRAWLER — System Memory's other half: everything read out of
   Google Drive, folder by folder, chunked and stored as pgvector embeddings.
   It began as one folder called DMP and now takes every folder shared with
   the service account. Learn is repeatable and incremental — press it until
   it says up to date; search proves what the brain actually holds. */
/* ─── WHO MAY READ WHICH FOLDER ───────────────────────────────────────────
   The brain reaches the whole Drive, which means it reaches finance, HR and
   commercial material too. This card is the control that keeps those out of
   the team's answers, and it is the ONLY one — the crawler's name-matching
   is a first guess, not a policy.

   So the unclassified folders are listed first and loudly. A folder nobody
   has looked at is closed, which is safe but also silent: the collateral
   sitting in it answers nobody's question and no one finds out why. */
function BrainFoldersCard() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const load = () => brainFolders().then((j) => setRows(j.folders || [])).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const setTier = async (folder, tier) => {
    setBusy(folder); setErr("");
    const r = await setBrainFolder(folder, tier);
    if (r && r.error) setErr(r.error); else await load();
    setBusy("");
  };

  if (!rows) return null;
  const closed = rows.filter((r) => r.tier !== "all");
  const auto = rows.filter((r) => r.tier === "admin" && (r.note || "").startsWith("Auto-closed"));

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
      <SectionTitle right={<span className="text-xs font-mono text-slate-400">{rows.length} folders · {closed.length} restricted</span>}>
        What the brain may repeat
      </SectionTitle>
      <p className="text-xs text-slate-500 mb-3">
        The crawler reads every folder shared with it. This decides who the answers can come from.
        <b> Everyone</b> means any salesperson; <b>Leadership</b> adds dept heads; <b>Admin only</b> keeps it out of every answer but yours.
        {auto.length > 0 && <span className="text-amber-700"> {auto.length} {auto.length === 1 ? "folder was" : "folders were"} closed automatically on the folder name — check the guess.</span>}
      </p>
      {!rows.length && <p className="text-xs text-slate-400">Nothing crawled yet. Press “Learn from Drive”.</p>}
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.folder} className="flex items-center gap-2 py-1 border-b border-slate-100 last:border-0">
            <span className="text-[13px] text-slate-800 mr-auto truncate">{r.folder}</span>
            {r.files > 0 && <span className="text-[10px] text-amber-600 flex-none" title="Files found but not readable — PowerPoints, PDFs, images. Findable by name only.">{r.files} link-only</span>}
            <span className="text-[10px] font-mono text-slate-400 flex-none">{r.chunks || 0}</span>
            <Sel className="w-36 text-xs py-0.5 flex-none" value={r.tier} disabled={busy === r.folder}
              onChange={(e) => setTier(r.folder, e.target.value)}>
              <option value="all">Everyone</option>
              <option value="leadership">Leadership</option>
              <option value="admin">Admin only</option>
            </Sel>
          </div>
        ))}
      </div>
      {err && <p className="text-xs text-red-600 mt-2">{err}</p>}
      <p className="text-[10.5px] text-slate-400 mt-3">
        Folder-level, and name-based on first sight. A salary sheet filed inside a sales folder is open — nothing here reads
        contents to decide. Reviewing this list once is the control; the guess is not.
      </p>
    </div>
  );
}

function DmpBrainCard() {
  const [st, setSt] = useState(null);
  const [learning, setLearning] = useState(false);
  const [report, setReport] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState(null);
  const [searching, setSearching] = useState(false);
  const refresh = () => brainStatus().then(setSt).catch(() => {});
  useEffect(() => { refresh(); }, []);
  const learn = async () => {
    setLearning(true); setReport("");
    try {
      const j = await brainLearn();
      setReport(j.error ? j.error
        : "Visited " + j.foldersVisited + " folders · saw " + j.filesSeen + " files · read " + j.learned
          + " (" + j.chunksWritten + " chunks)"
          + (j.listed ? " · " + j.listed + " recorded by name only" : "")
          + (j.restricted ? " · restricted: " + j.restricted.join(", ") : "")
          + " — " + (j.note || ""));
      refresh();
    } catch (e) { setReport("Learn failed — check the connection and try again."); }
    setLearning(false);
  };
  const search = async () => {
    const t = q.trim();
    if (!t || searching) return;
    setSearching(true); setHits(null);
    try {
      const j = await searchBrain(t, 8);
      setHits([...j.hits, ...j.files]);
    } catch (e) { setHits([]); }
    setSearching(false);
  };
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
      <SectionTitle right={
        <Btn size="sm" kind="primary" disabled={learning} onClick={learn}>
          {learning ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Learn from Drive
        </Btn>
      }>What the brain has read</SectionTitle>
      <p className="text-xs text-slate-500 mb-2">
        Crawls <span className="font-mono">{(st && st.scope) || "every folder shared with the service account"}</span> — every sub-folder, every readable file — and stores what it reads as vector memory (pgvector).
        A PowerPoint or PDF cannot be read, so it is recorded by name alone and stays findable and linkable.
        Press Learn repeatedly until it says up to date; changed files re-learn by themselves.
      </p>
      {st && (
        <p className="text-xs text-slate-600 mb-2">
          <b className="font-mono tabular-nums">{st.files || 0}</b> files · <b className="font-mono tabular-nums">{st.chunks || 0}</b> chunks · <b className="font-mono tabular-nums">{st.embedded || 0}</b> embedded
          {st.folders ? <> · <b className="font-mono tabular-nums">{st.folders}</b> folders, <b className="font-mono tabular-nums">{st.foldersOpenToAll || 0}</b> open to everyone</> : null}
          {st.note && <span className="text-amber-700"> · {st.note}</span>}
        </p>
      )}
      {report && <p className="text-xs text-slate-600 border border-slate-200 bg-slate-50 rounded-md px-2.5 py-1.5 mb-2">{report}</p>}
      <div className="flex items-center gap-2 mt-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Test what it knows — e.g. PCBA process steps…"
          onKeyDown={(e) => { if (e.key === "Enter") search(); }} className="text-xs" />
        <Btn size="sm" disabled={searching || !q.trim()} onClick={search}>{searching ? <Loader2 size={12} className="animate-spin" /> : <Search size={12} />}</Btn>
      </div>
      {hits && (
        <div className="mt-2 space-y-1.5 max-h-72 overflow-y-auto">
          {!hits.length && <p className="text-xs text-slate-400">Nothing matched — learn first, or try other words.</p>}
          {hits.map((h, i) => (
            <div key={i} className="border border-slate-200 rounded-md px-2.5 py-1.5">
              <p className="text-[10.5px] font-mono text-slate-400">
                <a href={h.link} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">{h.folder}/{h.fileName}</a>
                {h.kind === "file" ? " · name only" : ""}
                {h.similarity != null ? " · " + Number(h.similarity).toFixed(2) : ""}
              </p>
              <p className="text-[12px] text-slate-700 leading-snug line-clamp-3">{h.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SystemMemoryView({ me, data, saveMemory }) {
  const { users, memory } = data;
  const [editing, setEditing] = useState(null); // entry | "new"

  const upsert = (m) => {
    const exists = memory.some((x) => x.id === m.id);
    saveMemory(exists ? memory.map((x) => (x.id === m.id ? m : x)) : [{ ...m }, ...memory]);
    setEditing(null);
  };
  const remove = (id) => saveMemory(memory.filter((x) => x.id !== id));

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-1">
        <h1 className="text-lg font-semibold mr-auto flex items-center gap-2"><Database size={18} className="text-blue-600" /> System Memory</h1>
        <Btn kind="primary" size="sm" onClick={() => setEditing("new")}><Plus size={14} /> Add memory</Btn>
      </div>
      <p className="text-sm text-slate-500 mb-4">Durable facts, positioning and rules the Assistant always keeps in mind. Keep each entry short and true.</p>

      <DmpBrainCard />
      <BrainFoldersCard />

      {(!memory || memory.length === 0) ? (
        <Empty icon={Database} title="No system memory yet" sub="Add the things the Assistant should never forget — positioning, pricing rules, do's and don'ts." action={<Btn kind="primary" onClick={() => setEditing("new")}><Plus size={14} /> Add memory</Btn>} />
      ) : (
        <div className="space-y-2">
          {memory.map((m) => {
            const by = users.find((u) => u.id === m.by);
            return (
              <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-sm text-slate-900">{m.title}</p>
                  <div className="flex items-center gap-1.5 flex-none">
                    <button onClick={() => setEditing(m)} className="text-slate-400 hover:text-slate-700"><Pencil size={13} /></button>
                    <button onClick={() => remove(m.id)} className="text-slate-400 hover:text-red-600"><Trash2 size={13} /></button>
                  </div>
                </div>
                <p className="text-sm text-slate-600 mt-1 whitespace-pre-wrap">{m.text}</p>
                <p className="font-mono text-xs text-slate-300 mt-1.5">updated {fmtDate(m.updatedAt)}{by ? " · " + by.name : ""}</p>
              </div>
            );
          })}
        </div>
      )}

      {editing && <MemoryModal entry={editing === "new" ? null : editing} me={me} onClose={() => setEditing(null)} onSave={upsert} />}
    </div>
  );
}

function MemoryModal({ entry, me, onClose, onSave }) {
  const [f, setF] = useState(() => entry || { id: uid(), title: "", text: "", by: me.id });
  return (
    <Modal wide title={entry ? "Edit memory" : "Add memory"} onClose={onClose}
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={!f.title.trim() || !f.text.trim()} onClick={() => onSave({ ...f, updatedAt: nowTS(), by: me.id })}><Check size={15} /> Save</Btn></>}>
      <div className="space-y-3">
        <Field label="Title" req><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Discount approval limits" /></Field>
        <Field label="Memory" req hint="The Assistant treats this as always-true context.">
          <TA value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} className="min-h-32" />
        </Field>
      </div>
    </Modal>
  );
}

/* ============================================================
   ADMIN
   ============================================================ */

/* ============================================================
   GOOGLE DRIVE — one folder per company under the shared root
   ============================================================ */


function DriveCard({ company }) {
  const [state, setState] = useState({ phase: "loading" }); // loading | off | ready | error
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const s = await drive.status();
        if (!alive) return;
        if (!s.connected) { setState({ phase: "off", email: s.email }); return; }
        const l = await drive.list(driveFolderName(company));
        if (!alive) return;
        setState(l.error ? { phase: "error", msg: l.error } : { phase: "ready", ...l });
      } catch (e) { if (alive) setState({ phase: "error", msg: "Drive check failed — is the app deployed on Vercel?" }); }
    })();
    return () => { alive = false; };
  }, [company.id]);

  const open = async () => {
    setOpening(true);
    try {
      const r = await drive.open(driveFolderName(company));
      if (r.link) window.open(r.link, "_blank");
      else setState({ phase: "error", msg: r.error || "Could not open folder" });
    } catch (e) { setState({ phase: "error", msg: "Could not reach /api/drive" }); }
    setOpening(false);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <SectionTitle right={state.phase === "ready" || state.phase === "error" ? (
        <Btn size="sm" kind="primary" disabled={opening} onClick={open}>
          {opening ? <Loader2 size={13} className="animate-spin" /> : <FolderOpen size={13} />} Open Drive folder
        </Btn>) : null}>Documents — Google Drive</SectionTitle>
      {state.phase === "loading" && <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Checking Drive…</p>}
      {state.phase === "off" && (
        <p className="text-sm text-slate-500">Google Drive is <span className="font-medium text-slate-700">not connected</span>. An admin adds two Vercel env vars — <span className="font-mono text-xs">GOOGLE_SERVICE_ACCOUNT_JSON</span> and <span className="font-mono text-xs">DRIVE_ROOT_FOLDER_ID</span> — and every company gets its own folder here (RFQs, quotes, drawings).</p>
      )}
      {state.phase === "error" && <p className="text-sm text-red-600 flex items-start gap-1.5"><AlertCircle size={14} className="mt-0.5 flex-none" /> {state.msg}</p>}
      {state.phase === "ready" && (
        (state.files || []).length === 0
          ? <p className="text-sm text-slate-400">Folder is empty (or not created yet — “Open Drive folder” creates it). Drop RFQs, drawings and quotes there; they'll list here.</p>
          : <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
              {state.files.map((f) => (
                <a key={f.id} href={f.link} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm px-2 py-1.5 rounded-md hover:bg-slate-50 border border-transparent hover:border-slate-200">
                  <FileText size={14} className="text-slate-400 flex-none" />
                  <span className="truncate text-slate-700">{f.name}</span>
                  <span className="ml-auto text-xs text-slate-400 flex-none">{fmtDate(f.modified)}</span>
                  <ExternalLink size={12} className="text-slate-300 flex-none" />
                </a>
              ))}
            </div>
      )}
    </div>
  );
}

/* ============================================================
   COMPANY ASSISTANT — trainable questions + chat → notes & tasks
   ============================================================ */

/* WORK CHAT LOGS — the sidebar view: the same date-wise log, across EVERY
   client, filterable by company and person. Read-only; click through to the
   company for the full workspace. */
function WorkChatLogsView({ me, data, openCompany }) {
  const { users, companies } = data;
  const [rows, setRows] = useState(null);
  const [companyF, setCompanyF] = useState("all");
  const [personF, setPersonF] = useState("all");
  const [dateF, setDateF] = useState("");
  const [open, setOpen] = useState({});
  useEffect(() => { let a = true; loadAllClientLogs().then((x) => a && setRows(x)); return () => { a = false; }; }, []);
  const list = (rows || []).filter((r) =>
    (companyF === "all" || r.orgId === companyF)
    && (personF === "all" || r.personId === personF)
    && (!dateF || r.date === dateF));
  const nPeople = new Set(list.map((r) => r.personId)).size;
  const nComps = new Set(list.map((r) => r.orgId)).size;
  const nConvos = list.reduce((s, r) => s + r.messages.length, 0);
  const filtered = companyF !== "all" || personF !== "all" || !!dateF;
  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-4">
        <h1 className="text-lg font-semibold flex items-center gap-2"><BookOpen size={18} className="text-blue-600" /> Work Chat Logs</h1>
        <p className="text-xs text-slate-500 mt-0.5">Every AI conversation about every client — who is working with the copilot, on which deal and step, day by day.</p>
      </div>
      {/* the ODM filter card: company · person · date · clear, counts right */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 mb-4 flex flex-wrap items-center gap-2.5">
        <Sel className="w-48" value={companyF} onChange={(e) => setCompanyF(e.target.value)}>
          <option value="all">All companies</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Sel>
        <Sel className="w-40" value={personF} onChange={(e) => setPersonF(e.target.value)}>
          <option value="all">Everyone</option>
          {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Sel>
        <Input type="date" className="w-40" value={dateF} onChange={(e) => setDateF(e.target.value)} />
        {filtered && <Btn size="sm" onClick={() => { setCompanyF("all"); setPersonF("all"); setDateF(""); }}>Clear</Btn>}
        <span className="ml-auto text-xs text-slate-400">
          <b className="text-slate-700 font-mono tabular-nums">{nConvos}</b> conversations · <b className="text-slate-700 font-mono tabular-nums">{nPeople}</b> people · <b className="text-slate-700 font-mono tabular-nums">{nComps}</b> companies
        </span>
      </div>
      {rows === null && <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> loading the logs…</p>}
      {rows && !list.length && (
        <div className="bg-white border border-slate-200 rounded-xl">
          <div className="border border-dashed border-slate-200 rounded-xl m-4 py-14 text-center">
            <BookOpen size={30} className="mx-auto text-slate-300 mb-3" />
            <p className="text-sm font-semibold text-slate-700">No work chats {filtered ? "match these filters" : "yet"}</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              {filtered ? "Widen the date or drop a filter — the log keeps everything." : "Conversations start in a deal room, a stage gate or Ask the AI — they show up here the moment somebody talks to the copilot."}
            </p>
          </div>
        </div>
      )}
      <div className="space-y-2">
        {list.map((day, i) => {
          const who = users.find((u) => u.id === day.personId);
          const comp = companies.find((c) => c.id === day.orgId);
          const key = day.date + "|" + day.personId + "|" + day.orgId;
          const isOpen = open[key] !== undefined ? open[key] : i === 0;
          return (
            <div key={key} className="bg-white border border-slate-200 rounded-xl">
              <button onClick={() => setOpen({ ...open, [key]: !isOpen })} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-left hover:bg-slate-50/60 rounded-xl">
                <span className="font-mono text-xs text-slate-500 flex-none">{fmtDate(day.date)}</span>
                {comp && <span onClick={(e) => { e.stopPropagation(); openCompany(comp.id); }} className="text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline cursor-pointer">{comp.name}</span>}
                {who && <span className="text-xs text-slate-600 flex items-center gap-1.5"><Avatar name={who.name} size="sm" /> {who.name}</span>}
                <span className="text-[11px] text-slate-400 mr-auto">{day.messages.length} entr{day.messages.length === 1 ? "y" : "ies"}</span>
                <ChevronRight size={13} className={cls("text-slate-400 transition-transform", isOpen && "rotate-90")} />
              </button>
              {isOpen && (
                <div className="px-4 pb-3 pt-2 space-y-1.5 border-t border-slate-100 max-h-96 overflow-y-auto">
                  {day.messages.map((m, j) => {
                    const blockImgs = Array.isArray(m.content)
                      ? m.content.filter((b) => b && b.type === "image" && b.source && b.source.data)
                          .map((b) => "data:" + (b.source.media_type || "image/png") + ";base64," + b.source.data)
                      : [];
                    const imgs = [...(m.images || []), ...blockImgs].slice(0, 4);
                    return (
                      <div key={j} className="text-[12px] leading-snug">
                        {m.kind && <span className="text-[9px] font-bold uppercase tracking-wide text-purple-500 mr-1.5">{m.kind}</span>}
                        <span className={cls("text-[9.5px] font-bold uppercase mr-1.5", m.role === "user" ? "text-blue-600" : "text-slate-400")}>{m.role === "user" ? (who ? who.name.split(" ")[0] : "user") : "ai"}</span>
                        <span className="text-slate-700 whitespace-pre-wrap">{typeof m.content === "string" ? m.content : (m.display || (imgs.length ? "" : "📎 attachment"))}</span>
                        {imgs.length > 0 && (
                          <span className="flex gap-1.5 mt-1 flex-wrap">
                            {imgs.map((src, k) => (
                              <a key={k} href={src} target="_blank" rel="noreferrer">
                                <img src={src} alt="attachment" className="h-20 rounded-md border border-slate-200 object-cover hover:opacity-90" />
                              </a>
                            ))}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* THE WORK CHAT LOG — every AI conversation about this client, date-wise:
   deal copilot, stage gates, Ask-the-AI. Read-only history; latest day open. */
function WorkLogCard({ company: c, users }) {
  const [log, setLog] = useState(null);
  const [open, setOpen] = useState({});
  useEffect(() => { let a = true; loadClientLog(c.id).then((x) => a && setLog(x)); return () => { a = false; }; }, [c.id]);
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
      <SectionTitle right={<span className="text-xs text-slate-400">every AI conversation about {c.name}, date-wise</span>}>Work chat log</SectionTitle>
      {log === null && <p className="text-xs text-slate-400 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> loading…</p>}
      {log && !log.length && <p className="text-xs text-slate-400">Nothing logged yet — deal chats, stage gates and Ask-the-AI conversations all land here as they happen.</p>}
      <div className="space-y-2">
        {(log || []).map((day, i) => {
          const who = users.find((u) => u.id === day.personId);
          const key = day.date + "|" + day.personId;
          const isOpen = open[key] !== undefined ? open[key] : i === 0;
          return (
            <div key={key} className="border border-slate-200 rounded-lg">
              <button onClick={() => setOpen({ ...open, [key]: !isOpen })} className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50/60">
                <span className="font-mono text-xs text-slate-500 flex-none">{fmtDate(day.date)}</span>
                {who && <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5"><Avatar name={who.name} size="sm" /> {who.name}</span>}
                <span className="text-[11px] text-slate-400 mr-auto">{day.messages.length} entr{day.messages.length === 1 ? "y" : "ies"}</span>
                <ChevronRight size={13} className={cls("text-slate-400 transition-transform", isOpen && "rotate-90")} />
              </button>
              {isOpen && (
                <div className="px-3 pb-2.5 pt-2 space-y-1.5 border-t border-slate-100 max-h-96 overflow-y-auto">
                  {day.messages.map((m, j) => {
                    // Older Ask-the-AI rows store raw content blocks — pull the
                    // pictures out of those too.
                    const blockImgs = Array.isArray(m.content)
                      ? m.content.filter((b) => b && b.type === "image" && b.source && b.source.data)
                          .map((b) => "data:" + (b.source.media_type || "image/png") + ";base64," + b.source.data)
                      : [];
                    const imgs = [...(m.images || []), ...blockImgs].slice(0, 4);
                    return (
                      <div key={j} className="text-[12px] leading-snug">
                        {m.kind && <span className="text-[9px] font-bold uppercase tracking-wide text-purple-500 mr-1.5">{m.kind}</span>}
                        <span className={cls("text-[9.5px] font-bold uppercase mr-1.5", m.role === "user" ? "text-blue-600" : "text-slate-400")}>{m.role === "user" ? "you" : "ai"}</span>
                        <span className="text-slate-700 whitespace-pre-wrap">{typeof m.content === "string" ? m.content : (m.display || (imgs.length ? "" : "📎 attachment"))}</span>
                        {imgs.length > 0 && (
                          <span className="flex gap-1.5 mt-1 flex-wrap">
                            {imgs.map((src, k) => (
                              <a key={k} href={src} target="_blank" rel="noreferrer">
                                <img src={src} alt="attachment" className="h-20 rounded-md border border-slate-200 object-cover hover:opacity-90" />
                              </a>
                            ))}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CompanyAssistant({ me, company: c, data, saveCompanies, saveTasks }) {
  const { users, companies, tasks, questionSets } = data;
  const [msgs, setMsgs] = useState([]); // {role, content}
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggested, setSuggested] = useState([]); // [{title, due}]
  const endRef = useRef(null);
  // Date-wise persistence, scoped to this company (needs 16-company-chat.sql).
  useEffect(() => { let a = true; loadChat(me.id, todayStr(), c.id).then((m) => a && setMsgs(m)); return () => { a = false; }; }, [c.id, me.id]);
  const persistMsgs = (m) => { setMsgs(m); saveChat(me.id, todayStr(), m, c.id).catch(() => {}); };
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, suggested]);

  const qset = (questionSets.company_card && questionSets.company_card.questions) || [];
  const missing = missingFields(c);

  // Same blind spot as the workspace assistant, one screen in: this chat
  // knew the company's FIELDS and nothing about what had been done with
  // them. Asked "what is happening here?" it could only recite the profile.
  const [touches, setTouches] = useState([]);
  useEffect(() => {
    let a = true;
    loadTouches(c.id).then((x) => a && setTouches(x)).catch(() => a && setTouches([]));
    return () => { a = false; };
  }, [c.id]);
  const myDeals = (data.deals || []).filter((x) => x.companyId === c.id && !x.lost);

  const fileNote = (text) => {
    const next = companies.map((x) => x.id === c.id ? { ...x, activity: [...(x.activity || []), { at: nowTS(), by: me.id, text }] } : x);
    saveCompanies(next);
  };
  const addTask = (title, due) => {
    if (openTaskDupe(tasks, c.id, title)) return;
    saveTasks([makeTask({ companyId: c.id, dealId: soleDealId(c.id, data.deals), assignee: me.id, author: me.id, title, due: due || localISO(new Date(Date.now() + 86400000)), source: "chat" }), ...tasks]);
  };

  const [atts, setAtts] = useState([]);
  const fileRef = useRef(null);
  const addFiles = (files) => { [...files].forEach((f) => fileToBlock(f).then((b) => b && setAtts((a) => [...a, b]))); };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.items || [])].map((it) => it.getAsFile && it.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };

  const send = async () => {
    const text = input.trim();
    if ((!text && !atts.length) || busy) return;
    setInput("");
    const content = atts.length
      ? [...atts.map(({ _name, ...b }) => b), { type: "text", text: text || "See the attached file — read it and update me." }]
      : text;
    const display = (text || "") + (atts.length ? "\n" + atts.map((a) => "📎 " + a._name).join("  ") : "");
    setAtts([]);
    const nm = [...msgs, { role: "user", content, display }];
    setMsgs(nm); setBusy(true);
    // everything the agent types is knowledge — file it on the record
    if (text) fileNote(text);
    try {
      const system = [
        "You are the company-record assistant on the Elecbits Sales OS, working the record of \"" + c.name + "\" like a disciplined HubSpot operator.",
        "COMPANY RECORD: " + JSON.stringify({ name: c.name, cid: c.cid, industry: c.industry, city: c.city, whatTheyDo: c.whatTheyDo, potential: c.potential, contact: c.contactPerson, designation: c.designation, source: c.source }),
        "FIELDS STILL MISSING ON THE RECORD: " + (missing.join(", ") || "none"),
        "LIVE PROJECTS: " + JSON.stringify(myDeals.map((x) => ({
          id: x.did, project: dealProduct(x) || "(unnamed)", phase: x.temperature || "cold",
          value: x.value,
        }))),
        "WHAT HAS ACTUALLY HAPPENED WITH THIS CLIENT — every logged call, mail, meeting and visit, newest first:\n"
          + (touchLines(touches, [c], 25) || "(nothing logged yet)"),
        "Asked what is happening here, answer from the touch log first — the last conversation and what was said in it. The profile fields are context, not the answer.",
        "THE TRAINED QUESTION SET (ask these, one at a time, most important first — never a wall of questions): " + JSON.stringify(qset),
        "Rules: acknowledge what the agent just told you in one short sentence; extract any facts (including from attached images/PDFs — read them carefully); then ask exactly ONE next question from the set that is still unanswered. Be specific and factual, never generic.",
        "THIS COMPANY'S DRIVE FOLDER is named \"" + driveFolderName(c) + "\" — use it when asked about files.",
        DRIVE_TOOL_PROMPT,
        "If the agent's message contains anything that should be FOLLOWED UP (a call to make, a document to send, a meeting to book), propose tasks by ending your reply with one line: TASKS_JSON [{\"title\":\"...\",\"due\":\"YYYY-MM-DD\"}] — due defaults to tomorrow. No tasks: no line.",
      ].join("\n");
      const convo = nm.slice(-12).map((m) => ({ role: m.role, content: m.content }));
      const { reply, notes } = await askWithDrive(system, convo);
      const t = extractMarkedJSON(reply, "TASKS_JSON");
      if (Array.isArray(t) && t.length) setSuggested(t);
      persistMsgs([...nm, { role: "assistant", content: stripToolLines(reply) + (notes.length ? "\n\n" + notes.map((n) => "🔎 " + n).join("\n") : "") }]);
    } catch (e) {
      persistMsgs([...nm, { role: "assistant", content: "Couldn't reach the AI — the note is filed on the record anyway." }]);
    }
    setBusy(false);
  };

  // The date option: reopen any previous day's thread with this company.
  const [histDate, setHistDate] = useState("");
  const [hist, setHist] = useState(null);
  useEffect(() => {
    if (!histDate || histDate === todayStr()) { setHist(null); if (histDate === todayStr()) setHistDate(""); return; }
    let a = true;
    loadChat(me.id, histDate, c.id).then((m) => a && setHist(m || [])).catch(() => a && setHist([]));
    return () => { a = false; };
  }, [histDate]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
      <SectionTitle right={
        <input type="date" value={histDate} onChange={(e) => setHistDate(e.target.value)} max={todayStr()}
          className="text-[10.5px] border border-slate-200 rounded-md px-1.5 py-0.5 text-slate-500 bg-white" title="Reopen a previous day's chat" />
      }>Record assistant — chat, notes & tasks</SectionTitle>
      <p className="text-xs text-slate-500 mb-3">Talk to the record. Everything you write is filed as activity; the AI works the trained question set ({qset.length} questions, editable in Admin) and proposes tasks — accepted tasks land in <span className="font-medium">My Tasks</span> and on this company.</p>
      {histDate && (
        <div className="px-3 py-1.5 mb-2 bg-amber-50 border border-amber-200 rounded-md flex items-center gap-2">
          <span className="text-[11px] text-amber-800 mr-auto">Chat from {fmtDate(histDate)}</span>
          <button onClick={() => setHistDate("")} className="text-[11px] text-blue-600 hover:underline">back to today →</button>
        </div>
      )}
      <div className="space-y-2 max-h-72 overflow-y-auto pr-1 mb-3">
        {histDate ? (<>
          {hist === null && <p className="text-sm text-slate-400 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" /> opening…</p>}
          {hist && !hist.length && <p className="text-sm text-slate-400">Nothing on {fmtDate(histDate)}.</p>}
          {(hist || []).map((m, i) => (
            <div key={i} className={cls("text-sm rounded-lg px-3 py-2 max-w-[92%] whitespace-pre-wrap", m.role === "user" ? "bg-blue-50 text-slate-800 ml-auto" : "bg-slate-50 text-slate-700")}>
              {m.kind && <span className="text-[9px] font-bold uppercase tracking-wide text-purple-500 mr-1.5">{m.kind}</span>}
              {m.display || (typeof m.content === "string" ? m.content : contentText(m.content))}
            </div>
          ))}
        </>) : (<>
        {msgs.length === 0 && <p className="text-sm text-slate-400">Start with what happened — “spoke to {c.contactPerson || "the client"}, they want…”</p>}
        {msgs.map((m, i) => (
          <div key={i} className={cls("text-sm rounded-lg px-3 py-2 max-w-[92%] whitespace-pre-wrap", m.role === "user" ? "bg-blue-50 text-slate-800 ml-auto" : "bg-slate-50 text-slate-700")}>{m.display || contentText(m.content)}</div>
        ))}
        {suggested.length > 0 && (
          <div className="border border-blue-200 bg-blue-50/50 rounded-lg p-3">
            <p className="text-xs font-semibold text-blue-700 mb-2 flex items-center gap-1"><ListTodo size={13} /> Suggested tasks</p>
            {suggested.map((t, i) => (
              <div key={i} className="flex items-center gap-2 text-sm py-1">
                <span className="mr-auto text-slate-700">{t.title} <span className="text-xs text-slate-400">due {fmtDate(t.due || localISO(new Date(Date.now() + 86400000)))}</span></span>
                <Btn size="sm" kind="primary" onClick={() => { addTask(t.title, t.due); setSuggested(suggested.filter((_, j) => j !== i)); }}><Plus size={12} /> Add</Btn>
              </div>
            ))}
          </div>
        )}
        </>)}
        <div ref={endRef} />
      </div>
      <div className="mt-auto">
        <AttachChips atts={atts} setAtts={setAtts} />
        <div className="flex gap-2">
          <input ref={fileRef} type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          <Btn kind="ghost" title="Attach an image or PDF — or paste a screenshot" onClick={() => fileRef.current?.click()}><Paperclip size={14} /></Btn>
          <Input placeholder="What happened? Paste a client mail screenshot or attach the RFQ…" value={input} onChange={(e) => setInput(e.target.value)} onPaste={onPaste} onKeyDown={(e) => e.key === "Enter" && send()} />
          <Btn kind="primary" disabled={busy || (!input.trim() && !atts.length)} onClick={send}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}</Btn>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   PLAN — the AI account plan (the PMS project plan, for a company)
   ============================================================ */

function PlanTab({ me, company: c, data, saveCompanies, saveTasks }) {
  const { companies, deals, tasks } = data;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const plan = (c.plan && c.plan.stages) ? c.plan : null;
  const STAGE_COLORS = { done: "green", now: "blue", next: "amber", later: "slate", blocked: "red" };

  const generate = async () => {
    setBusy(true); setErr("");
    try {
      const myDeals = deals.filter((d) => d.companyId === c.id);
      const myTasks = tasks.filter((t) => t.companyId === c.id);
      const sys = [
        "You are the account strategist on the Elecbits Sales OS. Build a staged ACCOUNT PLAN that takes this company from where it is today to a closed PO — the sales equivalent of a project plan.",
        "COMPANY: " + JSON.stringify({ name: c.name, industry: c.industry, city: c.city, whatTheyDo: c.whatTheyDo, potential: c.potential, source: c.source, contact: c.contactPerson }),
        "DEALS: " + JSON.stringify(myDeals.map((d) => ({ stage: d.lost ? "lost" : d.stage, value: d.value }))),
        "OPEN TASKS: " + JSON.stringify(myTasks.filter((t) => t.status !== "done").map((t) => t.title)),
        "RECENT ACTIVITY: " + JSON.stringify((c.activity || []).slice(-8).map((a) => a.text)),
        "5-8 stages, each: name, status (done|now|next|later|blocked), why (one factual sentence tied to THIS company's data), actions (1-3 concrete next moves). Statuses must reflect the actual deal stage and activity — never mark 'done' without evidence.",
        "Reply ONLY: PLAN_JSON {\"summary\":\"2-3 sentences on where this account stands and the play\",\"stages\":[{\"name\":\"...\",\"status\":\"now\",\"why\":\"...\",\"actions\":[\"...\"]}]}",
      ].join("\n");
      const reply = await askClaude(sys, [{ role: "user", content: "Build the plan." }]);
      const p = extractMarkedJSON(reply, "PLAN_JSON");
      if (!p || !Array.isArray(p.stages)) throw new Error("no plan");
      saveCompanies(companies.map((x) => x.id === c.id ? { ...x, plan: { ...(x.plan || {}), summary: p.summary || "", stages: p.stages, generatedAt: nowTS(), by: me.id } } : x));
    } catch (e) { setErr("Plan generation failed — check the AI connection and try again."); }
    setBusy(false);
  };

  const addAction = (title) => {
    saveTasks([makeTask({ companyId: c.id, dealId: soleDealId(c.id, data.deals), assignee: me.id, author: me.id, title, details: "From the account plan", due: localISO(new Date(Date.now() + 86400000)), source: "system" }), ...tasks]);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
      <SectionTitle right={<Btn size="sm" kind="primary" disabled={busy} onClick={generate}>{busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {plan ? "Re-plan from live data" : "Generate account plan"}</Btn>}>
        Account plan{plan && plan.generatedAt ? <span className="font-normal text-xs text-slate-400 ml-2">generated {fmtDate(plan.generatedAt)}</span> : null}
      </SectionTitle>
      {err && <p className="text-xs text-red-600 mb-2">{err}</p>}
      {!plan && !busy && <Empty icon={ClipboardList} title="No plan yet" sub="The AI reads this company's record, deals, tasks and activity, and lays out the staged route to a PO — like the PMS project plan." action={<Btn kind="primary" onClick={generate}><Sparkles size={14} /> Generate account plan</Btn>} />}
      {plan && (
        <div className="space-y-4">
          {plan.summary && <p className="text-sm text-slate-600 border-l-2 border-blue-500 pl-3">{plan.summary}</p>}
          {plan.stages.map((s, i) => (
            <div key={i} className="border-l-2 border-slate-200 pl-4 relative">
              <span className={cls("absolute -left-[5px] top-1.5 w-2 h-2 rounded-full", s.status === "done" ? "bg-green-500" : s.status === "now" ? "bg-blue-600" : s.status === "blocked" ? "bg-red-500" : s.status === "next" ? "bg-amber-500" : "bg-slate-300")} />
              <p className="text-sm font-semibold text-slate-800 flex items-center gap-2">{s.name} <Chip color={STAGE_COLORS[s.status] || "slate"}>{s.status}</Chip></p>
              {s.why && <p className="text-xs text-slate-500 mt-0.5">{s.why}</p>}
              {(s.actions || []).map((a, j) => (
                <p key={j} className="text-sm text-slate-700 mt-1 flex items-center gap-2">• {a}
                  <button onClick={() => addAction(a)} className="text-xs text-blue-600 hover:underline flex items-center gap-0.5"><Plus size={11} /> task</button>
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   CLIENT COMMS — every touch with a client, and every promise
   made in one. Quick log in 15 seconds; AI write-up when it
   deserves one. The account's memory.
   ============================================================ */

const TOUCH_KINDS = [
  ["call", "Call", Phone], ["email", "Email", FileText], ["whatsapp", "WhatsApp", Send],
  ["meeting", "Meeting", Users], ["visit", "Visit", Building2], ["other", "Other", ClipboardList],
];

const commsSystem = (c, users, touch) => [
  "You write up a CONVERSATION WITH A CLIENT for the permanent record on the Elecbits Sales OS. This is the account's memory: what the client said and asked for, what we promised, what they promised, what was decided, the objections and how they were or will be beaten, and whose idea moved it forward.",
  "CLIENT: " + c.name + (c.city ? ", " + c.city : "") + (c.whatTheyDo ? " — " + c.whatTheyDo : "") + ".",
  "THIS TOUCH: " + touch.kind + ", " + (touch.direction === "in" ? "they came to us" : "we reached out") + ", on " + fmtDate(touch.at) + (touch.contactName ? ", with " + touch.contactName : "") + ".",
  "OUR PEOPLE (use these spellings): " + users.filter((u) => u.active !== false).map((u) => u.name).join(", ") + ". Anyone else named is on the client's side — keep their name as written and never map it to our roster.",
  "",
  "COMMITMENTS ARE THE POINT OF THIS RECORD. Pull out every promise separately:",
  "  ourCommitments — anything WE said we would do, with the date we said it by. 'I'll get it to you by Friday' is promised; 'we should be able to look at that next week' is implied. Mark which.",
  "  theirCommitments — anything THEY said they would do, with the date.",
  "  A commitment with no date is still a commitment: leave due empty rather than inventing Friday.",
  "  If nothing was promised on either side, return empty arrays. Do not manufacture a promise to look thorough.",
  "IDEAS: credit one ONLY when the suggestion changed the approach, saved time or money, caught a risk, or lifted quality — value 1-5 and a one-line why. Agreeing with someone is not an idea. Client-side people can be credited too.",
  "CHALLENGES: every objection, blocker or push-back the client raised, what was done about it, and whether it is genuinely settled. An unsettled objection recorded as 'solved' is worse than one recorded as open.",
  "TEMPERATURE: hot = they are moving and asking for next steps; warm = interested, no urgency; cold = polite, stalling or going quiet. Judge it from what they said, not from how the note was written.",
  "Plain English. No jargon, no markdown symbols, no praise.",
  "",
  "Reply with ONLY: COMMS_JSON {\"title\":\"short, factual, e.g. 'Pricing call — pilot split agreed'\",\"summary\":\"two or three sentences a colleague can read in ten seconds\",\"clientSaid\":[\"the things the client actually said that matter, in their terms\"],\"ourCommitments\":[{\"what\":\"...\",\"owner\":\"our roster name or empty\",\"toWhom\":\"client person or empty\",\"due\":\"YYYY-MM-DD or empty\",\"certainty\":\"promised|implied\"}],\"theirCommitments\":[{\"what\":\"...\",\"who\":\"client person\",\"due\":\"YYYY-MM-DD or empty\"}],\"ideas\":[{\"by\":\"name\",\"idea\":\"...\",\"impact\":\"timeline|cost|quality|risk|other\",\"value\":4,\"why\":\"one line\"}],\"decisions\":[{\"what\":\"...\",\"owner\":\"name or empty\"}],\"challenges\":[{\"challenge\":\"...\",\"action\":\"...\",\"status\":\"solved|open|watch\"}],\"nextStep\":{\"what\":\"...\",\"who\":\"name or empty\",\"when\":\"YYYY-MM-DD or empty\"},\"temperature\":\"hot|warm|cold\",\"risk\":\"the one thing that could kill this, or empty\"}",
].join("\n");

const draftSystem = (c, me, touch, writeup) => [
  "You draft the follow-up after a conversation with a client of Elecbits, an Indian electronics ODM/EMS company. You are writing as " + me.name + " to " + (touch.contactName || "the client contact") + " at " + c.name + ".",
  "You are given the write-up of the conversation. Use only what is in it — never invent a price, a lead time, a spec or a commitment that was not made.",
  "The email: a subject line that says the substance, three short paragraphs at most, every commitment restated with its date so the client can hold us to it, and one clear ask. No 'I hope this email finds you well'. No adjectives about ourselves.",
  "The WhatsApp: under 40 words, same commitments, no salutation theatre. Indian business English, polite and direct.",
  "If the conversation produced nothing worth sending, say so in \"skip\" and leave the drafts empty — a follow-up with nothing in it costs credibility.",
  "THE WRITE-UP: " + JSON.stringify(writeup).slice(0, 6000),
  "Reply with ONLY: DRAFT_JSON {\"subject\":\"...\",\"email\":\"...\",\"whatsapp\":\"...\",\"skip\":\"reason to not send, or empty\"}",
].join("\n");

// saveDeals is here because approving a write-up can set the deal's next
// step and move its temperature — both of which the AI already worked out
// and the tool used to throw away.
function CommsTab({ me, company: c, data, saveTasks, saveCompanies, saveDeals }) {
  const { users, tasks } = data;
  const [touches, setTouches] = useState(null);
  const [commits, setCommits] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState(null);      // expanded touch id
  const [draft, setDraft] = useState(null);    // {touchId, subject, email, whatsapp, skip}

  // the composer
  const [kind, setKind] = useState("call");
  const [dir, setDir] = useState("out");
  const [when, setWhen] = useState(() => new Date().toISOString().slice(0, 16));
  const [contact, setContact] = useState(c.contactPerson || "");
  const [line, setLine] = useState("");
  const [more, setMore] = useState(false);
  const [notes, setNotes] = useState("");
  const [link, setLink] = useState("");
  const [driveFile, setDriveFile] = useState("");
  const [checkMsg, setCheckMsg] = useState("");
  // WHICH PROJECT this conversation was about. Optional on purpose: a first
  // call happens before there is a project to attach it to, and an intro
  // mail or a payment-terms thread is genuinely about the account, not one
  // deal. Defaults to the client's only live project when there is one.
  const liveHere = (data.deals || []).filter((x) => x.companyId === c.id && !x.lost && x.stage !== "po");
  const [dealF, setDealF] = useState(() => soleDealId(c.id, data.deals));
  useEffect(() => { setDealF(soleDealId(c.id, data.deals)); }, [c.id]);
  // The AI's write-up, held back for approval instead of written straight in.
  const [review, setReview] = useState(null);

  const reload = () => {
    loadTouches(c.id).then(setTouches).catch(() => setTouches([]));
    loadCommitments(c.id).then(setCommits).catch(() => {});
  };
  /* A2. The app-level log is what the Performance KPI counts, so a touch
     written here has to reach it. This is the WRITE path only — reload() runs
     on every company open and a full-table read does not belong there. */
  const reloadAll = () => { reload(); if (data.refreshTouches) data.refreshTouches(); };
  useEffect(() => { reload(); }, [c.id]);

  /* ── REMOVING A LOG ENTRY ───────────────────────────────────────────────
     The same conversation gets logged twice — someone files it, the mailbox
     pulls it in, or a call is written up from both ends — and a timeline
     with the same call in it twice is worse than a thin one: it reads as
     two contacts, and the AI treats it as two.

     Open to everyone, deliberately. A log the whole team is asked to keep
     is a log the whole team has to be able to correct, and the database
     already agrees — org_activities is `for all to authenticated`. Gating
     this to admins would mean an agent who logs their own call twice has to
     ask someone else to tidy it.

     Arm first, delete second, disarm after four seconds — the same shape as
     the task delete, because this one is also immediate and has no undo. */
  const [armDel, setArmDel] = useState(null);
  const [deleting, setDeleting] = useState("");
  const [delErr, setDelErr] = useState("");
  useEffect(() => { if (!armDel) return; const h = setTimeout(() => setArmDel(null), 4000); return () => clearTimeout(h); }, [armDel]);
  const removeTouch = async (t) => {
    if (deleting) return;                  // one in flight is enough
    setArmDel(null); setDeleting(t.id); setDelErr("");
    // Optimistic: the row goes now, and comes back if the delete failed.
    setTouches((prev) => (prev || []).filter((x) => x.id !== t.id));
    const okd = await deleteTouch(t.id);
    setDeleting("");
    if (!okd) { setDelErr("Could not delete that entry — nothing was removed. Check the connection and try again."); reload(); }
    else if (data.refreshTouches) data.refreshTouches();   // A2: a removed duplicate must leave the KPI too
  };

  // ── email intake: two boxes. WHAT to fetch (a plain-language brief) and
  //    WHICH mailbox has the access (sales@elecbits.in, comma for several).
  //    The AI reads the mailbox and keeps only what the brief describes. ──
  const isManager = me.role === "admin" || me.role === "dept_head";
  const commsCfg = (c.plan && c.plan.comms) || {};
  const [about, setAbout] = useState(commsCfg.about || "");
  const [boxes, setBoxes] = useState(commsCfg.mailboxes || "");
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState("");
  const saveCfg = () => saveCompanies(data.companies.map((x) => (x.id === c.id
    ? { ...x, plan: { ...(x.plan || {}), comms: { about: about.trim(), mailboxes: boxes.trim() } } } : x)));

  const fetchMail = async () => {
    if (!boxes.includes("@") || fetching) return;
    setFetching(true); setFetchMsg("");
    saveCfg();
    try {
      const r = await fetch("/api/inbox?action=fetch&mailboxes=" + encodeURIComponent(boxes.trim())).then((x) => x.json());
      if (r.error) { setFetchMsg(r.error); setFetching(false); return; }
      const seen = new Set((touches || []).map((t) => (t.ai || {}).gmailId).filter(Boolean));
      const fresh = (r.messages || []).filter((m) => !seen.has(m.id));
      if (!fresh.length) { setFetchMsg("Nothing new — " + (r.count || 0) + " message(s) checked, all already on the record."); setFetching(false); return; }
      const sys = [
        "You read a raw batch of mailbox messages and keep ONLY what belongs on the record of " + c.name + " (" + (c.industry || "") + (c.whatTheyDo ? " — " + c.whatTheyDo : "") + ") on the Elecbits Sales OS. Today: " + todayStr() + ".",
        "THE BRIEF from the sales manager — this defines what to fetch: " + (about.trim() || "(none given — keep only mail clearly involving this client)"),
        "A message qualifies only if it matches the brief or clearly involves this client (their people, their domain, their project). Internal chatter, other clients, newsletters: drop silently.",
        "Direction: mail FROM the client side is 'in'; mail our side sent is 'out'.",
        "For each kept mail, one touch: when (from its Date), a clean subject, and a one-line summary of what it means for the deal.",
        "todos: ONLY actions the mail actually demands of us — a reply owed, a document promised, a meeting to set. Concrete titles, real dates when the mail names one.",
        "Reply with ONLY: INBOX_JSON {\"touches\":[{\"gmailId\":\"the id given\",\"direction\":\"in|out\",\"at\":\"ISO datetime\",\"subject\":\"...\",\"summary\":\"one line\"}],\"todos\":[{\"title\":\"...\",\"due\":\"YYYY-MM-DD or empty\"}],\"kept\":3,\"dropped\":17}",
      ].join("\n");
      const reply = await withTimeout(askClaude(sys,
        [{ role: "user", content: JSON.stringify(fresh).slice(0, 80000) }], { maxTokens: 3000 }), 60000);
      const v = extractMarkedJSON(reply, "INBOX_JSON");
      if (!v) throw new Error("unparseable");
      for (const t of (v.touches || [])) {
        await saveTouch({ id: uid(), companyId: c.id, kind: "email", direction: t.direction === "in" ? "in" : "out",
          at: t.at || nowTS(), subject: t.subject || "", body: t.summary || "", contactName: c.contactPerson || "",
          author: me.id, link: "", driveFile: "", source: "inbox", ai: { summary: t.summary || "", gmailId: t.gmailId || "" } });
      }
      if ((v.todos || []).length) {
        saveTasks([...(v.todos || []).map((td) => makeTask({ companyId: c.id, dealId: soleDealId(c.id, data.deals), assignee: c.accountOwner || me.id, author: me.id,
          title: td.title, details: "From the client's email", due: td.due || todayStr(), source: "comms" })), ...tasks]);
      }
      setFetchMsg("Filed " + (v.touches || []).length + " email(s) on the record" + ((v.todos || []).length ? ", raised " + v.todos.length + " to-do(s)" : "") + (v.dropped ? " · " + v.dropped + " unrelated dropped." : "."));
      reloadAll();
    } catch (e) { setFetchMsg("Fetch failed — try again."); }
    setFetching(false);
  };

  const openCommits = commits.filter((x) => x.status === "open");
  const overdue = openCommits.filter((x) => x.due && x.due < todayStr());

  /* setTemperature writes straight to the database; the board is rendered
     from the in-memory copy, so it has to be told too or the change only
     appears after a reload. */
  const patchDealLocal = (id, patch) => {
    if (!saveDeals || !id) return;
    saveDeals((data.deals || []).map((x) => (x.id === id ? { ...x, ...patch, updatedAt: nowTS() } : x)));
  };

  // A deal's own name, for a label or a folder path.
  const dealLabel = (id) => {
    const x = (data.deals || []).find((y) => y.id === id);
    return x ? (dealProduct(x) || x.did) : "";
  };
  /* A conversation about one project belongs in that project's folder, not
     loose in the company's. With no project named it files where it always
     did — which is right for an account-level thread. */
  const fileToDrive = async (title, body, dealId, kindOf) => {
    try {
      const slug = String(title).toLowerCase().replace(/[^\w\- ]/g, "").trim().replace(/\s+/g, "-").slice(0, 50);
      const sub = dealId && dealLabel(dealId) ? "Client-Comms/" + dealLabel(dealId) : "Client-Comms";
      await drive.write(driveFolderName(c), sub,
        todayStr() + "_" + (kindOf || kind) + "_" + slug + ".md", body);
    } catch (e) { /* filing is best-effort; the record is in the DB either way */ }
  };

  const clearComposer = () => { setLine(""); setNotes(""); setLink(""); setDriveFile(""); setMore(false); };

  /* Turn a write-up into the sheet's starting state. Shared, so a note
     whose write-up failed can be run again later and get the same sheet
     without anything being retyped. */
  // A week out: the default a dateless task gets, in one place so the row
  // you add by hand starts the same way as the ones the AI proposed.
  const defaultDue = () => localISO(new Date(Date.now() + 7 * 86400000));

  const buildReview = (touch, w) => {
    const byName = (n) => (users.find((u) => u.name === n) || me).id;
    const plus = (n) => localISO(new Date(Date.now() + n * 86400000));
    const ours = (w.ourCommitments || []).filter((x) => x && x.what);
    const theirs = (w.theirCommitments || []).filter((x) => x && x.what);

    /* ONE LIST. Promises used to sit in a second section of their own,
       which asked the reader to hold two ideas at once — and, worse,
       arrived every row ticked while the tasks above them followed the
       opposite rule. A promise IS a piece of work; it belongs in the list
       with the rest, and the commitment record is written behind it when
       the row is approved.

       What THEY owe becomes a chase, because that is the work on our side:
       "Rohan sends the BOM" is nothing we can do, "follow up with Rohan for
       the BOM" is. */
    const rows = [
      ...ours.map((x) => ({ title: x.what, due: x.due || "", assignee: byName(x.owner),
        side: "us", what: x.what, toWhom: x.toWhom || "", certainty: x.certainty || "promised" })),
      ...theirs.map((x) => ({
        title: "Follow up with " + (x.who || touch.contactName || "them") + ": " + x.what,
        due: x.due || "", assignee: byName(null),
        side: "them", what: x.what, toWhom: x.who || "", certainty: "promised" })),
    ];
    const step = w.nextStep && w.nextStep.what ? String(w.nextStep.what) : "";
    if (step && !rows.some((x) => sameish(x.what, step) || sameish(x.title, step))) {
      rows.push({ title: step, due: (w.nextStep && w.nextStep.when) || "",
        assignee: byName(w.nextStep && w.nextStep.who), side: null, what: step, toWhom: "", certainty: "promised" });
    }
    /* A task with no date is, by this tool's own rule, not a commitment at
       all — so a blank one is filled in rather than left to rot. A week is
       a starting point, not a decision: it is the field most likely to be
       changed on this sheet. */
    const tasks = rows.slice(0, 6).map((x, i) => ({ ...x, key: "t" + i, on: true, due: x.due || plus(7) }));

    const dealId = touch.dealId || "";
    return { touch, w, dealId, tasks, setTemp: !!dealId && !!w.temperature };
  };

  /* A note that is already filed, read again. This is what makes a failed
     write-up recoverable: the transcript is safe in the record, so the AI
     can have another go at it without anybody pasting it twice. */
  const [rerunning, setRerunning] = useState("");
  const rerun = async (t) => {
    setRerunning(t.id); setErr("");
    try {
      const reply = await withTimeout(askClaude(commsSystem(c, users, t),
        [{ role: "user", content: String(t.body || t.subject || "").slice(0, 120000) }],
        { maxTokens: 8000 }), 120000);
      const w = extractMarkedJSON(reply, "COMMS_JSON");
      if (!w) { setErr("The write-up came back unreadable again — the note itself is safe."); }
      // Carry the write-up onto the touch, so approving saves it there too
      // and the entry stops looking like a raw note.
      else setReview(buildReview({ ...t, ai: w, subject: w.title || t.subject }, w));
    } catch (e) { setErr("Could not reach the AI — try again in a moment."); }
    setRerunning("");
  };

  /* Log files the note. Log + AI reads it, proposes, and WAITS — nothing it
     infers is written until it has been looked at. That is the whole point:
     commitments and tasks the AI invents are worse than none, and this is
     the one moment the person still remembers the meeting well enough to
     say which of them are real. */
  const log = async (withAI) => {
    if (!line.trim() && !notes.trim()) return;
    setBusy(true); setErr("");
    const touch = {
      id: uid(), companyId: c.id, dealId: dealF || "", kind, direction: dir,
      at: new Date(when).toISOString(),
      subject: line.trim(), body: notes.trim() || line.trim(), contactName: contact.trim(),
      author: me.id, link: link.trim(), driveFile: driveFile.trim(), source: "manual", ai: {},
    };
    if (withAI) {
      try {
        /* 2500 tokens was not enough. A real transcript yields a write-up
           with a dozen quotes, promises both ways, objections and ideas —
           the JSON ran past the limit, came back truncated, failed to
           parse, and the code below simply carried on and filed the raw
           note. No sheet, no error, nothing to tell you why. */
        const reply = await withTimeout(askClaude(commsSystem(c, users, touch),
          [{ role: "user", content: (notes.trim() || line.trim()).slice(0, 120000) }],
          { maxTokens: 8000 }), 120000);
        const w = extractMarkedJSON(reply, "COMMS_JSON");
        if (!w) {
          // Never again fall through in silence.
          touch.ai = {};
          await saveTouch(touch);
          clearComposer(); reloadAll(); setBusy(false);
          setErr("The note is filed, but the write-up came back unreadable — press “run the write-up” on it below to try again.");
          return;
        }
        if (w) {
          touch.ai = w;
          touch.subject = w.title || touch.subject;
          setReview(buildReview(touch, w));
          setBusy(false);
          return;                       // nothing is written until it is approved
        }
      } catch (e) {
        setErr("Could not reach the AI. The note is filed as written — “run the write-up” on it below when you want to try again.");
      }
    }
    await saveTouch(touch);
    clearComposer();
    reloadAll(); setBusy(false);
  };

  /* Approval. Everything the sheet still has ticked gets written, in one
     go, against the project the touch names. A task raised from a promise
     is stamped back onto that promise, so one promise never becomes two
     records of itself. */
  const applyReview = async (r) => {
    setReview(null); setBusy(true);
    const { touch, w } = r;
    touch.dealId = r.dealId || "";
    try {
      const approved = r.tasks.filter((x) => x.on && String(x.title || "").trim());

      /* One pass. Each approved row becomes a task, and — where it came
         from a promise — the commitment record behind it, already linked.
         Rows left unticked write nothing at all: if a promise is not worth
         a task, it is not worth tracking either, and that is the reader's
         call rather than the model's. */
      const newTasks = [], fresh = [];
      for (const t of approved) {
        if (openTaskDupe(tasks, c.id, t.title, r.dealId || "")) continue;
        const tid = uid();
        newTasks.push(makeTask({ id: tid, companyId: c.id, dealId: r.dealId || "",
          assignee: t.assignee || me.id, author: me.id, title: t.title,
          details: t.side === "them" ? "They promised: " + t.what
            : t.side === "us" ? "We promised in " + (w.title || "this conversation")
            : "The next step out of " + (w.title || "this conversation"),
          due: t.due, source: t.side ? "commitment" : "step" }));
        if (t.side) {
          fresh.push({ id: uid(), companyId: c.id, dealId: r.dealId || "", activityId: touch.id,
            side: t.side, what: t.what, toWhom: t.toWhom || touch.contactName || "",
            due: t.due || "", certainty: t.certainty || "promised", status: "open",
            ownerId: t.side === "us" ? (t.assignee || me.id) : null, createdBy: me.id, taskId: tid });
        }
      }
      if (newTasks.length) saveTasks([...newTasks, ...tasks]);
      if (fresh.length) await saveCommitments(fresh);

      /* This used to also write the deal's next_step from the first
         approved task. The deal has no next_step to write: the tasks
         themselves are the commitment. */
      if (r.setTemp && r.dealId && w.temperature) {
        const d0 = (data.deals || []).find((x) => x.id === r.dealId);
        const cwhy = String(w.summary || w.title || "").trim() || "From a logged client conversation";
        setTemperature(r.dealId, { from: (d0 && d0.temperature) || "cold", to: w.temperature,
          why: cwhy, evidence: touch.subject || "",
          decided: "human", kind: "conversion", by: me.id });
        patchDealLocal(r.dealId, { temperature: w.temperature, temperatureWhy: w.summary || "", temperatureAt: nowTS() });
      }

      // Ideas / decisions / objections keep feeding the Performance tab.
      if ((w.ideas || []).length) {
        const first = (n) => String(n || "").trim().toLowerCase().split(" ")[0];
        const session = {
          id: uid(), companyId: c.id, dealId: r.dealId || "", date: todayStr(),
          title: w.title || touch.subject || "Client conversation",
          attendees: touch.contactName ? [touch.contactName] : [],
          raw: touch.body, createdBy: me.id,
          ideas: w.ideas.map((x) => ({
            by: x.by || "", idea: x.idea || "", impact: x.impact || "",
            value: Math.min(5, Math.max(1, Number(x.value) || 3)), why: x.why || "",
            authorId: (users.find((u) => x.by && first(u.name) === first(x.by)) || {}).id || null,
          })).filter((x) => x.idea),
          decisions: (w.decisions || []).map((x) => ({ what: x.what || "", ownerName: x.owner || "" })).filter((x) => x.what),
          challenges: (w.challenges || []).map((x) => ({
            challenge: x.challenge || "", action: x.action || "",
            status: ["solved", "open", "watch"].includes(x.status) ? x.status : "open",
          })).filter((x) => x.challenge),
        };
        await saveSession(session);
        touch.meetingId = session.id;
      }

      const md = ["# " + (w.title || touch.subject),
        c.name + " · " + fmtDate(touch.at) + " · " + (touch.kind || kind) + ", " + (touch.direction === "in" ? "they came to us" : "we reached out"),
        dealLabel(r.dealId) ? "Project: " + dealLabel(r.dealId) : "",
        touch.contactName ? "With: " + touch.contactName : "", touch.link ? "Source: " + touch.link : "", "",
        w.summary || "", "", "## What the client said", ...(w.clientSaid || []).map((x) => "- " + x),
        "", "## We promised", ...(w.ourCommitments || []).map((x) => "- " + x.what + (x.due ? " — by " + x.due : "")),
        "## They promised", ...(w.theirCommitments || []).map((x) => "- " + x.what + (x.due ? " — by " + x.due : "")),
        "", "## Objections and how they went", ...(w.challenges || []).map((x) => "- " + x.challenge + " → " + (x.action || "") + " (" + x.status + ")"),
        "", "## Decided", ...(w.decisions || []).map((x) => "- " + x.what),
        "", "## Agreed to do", ...approved.map((x) => "- " + x.title + (x.due ? " — by " + x.due : "")),
        "", "## The note as it was written", touch.body,
      ].filter((x) => x !== undefined && x !== "").join("\n");
      fileToDrive(w.title || touch.subject, md, r.dealId, touch.kind || kind);
    } catch (e) { setErr("Some of the write-up did not save — the note itself is filed."); }
    await saveTouch(touch);
    clearComposer();
    reloadAll(); setBusy(false);
  };

  const closeCommit = async (cm, status) => {
    const note = status === "kept" ? window.prompt("What closed it?") : window.prompt("What happened?");
    if (note === null) return;
    const next = commits.map((x) => x.id === cm.id ? { ...x, status, closedNote: note, closedAt: nowTS() } : x);
    setCommits(next);
    await saveCommitments(next.filter((x) => x.id === cm.id));
  };

  const commitToTask = async (cm) => {
    const tid = uid();
    saveTasks([makeTask({ id: tid, companyId: c.id, dealId: cm.dealId || soleDealId(c.id, data.deals), assignee: cm.ownerId || me.id, author: me.id,
      title: cm.what, details: "Promised to " + (cm.toWhom || c.name), due: cm.due || todayStr(),
      source: "commitment" }), ...tasks]);
    // Stamp the link back, or the button stays and every click duplicates.
    const linked = { ...cm, taskId: tid };
    setCommits(commits.map((x) => (x.id === cm.id ? linked : x)));
    await saveCommitments([linked]);
  };

  const makeDraft = async (t) => {
    setBusy(true);
    try {
      const reply = await askClaude(draftSystem(c, me, t, t.ai || {}), [{ role: "user", content: "Draft the follow-up." }], { maxTokens: 1500 });
      const d = extractMarkedJSON(reply, "DRAFT_JSON");
      if (d) setDraft({ ...d, touchId: t.id });
    } catch (e) { setErr("Could not draft the follow-up."); }
    setBusy(false);
  };

  const KindIcon = ({ k }) => { const f = TOUCH_KINDS.find((x) => x[0] === k); const I = f ? f[2] : ClipboardList; return <I size={13} />; };

  /* ── THE APPROVAL SHEET ────────────────────────────────────────────────
     Everything the AI worked out, shown before any of it is written. Rows
     are ticked OFF, not on: a sheet you rubber-stamp is worse than no
     sheet, because it puts your name on the machine's guesses. */
  /* The sheet is plain JSX, NOT a component defined in here. It was the
     latter, and a function declared inside a render is a NEW component
     type on every keystroke — React threw the old tree away and mounted a
     fresh one, so the input lost focus after each letter. Every field on
     the sheet had it; the task you type from scratch is just where it is
     unmissable. Inline, the element type is stable and focus survives. */
  const setR = (patch) => setReview((cur) => (cur ? { ...cur, ...patch } : cur));
  const setRow = (i, patch) =>
    setReview((cur) => (cur ? { ...cur, tasks: cur.tasks.map((x, j) => (j === i ? { ...x, ...patch } : x)) } : cur));
  // An empty row is not a task, however ticked it looks.
  const reviewOn = review ? review.tasks.filter((t) => t.on && String(t.title || "").trim()).length : 0;
  const activePeople = users.filter((u) => u.active !== false);

  return (
    <div className="mt-4 space-y-4">
      {review && (
    <Modal title="Tasks from this conversation" onClose={() => setReview(null)} wide
      footer={<>
        <Btn onClick={() => { const { touch } = review; touch.dealId = review.dealId || "";
          saveTouch(touch).then(() => { setReview(null); clearComposer(); reloadAll(); }); }}>
          Just file the note
        </Btn>
        <Btn kind="primary" disabled={!reviewOn} onClick={() => applyReview(review)}>
          <Check size={14} /> Add {reviewOn} task{reviewOn === 1 ? "" : "s"}
        </Btn>
      </>}>
      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">{review.w.title || "Client conversation"}</p>
          {review.w.summary && <p className="text-[13px] text-slate-600 mt-1 leading-relaxed">{review.w.summary}</p>}
        </div>

        {liveHere.length > 0 && (
          <Field label="File these under">
            <Sel value={review.dealId} onChange={(e) => setR({ dealId: e.target.value, setTemp: !!e.target.value && review.setTemp })}>
              <option value="">the account (no one project)</option>
              {liveHere.map((x) => <option key={x.id} value={x.id}>{dealProduct(x) || x.did}</option>)}
            </Sel>
          </Field>
        )}

        {/* ONE list. Everything the conversation asks of us — our own
            promises, a chase for each of theirs, and the next move —
            already merged, so there is nothing to cross-reference. */}
        <div>
          {!review.tasks.length && <p className="text-xs text-slate-400">Nothing in this conversation asks for an action.</p>}
          {review.tasks.map((t, i) => (
            <div key={t.key} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={t.on} onChange={(e) => setRow(i, { on: e.target.checked })} className="flex-none" />
              <input value={t.title} onChange={(e) => setRow(i, { title: e.target.value })}
                className={cls("text-[13px] flex-1 min-w-0 border-b border-dashed focus:border-blue-500 focus:outline-none bg-transparent py-0.5",
                  t.on ? "border-slate-300 text-slate-800" : "border-slate-200 text-slate-400 line-through")} />
              <select value={t.assignee} onChange={(e) => setRow(i, { assignee: e.target.value })}
                title="Who does it" className="text-[11px] text-slate-600 border border-slate-200 rounded px-1 py-0.5 bg-white flex-none max-w-[8rem] truncate">
                {activePeople.map((u) => <option key={u.id} value={u.id}>{u.name.split(" ")[0]}</option>)}
              </select>
              <input type="date" value={t.due} onChange={(e) => setRow(i, { due: e.target.value })}
                title="Due" className="text-[11px] font-mono text-slate-600 border border-slate-200 rounded px-1 py-0.5 bg-white flex-none w-[8rem]" />
            </div>
          ))}
          {/* The AI reads what was said; it cannot read what you decided
              on the way out of the room. A row you add by hand behaves
              exactly like a proposed one — same fields, same approval. */}
          <button
            onClick={() => setR({ tasks: [...review.tasks, {
              key: "m" + review.tasks.length + "-" + nowTS(), title: "", due: defaultDue(),
              assignee: me.id, on: true, side: null, what: "", toWhom: "", certainty: "promised",
            }] })}
            className="text-xs text-blue-600 hover:underline flex items-center gap-1 mt-1.5">
            <Plus size={12} /> add a task
          </button>
          <p className="text-[10.5px] text-slate-400 mt-1.5">
            Untick anything that is not real work, and add whatever the conversation implied but nobody said aloud.
            Dates the client did not give are a week out — change them.
            {" Promises are recorded behind the tasks you keep, so nothing is tracked that you dropped."}
          </p>
        </div>

        {!!review.dealId && review.w.temperature && (
          <label className="flex items-start gap-2 text-[12.5px] cursor-pointer border-t border-slate-200 pt-3">
            <input type="checkbox" checked={review.setTemp} onChange={(e) => setR({ setTemp: e.target.checked })} className="mt-1 flex-none" />
            <span className="text-slate-700">Also move <b>{dealLabel(review.dealId)}</b> to <b>{review.w.temperature}</b> — judged from what the client said</span>
          </label>
        )}

        {review.w.risk && <p className="text-[12px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">Risk: {review.w.risk}</p>}
      </div>
    </Modal>
      )}
      {/* ── email intake: the brief and the mailbox ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle right={<Btn size="sm" kind="primary" disabled={!boxes.includes("@") || fetching} onClick={fetchMail}>
          {fetching ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Fetch &amp; file</Btn>}>
          Email intake
        </SectionTitle>
        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-1">What kind of email to fetch</p>
            <TA value={about} onChange={(e) => setAbout(e.target.value)} onBlur={saveCfg} disabled={!isManager && !about} className="min-h-16"
              placeholder={"e.g. Everything about " + c.name + "'s pilot order — mails from S. Iyer or their purchase team, quotes, POs, timelines."} />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500 mb-1">Mailbox with the access (one or more, comma-separated)</p>
            <Input value={boxes} onChange={(e) => setBoxes(e.target.value)} onBlur={saveCfg} disabled={!isManager && !boxes}
              placeholder="sales@elecbits.in" className="font-mono text-xs" />
            <p className="text-[11px] text-slate-400 mt-1.5">Set by the sales manager. The AI reads the mailbox, keeps only what the brief describes, files each mail as a touch and raises to-dos for what the mail demands.</p>
          </div>
        </div>
        {fetchMsg && <p className="text-xs text-slate-600 mt-2">{fetchMsg}</p>}
      </div>

      {/* ── log a touch: one hero line, quiet controls under it ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start gap-2">
          <Input value={line} onChange={(e) => setLine(e.target.value)} className="text-[15px] py-2.5"
            onKeyDown={(e) => { if (e.key === "Enter" && line.trim()) log(true); }}
            placeholder={"What happened with " + c.name + "? — “Sent the revised quote, they pushed back on tooling cost”"} />
          <Btn disabled={busy || (!line.trim() && !notes.trim())} onClick={() => log(false)} className="flex-none py-2.5">Log</Btn>
          <Btn kind="primary" disabled={busy || (!line.trim() && !notes.trim())} onClick={() => log(true)} className="flex-none py-2.5">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Log + AI
          </Btn>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-3 text-xs">
          <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
            {TOUCH_KINDS.map(([k, label, I]) => (
              <button key={k} onClick={() => setKind(k)} title={label}
                className={cls("px-2 py-1.5 flex items-center gap-1", kind === k ? "bg-blue-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50")}>
                <I size={13} />{kind === k && <span className="font-medium">{label}</span>}
              </button>
            ))}
          </div>
          <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden">
            {[["out", "we reached out"], ["in", "they came to us"]].map(([k, l]) => (
              <button key={k} onClick={() => setDir(k)} className={cls("px-2.5 py-1.5 font-medium", dir === k ? "bg-slate-700 text-white" : "bg-white text-slate-500 hover:bg-slate-50")}>{l}</button>
            ))}
          </div>
          <span className="flex items-center gap-1.5 text-slate-400">with
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="who?"
              className="border-0 border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none bg-transparent text-slate-700 font-medium w-28 py-0.5" />
          </span>
          {/* WHICH PROJECT. Only worth asking when there is a choice: with
              one live project it is already the answer, and with none this
              conversation is what may create one. */}
          {liveHere.length > 0 && (
            <span className="flex items-center gap-1.5 text-slate-400">about
              <select value={dealF} onChange={(e) => setDealF(e.target.value)}
                title="Which project this conversation was about"
                className={cls("border-0 border-b border-dashed focus:border-blue-500 focus:outline-none bg-transparent font-medium py-0.5 max-w-[11rem] truncate cursor-pointer",
                  dealF ? "border-slate-300 text-slate-700" : "border-amber-300 text-amber-700")}>
                <option value="">the account (no one project)</option>
                {liveHere.map((x) => <option key={x.id} value={x.id}>{dealProduct(x) || x.did}</option>)}
              </select>
            </span>
          )}
          <span className="flex items-center gap-1.5 text-slate-400">
            <Clock size={12} />
            <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)}
              className="border-0 bg-transparent text-slate-600 focus:outline-none font-mono text-[11px] w-44" />
          </span>
          <button onClick={() => setMore(!more)} className="text-blue-600 hover:underline">{more ? "▾ less" : "▸ detail, link, minutes"}</button>
          <span className="text-slate-300 ml-auto font-mono">{touches ? touches.length + " on record" : "…"}</span>
        </div>

        {more && (
          <div className="space-y-2 mt-3 border-t border-slate-100 pt-3">
            <TA value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-24"
              placeholder="Everything worth keeping. Paste a transcript here and the write-up will use all of it." />
            <div className="grid sm:grid-cols-2 gap-2">
              <div><p className="text-[11px] text-slate-400 mb-1">Link</p><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Fireflies / Meet recording / the mail thread" /></div>
              <div>
                <p className="text-[11px] text-slate-400 mb-1">Saved in Drive as</p>
                <div className="flex gap-2">
                  <Input value={driveFile} onChange={(e) => setDriveFile(e.target.value)} placeholder="2026-08-14_MoM_pricing.docx" />
                  <Btn size="sm" disabled={!driveFile.trim()} onClick={async () => {
                    setCheckMsg("checking…");
                    try {
                      const r = await fetch("/api/drive?action=verify&name=" + encodeURIComponent(driveFolderName(c)) + "&file=" + encodeURIComponent(driveFile.trim())).then((x) => x.json());
                      setCheckMsg(r.found ? "✓ found in " + (r.matches[0] || {}).where : "✗ not in the folder — did it save?");
                    } catch (e) { setCheckMsg("could not check"); }
                  }}>Check</Btn>
                </div>
                {checkMsg && <p className="text-[11px] text-slate-500 mt-1">{checkMsg}</p>}
              </div>
            </div>
          </div>
        )}
        {err && <p className="text-xs text-red-600 mt-2">{err}</p>}
      </div>

      {/* ── commitments ── */}
      {commits.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <SectionTitle right={<span className="text-xs text-slate-400">{openCommits.length} open{overdue.length ? " · " + overdue.length + " overdue" : ""}</span>}>Commitments</SectionTitle>
          {["us", "them"].map((side) => {
            const list = commits.filter((x) => x.side === side && x.status === "open");
            if (!list.length) return null;
            return (
              <div key={side} className="mb-3">
                <Lbl>{side === "us" ? "We promised" : "They promised"}</Lbl>
                <div className="space-y-1.5 mt-1.5">
                  {list.map((cm) => {
                    const late = cm.due && cm.due < todayStr();
                    const owner = users.find((u) => u.id === cm.ownerId);
                    return (
                      <div key={cm.id} className={cls("flex items-center gap-2 text-sm border rounded-md px-3 py-2", late ? "border-red-200 bg-red-50/40" : "border-slate-200")}>
                        <span className={cls("w-1.5 h-1.5 rounded-full flex-none", late ? "bg-red-500" : "bg-slate-300")} />
                        <span className="mr-auto text-slate-800">{cm.what}
                          {cm.certainty === "implied" && <span className="text-[10px] text-slate-400 uppercase ml-1.5">implied</span>}</span>
                        {cm.toWhom && <span className="text-xs text-slate-400">to {cm.toWhom}</span>}
                        {owner && <Avatar name={owner.name} size="sm" />}
                        {cm.due && <span className={cls("text-xs font-mono", late ? "text-red-600 font-semibold" : "text-slate-400")}>{fmtDate(cm.due)}</span>}
                        {side === "us" && !cm.taskId && <Btn size="sm" onClick={() => commitToTask(cm)}><Plus size={11} /> Task</Btn>}
                        <Btn size="sm" onClick={() => closeCommit(cm, "kept")}><Check size={11} /></Btn>
                        <button onClick={() => closeCommit(cm, "missed")} className="text-slate-300 hover:text-red-500 text-xs">missed</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {commits.some((x) => x.status !== "open") && (
            <p className="text-[11px] text-slate-400 mt-2">
              Closed: {commits.filter((x) => x.status === "kept").length} kept · {commits.filter((x) => x.status === "missed").length} missed
            </p>
          )}
        </div>
      )}

      {/* ── the timeline: a feed with a rail, newest first ── */}
      {(touches || []).length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <SectionTitle>Every touch, newest first</SectionTitle>
          {delErr && <p className="text-xs text-red-600 mb-2 flex items-center gap-1.5"><AlertCircle size={13} /> {delErr}</p>}
          <div className="relative">
            <div className="absolute left-[15px] top-2 bottom-2 w-px bg-slate-200" />
            <div className="space-y-4">
              {(touches || []).map((t) => {
                const w = t.ai || {};
                const by = users.find((u) => u.id === t.author);
                const kd = TOUCH_KINDS.find((x) => x[0] === t.kind);
                const KI = kd ? kd[2] : ClipboardList;
                const inbound = t.direction === "in";
                return (
                  <div key={t.id} className="relative pl-11">
                    <span className={cls("absolute left-0 top-0.5 w-8 h-8 rounded-full flex items-center justify-center border-2 bg-white",
                      inbound ? "border-green-300 text-green-600" : "border-slate-200 text-slate-400")}>
                      <KI size={14} />
                    </span>
                    <div className={cls("border rounded-xl px-4 py-3", inbound ? "border-green-200 bg-green-50/30" : "border-slate-200")}>
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-slate-900 mr-auto">{t.subject || w.title || (kd ? kd[1] : "Touch")}</span>
                        {w.temperature && <Chip color={w.temperature === "hot" ? "red" : w.temperature === "cold" ? "blue" : "amber"}>{w.temperature}</Chip>}
                        <span className="text-[11px] font-mono text-slate-400 flex-none">{fmtDate(t.at)} · {fmtTime(t.at)}</span>
                        {armDel === t.id
                          ? <span className="flex items-center gap-1.5 flex-none">
                              <Btn size="sm" kind="danger" className="" title="Delete this log entry permanently"
                                disabled={deleting === t.id} onClick={() => removeTouch(t)}>
                                {deleting === t.id ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Delete
                              </Btn>
                              <button onClick={() => setArmDel(null)} className="text-[11px] text-slate-400 hover:underline">cancel</button>
                            </span>
                          : <button onClick={() => { setArmDel(t.id); setDelErr(""); }} title="Delete this log entry"
                              className="text-slate-300 hover:text-red-600 flex-none"><Trash2 size={13} /></button>}
                      </div>
                      {/* Armed. Say what survives BEFORE it is gone — the
                          tasks and promises raised from a write-up are
                          separate records somebody may already be working,
                          and finding that out afterwards is the bad way. */}
                      {armDel === t.id && (() => {
                        const left = (commits || []).filter((x) => x.activityId === t.id).length;
                        return (
                          <p className="text-[11px] text-red-700 mt-1 leading-relaxed">
                            Deletes this entry and its write-up, for everyone, with no undo.
                            {left > 0
                              ? " The " + left + " promise" + (left === 1 ? "" : "s") + " raised from it stay, as do any tasks"
                              : " Any tasks raised from it stay"} — remove those from My Tasks if they are duplicates too.
                          </p>
                        );
                      })()}
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {inbound ? "they came to us" : "we reached out"}
                        {by ? " · " + by.name : ""}{t.contactName ? (inbound ? " ← " : " → ") + t.contactName : ""}
                        {/* which project — said plainly, because "the
                            account" and "the UPS dongle" are different
                            conversations and the list used to show both
                            the same way */}
                        {t.dealId
                          ? <span className="text-slate-500"> · {dealLabel(t.dealId) || "a project"}</span>
                          : liveHere.length > 1 ? <span className="text-amber-600"> · the account</span> : null}
                        {t.source === "inbox" ? " · from the mailbox" : ""}
                        {t.link && <a href={t.link} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline ml-1.5">source ↗</a>}
                      </p>
                      {w.summary && <p className="text-[13px] text-slate-700 mt-1.5 leading-relaxed">{w.summary}</p>}
                      {!w.summary && t.body && t.body !== t.subject && <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed line-clamp-2">{t.body}</p>}
                      {(w.ourCommitments || w.challenges || w.clientSaid) && (
                        <button onClick={() => setOpen(open === t.id ? null : t.id)} className="text-xs text-blue-600 hover:underline mt-1.5">
                          {open === t.id ? "▾ hide the write-up" : "▸ full write-up"}
                        </button>
                      )}
                      {/* A note with no write-up on it — filed with plain
                          Log, or filed after the write-up failed. The text
                          is already saved, so the AI can be pointed at it
                          again without anybody pasting the transcript
                          twice. This is the door back for the minutes that
                          went in raw. */}
                      {!w.title && !w.summary && (
                        <button onClick={() => rerun(t)} disabled={!!rerunning}
                          className="text-xs text-blue-600 hover:underline mt-1.5 flex items-center gap-1 disabled:text-slate-300">
                          {rerunning === t.id ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
                          {rerunning === t.id ? "reading it…" : "run the write-up — pull out the tasks and promises"}
                        </button>
                      )}
                      {open === t.id && (
                        <div className="mt-2.5 space-y-2.5 border-t border-slate-100 pt-2.5">
                          {(w.clientSaid || []).length > 0 && (<div><Lbl>What the client said</Lbl>{w.clientSaid.map((x, i) => <p key={i} className="text-sm text-slate-700 py-0.5">• {x}</p>)}</div>)}
                          {(w.ourCommitments || []).length > 0 && (<div><Lbl>We promised</Lbl>{w.ourCommitments.map((x, i) => <p key={i} className="text-sm text-slate-700 py-0.5">• {x.what}{x.due ? " — by " + fmtDate(x.due) : ""}</p>)}</div>)}
                          {(w.theirCommitments || []).length > 0 && (<div><Lbl>They promised</Lbl>{w.theirCommitments.map((x, i) => <p key={i} className="text-sm text-slate-700 py-0.5">• {x.what}{x.due ? " — by " + fmtDate(x.due) : ""}</p>)}</div>)}
                          {(w.challenges || []).length > 0 && (<div><Lbl>Objections — and how they went</Lbl>{w.challenges.map((x, i) => (
                            <p key={i} className="text-sm text-slate-700 py-0.5"><Chip color={x.status === "solved" ? "green" : x.status === "watch" ? "amber" : "red"}>{x.status}</Chip> {x.challenge}{x.action && <span className="text-slate-500"> → {x.action}</span>}</p>))}</div>)}
                          {(w.ideas || []).length > 0 && (<div><Lbl>Ideas credited</Lbl>{w.ideas.map((x, i) => (
                            <p key={i} className="text-sm text-slate-700 py-0.5"><Chip color="purple">{x.by || "?"}</Chip> {x.idea} {x.value && <span className="font-mono text-xs text-purple-600">·{x.value}/5</span>}</p>))}</div>)}
                          {(w.decisions || []).length > 0 && (<div><Lbl>Decided</Lbl>{w.decisions.map((x, i) => <p key={i} className="text-sm text-slate-700 py-0.5">• {x.what}</p>)}</div>)}
                          {w.nextStep && w.nextStep.what && (<div><Lbl>Next step</Lbl><p className="text-sm text-slate-700">{w.nextStep.what}{w.nextStep.when ? " — by " + fmtDate(w.nextStep.when) : ""}</p></div>)}
                          {w.risk && <p className="text-xs text-red-600">Risk: {w.risk}</p>}
                          <details><summary className="text-xs text-slate-400 cursor-pointer">The note as it was written</summary><p className="text-xs text-slate-500 whitespace-pre-wrap mt-1">{t.body}</p></details>
                          <Btn size="sm" disabled={busy} onClick={() => makeDraft(t)}><Sparkles size={12} /> Draft the follow-up</Btn>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {touches && touches.length === 0 && (
        <Empty icon={Phone} title={"Nothing logged with " + c.name + " yet"}
          sub="Every call, mail and meeting belongs here — it is what the account remembers when someone else picks it up." />
      )}

      {draft && (
        <Modal title="Follow-up draft" onClose={() => setDraft(null)} wide
          footer={<Btn kind="primary" onClick={() => setDraft(null)}>Close</Btn>}>
          {draft.skip ? <p className="text-sm text-amber-700">{draft.skip}</p> : (
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5"><Lbl className="mr-auto">Email</Lbl>
                  <Btn size="sm" onClick={() => navigator.clipboard?.writeText("Subject: " + draft.subject + "\n\n" + draft.email)}><Copy size={12} /> Copy</Btn>
                </div>
                <p className="text-sm font-medium text-slate-800 mb-1">{draft.subject}</p>
                <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">{draft.email}</p>
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1.5"><Lbl className="mr-auto">WhatsApp</Lbl>
                  <Btn size="sm" onClick={() => navigator.clipboard?.writeText(draft.whatsapp)}><Copy size={12} /> Copy</Btn>
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">{draft.whatsapp}</p>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

/* ============================================================
   DRIVE INTELLIGENCE — "re-analyse how it's moving" per company
   ============================================================ */

function DriveIntel({ me, company: c, data, saveCompanies }) {
  const { companies } = data;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const intel = c.plan && c.plan.driveIntel;

  const analyse = async () => {
    setBusy(true); setErr("");
    try {
      const l = await drive.list(driveFolderName(c));
      const sys = [
        "You are the Drive-intelligence analyst on the Elecbits Sales OS. From the company record and its Drive folder listing, say how this account is ACTUALLY moving — blunt, factual, no praise.",
        "COMPANY: " + JSON.stringify({ name: c.name, cid: c.cid, potential: c.potential, activity: (c.activity || []).slice(-6).map((a) => a.text) }),
        "DRIVE FOLDER (" + driveFolderName(c) + "): " + JSON.stringify((l.files || []).map((f) => ({ name: f.name, modified: f.modified }))) + (l.error ? " (Drive error: " + l.error + ")" : ""),
        "An empty folder for an active account is itself a finding — quotes, RFQs and MoMs should leave artifacts.",
        "Reply ONLY: INTEL_JSON {\"stands\":\"WHERE IT STANDS — 2-3 sentences\",\"moving\":\"HOW IT IS MOVING — 2-3 sentences\",\"risks\":\"RISKS / BLOCKERS — 1-3 sentences\",\"next\":\"NEXT MOVES — who must do what\"}",
      ].join("\n");
      const reply = await askClaude(sys, [{ role: "user", content: "Analyse it." }]);
      const v = extractMarkedJSON(reply, "INTEL_JSON");
      if (!v) throw new Error("no intel");
      saveCompanies(companies.map((x) => x.id === c.id ? { ...x, plan: { ...(x.plan || {}), driveIntel: { ...v, at: nowTS(), by: me.id } } } : x));
    } catch (e) { setErr("Analysis failed — check the AI/Drive connection."); }
    setBusy(false);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <SectionTitle right={<Btn size="sm" kind="primary" disabled={busy} onClick={analyse}>{busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Re-analyse how it's moving</Btn>}>Drive intelligence</SectionTitle>
      <p className="text-xs text-slate-500 mb-3">The OS reads this company's folder and tells you what's going on — artifacts are the truth, claims are not.</p>
      {err && <p className="text-xs text-red-600 mb-2">{err}</p>}
      {!intel && !busy && <p className="text-sm text-slate-400">Not analysed yet.</p>}
      {intel && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3 text-sm text-slate-700">
          {[["WHERE IT STANDS", intel.stands], ["HOW IT IS MOVING", intel.moving], ["RISKS / BLOCKERS", intel.risks], ["NEXT MOVES", intel.next]].map(([h, t]) => t && (
            <div key={h}><p className="text-xs font-bold text-slate-500 tracking-wide mb-0.5">{h}</p><p>{t}</p></div>
          ))}
          <p className="text-xs text-slate-400">analysed {fmtDate(intel.at)}</p>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   PROJECT-ID APPLICATION — sales.requests → core.intake → ULM
   ============================================================ */

/* ============================================================
   THE RFQ LINK — requirement gathering the client does for you.
   The salesperson picks what Elecbits will share back (Quote /
   LLD, with effort, time and cost), creates a link, and sends it.
   The client's browser talks only to /api/rfq. (24-rfq-links.sql)
   ============================================================ */

const RFQ_SERVICES = ["PCB design", "Firmware", "Enclosure / mechanical", "Certification", "Assembly / EMS", "Box build", "Complete product (ODM)"];
/* The token IS the link: sales.rfq_links.id, a v4 uuid, unguessable, and the
   only thing the client's browser ever presents. */
const rfqUrl = (id) => window.location.origin + "/#rfq/" + id;
/* rfq_links.deal_id is the deal's uuid; the human-readable code lives on the
   deal itself (EB-C-26-0007-D01). */
const dealCodeOf = (data, dealId) => {
  const d = (data.deals || []).find((x) => x.id === dealId);
  return d ? d.did : "";
};

/* Every RFQ link ever generated, across the whole book — who it went to,
   whether the client opened it, and the filled form when it came back. */
function RfqsView({ me, data, openCompany }) {
  const { users, companies, rfq, refreshRfq, rfqCheckedAt } = data;
  const [statusF, setStatusF] = useState("all");
  const [open, setOpen] = useState("");     // expanded link id
  const [copied, setCopied] = useState(""); // link id just copied
  const [checking, setChecking] = useState(false);
  const recheck = async () => { setChecking(true); if (refreshRfq) await refreshRfq(); setChecking(false); };
  // A token is a bearer credential with no expiry: whoever holds the URL can
  // read the deal's IDs and submit. Forwarded outside the client, or the deal
  // dies — you need a way to switch it off. `closed` is refused by /api/rfq
  // on both read and write; the answers already given are kept.
  const closeLink = async (l) => {
    if (!window.confirm("Close this RFQ link?\n\nThe URL stops working for the client immediately. Everything they already filled in is kept on the record.")) return;
    const shut = { ...l, status: "closed" };
    if (await saveRfqLink(shut)) data.setRfq((data.rfq || []).map((x) => (x.id === l.id ? shut : x)));
    else window.alert("Could not close the link — check the connection and try again.");
  };
  const list = (rfq || [])
    .filter((l) => statusF === "all" || l.status === statusF)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const compOf = (l) => companies.find((c) => c.id === l.companyId);
  const F = ({ label, v }) => v ? <p className="text-sm"><span className="font-semibold text-slate-600">{label}:</span> <span className="text-slate-800">{v}</span></p> : null;
  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-auto flex items-center gap-2"><FileText size={18} className="text-blue-600" /> RFQs</h1>
        <Btn size="sm" disabled={checking} onClick={recheck}>
          {checking ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />} Check now
        </Btn>
        <div className="flex rounded-md border border-slate-300 overflow-hidden">
          {[["all", "All"], ["created", "Sent"], ["opened", "Opened"], ["submitted", "Input received"]].map(([k, l]) => (
            <button key={k} onClick={() => setStatusF(k)} className={cls("px-2.5 py-1 text-xs font-medium", statusF === k ? "bg-blue-600 text-white" : "bg-white text-slate-600 hover:bg-slate-100")}>{l}</button>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-500 mb-3">
        Every requirement link generated from a company page. Your job: get them filled — chase the ones stuck on “sent”.
        <span className="text-slate-400"> The client fills this in their own browser, so this page re-checks every minute and whenever you come back to the tab{rfqCheckedAt ? " — last checked " + new Date(rfqCheckedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : ""}.</span>
      </p>
      {list.length === 0 ? (
        <Empty icon={FileText} title="No RFQ links yet" sub="Create one from any company page — the client fills in the requirement themselves." />
      ) : (
        <div className="space-y-2">
          {list.map((l) => {
            const c = compOf(l);
            const by = users.find((u) => u.id === l.createdBy);
            const r = l.response || {};
            // The same live status the company RFQ tab shows: journey + fill %.
            const total = Number(r._total) || 9;
            const answered = l.status === "submitted" ? total : Math.min(Number(r._answered) || 0, total);
            const pct = Math.round((answered / total) * 100);
            const stageN = l.status === "submitted" ? 3 : answered > 0 ? 2 : l.status === "opened" ? 1 : 0;
            return (
              <div key={l.id} className="bg-white border border-slate-200 rounded-xl px-4 py-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <Chip color={l.status === "closed" ? "slate" : l.status === "submitted" ? "green" : stageN === 2 ? "amber" : l.status === "opened" ? "purple" : "blue"}>
                    {l.status === "closed" ? "CLOSED" : l.status === "submitted" ? "SUBMITTED"
                      : answered >= total ? "ANSWERED, NOT SENT"
                      : stageN === 2 ? "FILLING · " + pct + "%" : l.status === "opened" ? "OPENED" : "SENT"}
                  </Chip>
                  {r._sanction && <Chip color="purple"><Rocket size={11} /> SANCTION APPLIED</Chip>}
                  <button onClick={() => c && openCompany(c.id)} className="font-medium text-sm text-slate-900 hover:text-blue-700">{c ? c.name : "?"}</button>
                  {l.contactName && <span className="text-xs text-slate-500">→ {l.contactName}</span>}
                  <span className="mr-auto" />
                  {by && <span className="text-xs text-slate-400 flex items-center gap-1"><Avatar name={by.name} size="sm" /> {by.name}</span>}
                  <span className="text-[11px] font-mono text-slate-400">{fmtDate(l.createdAt)}</span>
                  {/* Always copyable: the chat stays live after submission to
                      carry the client through the sanctioning stage, so a
                      submitted link is exactly the one they may need resent. */}
                  <button onClick={() => { navigator.clipboard?.writeText(rfqUrl(l.id)); setCopied(l.id); setTimeout(() => setCopied(""), 1500); }}
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1"><Copy size={11} /> {copied === l.id ? "copied!" : "copy link"}</button>
                  {l.status !== "closed" && (
                    <button onClick={() => closeLink(l)} title="Stop this link working — everything already filled in is kept"
                      className="text-xs text-slate-400 hover:text-red-600 flex items-center gap-1"><XCircle size={11} /> close</button>
                  )}
                  {answered > 0 && (
                    <Btn size="sm" onClick={() => setOpen(open === l.id ? "" : l.id)}>{open === l.id ? "hide answers" : "view answers"}</Btn>
                  )}
                </div>
                {/* journey strip: sent → opened → filling → submitted */}
                <div className="flex items-center gap-1.5 mt-2.5">
                  {["Sent", "Opened", "Filling", "Submitted"].map((s, i) => (
                    <React.Fragment key={s}>
                      <span className={cls("text-[10px] font-semibold uppercase tracking-wide", i <= stageN ? "text-blue-700" : "text-slate-300")}>{s}</span>
                      {i < 3 && <span className={cls("h-px flex-1", i < stageN ? "bg-blue-400" : "bg-slate-200")} />}
                    </React.Fragment>
                  ))}
                </div>
                <div className="flex items-center gap-2.5 mt-2">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={cls("h-full", l.status === "submitted" ? "bg-green-500" : "bg-blue-500")} style={{ width: pct + "%" }} />
                  </div>
                  <span className="text-[10.5px] font-mono text-slate-500 tabular-nums">{answered}/{total} answered</span>
                </div>
                {/* What this link is bound to — the trace line. The token is
                    the link's own id: it is what /api/rfq is called with, and
                    what the sanction application records as rfq_link. */}
                <p className="text-[10.5px] font-mono text-slate-400 mt-1.5">
                  {[c && c.cid, l.dealId && dealCodeOf(data, l.dealId), "token " + String(l.id).slice(0, 8)].filter(Boolean).join(" · ")}
                </p>
                {l.status === "submitted" && (
                  <p className="text-xs text-slate-500 mt-1.5 line-clamp-1">{r.need || ""}</p>
                )}
                {open === l.id && answered > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
                    <div className="sm:col-span-2"><F label="Requirement" v={r.need} /></div>
                    <F label="Services" v={(r.services || []).join(", ")} />
                    <F label="Quantity" v={r.qty} />
                    <F label="Timeline" v={r.timeline} />
                    <F label="Budget" v={r.budget} />
                    <F label="Can share" v={(r.docs || []).join(", ")} />
                    <F label="Notes" v={r.notes} />
                    <div className="sm:col-span-2 text-[11px] text-slate-400 mt-1">
                      From {r.name || "?"}{r.email ? " · " + r.email : ""}{r.phone ? " · " + r.phone : ""}
                      {l.status === "submitted" ? " · submitted " + fmtDate(l.submittedAt) : " · still filling, " + answered + "/" + total + " so far"}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RfqLinkRow({ l }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const r = l.response || {};
  // Same live reading as the RFQ tab and the pipeline: a client 8 answers in
  // is "filling", not "awaiting input" — this card sits on the Overview and
  // must not contradict the tab beside it.
  const total = Number(r._total) || 9;
  const answered = l.status === "submitted" ? total : Math.min(Number(r._answered) || 0, total);
  return (
    <div className="border border-slate-200 rounded-md px-3 py-2 text-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <Chip color={l.status === "submitted" ? "green" : answered > 0 ? "amber" : l.status === "opened" ? "purple" : "slate"}>
          {l.status === "submitted" ? "input received"
            : answered > 0 ? "filling · " + Math.round((answered / total) * 100) + "%"
            : l.status === "opened" ? "opened — awaiting input" : "sent, not opened yet"}
        </Chip>
        {r._sanction && <Chip color="purple"><Rocket size={11} /> sanction applied</Chip>}
        <span className="text-slate-800 mr-auto">{l.title || "RFQ"}{l.contactName ? " → " + l.contactName : ""}</span>
        {answered > 0 && (
          <button onClick={() => setOpen(!open)} className="text-xs text-blue-600 hover:underline">{open ? "hide" : "view"} input</button>
        )}
        <button onClick={() => { navigator.clipboard?.writeText(rfqUrl(l.id)); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="text-xs text-blue-600 hover:underline flex items-center gap-1"><Copy size={11} /> {copied ? "copied!" : "copy link"}</button>
        <span className="text-[11px] font-mono text-slate-400">{fmtDate(l.createdAt)}</span>
      </div>
      {open && answered > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-2 space-y-1 text-[13px]">
          {r.need && <p><span className="font-semibold text-slate-600">Need:</span> {r.need}</p>}
          {(Array.isArray(r.services) ? r.services : []).length > 0 && <p><span className="font-semibold text-slate-600">Services:</span> {r.services.join(", ")}</p>}
          <p className="text-xs text-slate-500 font-mono">{[r.qty && "qty " + r.qty, r.timeline && "when: " + r.timeline, r.budget && "budget: " + r.budget].filter(Boolean).join(" · ")}</p>
          {(Array.isArray(r.docs) ? r.docs : []).length > 0 && <p className="text-xs text-slate-500">Can share: {r.docs.join(", ")}</p>}
          {r.notes && <p className="text-xs text-slate-500">{r.notes}</p>}
          <p className="text-[11px] text-slate-400">
            From {r.name || "?"}{r.email ? " · " + r.email : ""}{r.phone ? " · " + r.phone : ""}
            {l.status === "submitted" ? " · submitted " + fmtDate(l.submittedAt) : " · still filling, " + answered + "/" + total}
          </p>
        </div>
      )}
    </div>
  );
}

function RfqLinkModal({ me, data, company, deal, onClose, saveDeals }) {
  const { deals, rfq, setRfq } = data;
  const [contact, setContact] = useState(company.contactPerson || "");
  const [note, setNote] = useState("");
  const [made, setMade] = useState(null); // the created link id
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Which deal the token binds to is the whole point of the link — the
  // client's answers land on THIS deal — so it is chosen, not guessed.
  // Live deals only (a closed-won deal must never collect a new RFQ), the
  // caller's suggestion first, then most recently worked.
  const live = deals.filter((d) => d.companyId === company.id && !d.lost && d.stage !== "po")
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  const [dealId, setDealId] = useState(
    (deal && live.some((d) => d.id === deal.id) ? deal.id : (live[0] ? live[0].id : "")));
  const bound = deals.find((d) => d.id === dealId) || null;

  const create = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    const l = { id: uid(), companyId: company.id, dealId: dealId || "", title: "RFQ — " + company.name,
      offer: [], note: note.trim(), contactName: contact.trim(), status: "created", createdBy: me.id, createdAt: nowTS() };
    // The row IS the link. If it did not save there is nothing at the other
    // end of that URL — say so instead of handing over a dead link.
    const saved = await saveRfqLink(l);
    if (!saved) {
      setBusy(false);
      setErr("The link could not be created — nothing was saved, so don't send anything yet. Check your connection (and that 24-rfq-links.sql has run), then try again.");
      return;
    }
    setRfq([l, ...(rfq || [])]);
    // An RFQ in flight IS the rfq phase — recorded like any other move.
    if (bound && !bound.lost && ["cold", "warm"].includes(bound.temperature || "cold")) {
      setTemperature(bound.id, { from: bound.temperature || "cold", to: "rfq", kind: "conversion",
        why: "RFQ link sent" + (contact.trim() ? " to " + contact.trim() : "") + " — the requirement is being gathered", decided: "human", by: me.id });
      saveDeals(deals.map((x) => (x.id === bound.id ? { ...x, temperature: "rfq", temperatureAt: nowTS(), temperatureWhy: "RFQ link sent", updatedAt: nowTS(),
        tempHistory: [...(x.tempHistory || []), { from: bound.temperature || "cold", to: "rfq", why: "RFQ link sent", decided: "human", at: nowTS() }] } : x)));
    }
    setBusy(false);
    setMade(l.id);
  };

  return (
    <Modal title={"RFQ link — " + company.name} onClose={onClose}
      footer={made
        ? <Btn kind="primary" onClick={onClose}>Done</Btn>
        : <>
            <Btn onClick={onClose}>Cancel</Btn>
            <Btn kind="primary" disabled={busy} onClick={create}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Create the link
            </Btn>
          </>}>
      {made ? (
        <div className="text-center py-6">
          <CheckCircle2 size={30} className="mx-auto text-green-600 mb-2" />
          <p className="text-sm font-semibold text-slate-800 mb-1">The link is live</p>
          <p className="font-mono text-xs text-blue-700 break-all mb-3">{rfqUrl(made)}</p>
          <Btn kind="primary" onClick={() => { navigator.clipboard?.writeText(rfqUrl(made)); setCopied(true); }}><Copy size={14} /> {copied ? "Copied!" : "Copy link"}</Btn>
          <p className="text-xs text-slate-400 mt-3 max-w-sm mx-auto">Send it to {contact.trim() || "the client"} on WhatsApp or mail — your only job is getting it filled. You'll see “opened” and “input received” on the company page and the pipeline card.</p>
          <p className="font-mono text-[11px] text-slate-400 mt-2">{[company.cid && "Client " + company.cid, bound && bound.did && "Deal " + bound.did, "token " + String(made).slice(0, 8)].filter(Boolean).join(" · ")}</p>
          <p className="text-[11px] text-slate-400 mt-0.5 max-w-sm mx-auto">The link carries these IDs — everything the client fills lands on this deal, and the form's last stage walks them into applying for project sanctioning.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">The client gets a chat that walks them through their requirement — it tells them what Elecbits will share back as they fill it. You just get this link filled.</p>
          <Field label="Which deal do these answers belong to?" hint={live.length ? "The link carries this deal's ID; everything the client fills lands on it." : "No open deal on this company — the answers will land on the company only, until you open one."}>
            <Sel value={dealId} onChange={(e) => setDealId(e.target.value)} disabled={!live.length}>
              {!live.length && <option value="">— no open deal —</option>}
              {live.map((d) => <option key={d.id} value={d.id}>{d.did} · {fmtINRc(d.value)} · {(d.temperature || "cold").toUpperCase()}</option>)}
            </Sel>
          </Field>
          <Field label="Send to (client contact)"><Input value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
          <Field label="A line to open the chat with (optional)"><TA value={note} onChange={(e) => setNote(e.target.value)} className="min-h-14" placeholder="e.g. Great speaking today, Rahul — this takes two minutes." /></Field>
          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>
      )}
    </Modal>
  );
}

/* The public page at #rfq/<id> — a CHAT, not a form. A scripted
   conversation asks one thing at a time, tells the client what Elecbits
   will share back along the way, and files the answers through /api/rfq.
   Deterministic (no AI call from a public page), so it never stalls.

   The link carries the official Client ID and Deal ID — whatever the
   client fills lands against that deal. And submission is not the end:
   the chat STAYS ACTIVE afterwards, asking only the basics and steering
   to the form's LAST stage — applying for project sanctioning, which is
   filed into the same ULM pipe the in-app application uses. */
function RfqPublicPage({ token }) {
  const [link, setLink] = useState(null);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [msgs, setMsgs] = useState([]);     // {who:'bot'|'me', text}
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const [picks, setPicks] = useState([]);   // multi-select buffer for chip steps
  const [phase, setPhase] = useState("form");   // form → post → done
  const [postStep, setPostStep] = useState(0);
  const [sanctioned, setSanctioned] = useState(false);
  const f = useRef({ name: "", email: "", phone: "", need: "", qty: "", timeline: "", budget: "", notes: "", services: [], docs: [] });
  const pf = useRef({ projectName: "", kickoff: "", decider: "" });
  const bodyRef = useRef(null);

  const POST_STEPS = [
    { key: "projectName", ask: "What should we call this project internally? A short working name is perfect.", placeholder: "e.g. Patient monitor v1", skip: true },
    { key: "kickoff", ask: "If the commercials line up, when would you want to kick off?", placeholder: "e.g. first week of October", skip: true },
    { key: "decider", ask: "And who signs off on this on your side?", placeholder: "name / role", skip: true },
  ];

  const STEPS = [
    { key: "name", ask: "First things first — what should we call you?", type: "text", placeholder: "Your name" },
    { key: "need", ask: (v) => "Nice to meet you, " + v.name + "! Tell us what you need built or supplied — what it does, key specs, standards, anything that matters. The more you give us, the sharper our answer.", type: "textarea", placeholder: "Describe the product or work…" },
    { key: "services", ask: () => "Got it. Which of these does it involve? Pick all that apply.", type: "chips", options: RFQ_SERVICES },
    { key: "qty", ask: () => "How many units are we talking? A rough number is fine.", type: "text", placeholder: "e.g. 500 units, pilot of 20", skip: true },
    { key: "timeline", ask: () => "When do you need it? (Once you finish here, the Elecbits team reviews this and comes back with a detailed quotation — and a low-level design document where design work is involved.)", type: "text", placeholder: "e.g. pilot by November", skip: true },
    { key: "budget", ask: () => "Do you have a budget range in mind? Skip this if you'd rather not say.", type: "text", placeholder: "e.g. ₹8-10 lakh for the pilot", skip: true },
    { key: "docs", ask: () => "What can you share with us to speed things up?", type: "chips", options: ["Specifications", "BOM", "Drawings / CAD", "Reference sample", "Nothing yet"] },
    { key: "contact", ask: () => "Almost done. Where should we reach you — email, phone or WhatsApp?", type: "text", placeholder: "email and/or phone" },
    { key: "notes", ask: () => "Anything else we should know before we get to work?", type: "textarea", placeholder: "optional", skip: true },
  ];

  useEffect(() => {
    fetch("/api/rfq?id=" + encodeURIComponent(token)).then((r) => r.json())
      .then((j) => {
        if (j.error) { setErr(j.error); return; }
        setLink(j);
        setSanctioned(!!j.sanction);
        if (j.submitted) {
          setSent(true);
          if (j.sanction) { setPhase("done"); return; }
          // The requirement is in but the form isn't finished: the chat
          // stays active, basics only, heading for the sanctioning stage.
          // Anything they already answered in this stage is restored too.
          setPhase("post");
          const sp = j.savedPost;
          if (sp && sp.answers) pf.current = { ...pf.current, ...sp.answers };
          const at = sp ? Math.max(0, Math.min(sp.step, POST_STEPS.length)) : 0;
          setPostStep(at);
          setMsgs([
            { who: "bot", text: "Welcome back" + (j.respondent ? ", " + j.respondent : "") + " — we already have your requirement" + (j.company ? " for " + j.company : "") + ", and the Elecbits team is on it." },
            { who: "bot", text: at > 0
              ? "We were partway through the last stage — applying for project sanctioning. I kept your answers; let's finish it."
              : "One stage of this form is left: applying for project sanctioning. Elecbits' leadership reviews the application and allocates the project team. A couple of basics first." },
            { who: "bot", text: at < POST_STEPS.length
              ? POST_STEPS[at].ask
              : "That's everything — apply for project sanctioning below and it goes straight to Elecbits' leadership." },
          ]);
          return;
        }
        // Half-finished and coming back: the token remembers. Restore what
        // they typed and resume at the first unanswered question rather than
        // making them do the whole thing again.
        const saved = j.saved;
        if (saved && saved.answered > 0) {
          f.current = { ...f.current, ...(saved.answers || {}) };
          // Replay the conversation, not just the answers: being told "I kept
          // everything you said" without being shown it leaves the client
          // unable to check it or spot a typo.
          const replay = [];
          for (let i = 0; i < Math.min(saved.answered, STEPS.length); i++) {
            const s = STEPS[i];
            const q = s.ask;
            replay.push({ who: "bot", text: typeof q === "function" ? q(f.current) : q });
            const v = s.key === "contact"
              ? [f.current.email, f.current.phone].filter(Boolean).join(" · ")
              : Array.isArray(f.current[s.key]) ? f.current[s.key].join(", ") : f.current[s.key];
            replay.push({ who: "me", text: v || "(skipped)" });
          }
          const done = saved.answered >= STEPS.length;
          setStep(done ? STEPS.length : saved.answered);
          setMsgs([
            { who: "bot", text: "Welcome back" + (j.respondent ? ", " + j.respondent : "") + " — here's everything you'd already told us" + (j.company ? " about " + j.company + "'s requirement" : "") + "." },
            ...replay,
            { who: "bot", text: done
              ? "You'd answered everything last time but hadn't sent it yet. Hit send and it goes straight to the Elecbits team."
              : (() => { const q = STEPS[saved.answered].ask; return typeof q === "function" ? q(f.current) : q; })() },
          ]);
          return;
        }
        const hello = [
          { who: "bot", text: "Hi! You're talking to Elecbits" + (j.company ? " about " + j.company + "'s requirement" : "") + ". This takes about two minutes, and at the end our team gets everything they need to come back to you properly." },
          ...(j.note ? [{ who: "bot", text: j.note }] : []),
          { who: "bot", text: STEPS[0].ask },
        ];
        setMsgs(hello);
      })
      .catch(() => setErr("Could not load this link — check your connection."));
  }, [token]);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [msgs, typing, sent]);

  const botSay = (text, after) => {
    setTyping(true);
    setTimeout(() => { setTyping(false); setMsgs((m) => [...m, { who: "bot", text }]); if (after) after(); }, 450);
  };

  const advance = (echo) => {
    const cur = STEPS[step];
    setMsgs((m) => [...m, { who: "me", text: echo }]);
    const next = step + 1;
    // Every answer is saved as it lands — the salesperson's RFQ tab shows
    // live how much of the form is filled, not just sent/submitted.
    try {
      fetch("/api/rfq?id=" + encodeURIComponent(token), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partial: true, response: { ...f.current, _answered: next, _total: STEPS.length } }),
      }).catch(() => {});
    } catch (e) { /* progress is best-effort */ }
    if (next < STEPS.length) {
      setStep(next);
      const q = STEPS[next].ask;
      botSay(typeof q === "function" ? q(f.current) : q);
    } else {
      setStep(next);
      botSay("That's everything. Hit send and it goes straight to the Elecbits team — you'll hear back with the quotation" + ((f.current.services || []).some((x) => /design|firmware|enclosure|odm|complete/i.test(x)) ? " and the low-level design plan" : "") + ".");
    }
  };

  const submitText = () => {
    const cur = STEPS[step];
    const v = input.trim();
    if (!v && !cur.skip) return;
    if (cur.key === "contact") {
      const em = v.match(/\S+@\S+\.\S+/); f.current.email = em ? em[0] : "";
      const ph = v.replace(em ? em[0] : "", "").replace(/[^\d+ ]/g, " ").trim(); f.current.phone = ph;
      if (!f.current.email && !f.current.phone) { f.current.notes = (f.current.notes || "") + " contact: " + v; }
    } else {
      f.current[cur.key] = v;
    }
    setInput("");
    advance(v || "(skipped)");
  };
  const submitChips = () => {
    const cur = STEPS[step];
    f.current[cur.key] = picks;
    const echo = picks.length ? picks.join(", ") : "(none)";
    setPicks([]);
    advance(echo);
  };

  const sendAll = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/rfq?id=" + encodeURIComponent(token), {
        method: "POST", headers: { "Content-Type": "application/json" },
        // Stamp the counters on the way out: a straight-through fill would
        // otherwise submit without them, and a resumed one with stale ones,
        // leaving the salesperson's "n/9 answered" wrong at the finish line.
        body: JSON.stringify({ response: { ...f.current, _answered: STEPS.length, _total: STEPS.length } }),
      }).then((x) => x.json());
      if (r.error) setErr(r.error);
      else {
        setSent(true);
        // Not the end of the form — the sanctioning stage is. The chat
        // carries straight on with the basics.
        setPhase("post"); setPostStep(0);
        setMsgs((m) => [...m,
          { who: "bot", text: "Received — thank you" + (f.current.name ? ", " + f.current.name : "") + "! The Elecbits team is on it. 🚀" },
          { who: "bot", text: "This chat stays open — one last stage: applying for project sanctioning, where Elecbits' leadership reviews everything and allocates the project team. A couple of basics while they dig in." },
          { who: "bot", text: POST_STEPS[0].ask },
        ]);
      }
    } catch (e) { setErr("Could not submit — please try again."); }
    setBusy(false);
  };

  const submitPost = () => {
    const curP = POST_STEPS[postStep];
    if (!curP) return;
    const v = input.trim();
    if (!v && !curP.skip) return;
    pf.current[curP.key] = v;
    setInput("");
    setMsgs((m) => [...m, { who: "me", text: v || "(skipped)" }]);
    const nxt = postStep + 1;
    setPostStep(nxt);
    // Saved as they answer, exactly like the requirement half — so this
    // stage survives a closed tab and resumes on any device.
    try {
      fetch("/api/rfq?id=" + encodeURIComponent(token), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postPartial: true, post: pf.current, postStep: nxt }),
      }).catch(() => {});
    } catch (e) { /* progress is best-effort */ }
    if (nxt < POST_STEPS.length) botSay(POST_STEPS[nxt].ask);
    else botSay("That's everything. The last stage of this form: apply for project sanctioning below, and it goes straight to Elecbits' leadership for review.");
  };

  const applySanction = async () => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/rfq?id=" + encodeURIComponent(token), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sanction: true, post: pf.current }),
      }).then((x) => x.json());
      if (r.error) setErr(r.error);
      else {
        setSanctioned(true); setPhase("done");
        setMsgs((m) => [...m, { who: "bot", text: "Your project sanctioning application is in ✅ Elecbits' leadership reviews it, and " + (pf.current.decider || "your team") + " will hear from us with the decision and the project allocation. Thank you!" }]);
      }
    } catch (e) { setErr("Could not apply — please try again."); }
    setBusy(false);
  };

  const cur = step < STEPS.length ? STEPS[step] : null;
  const started = msgs.length > 0;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col">
      <div className="max-w-xl w-full mx-auto px-4 py-6 flex-1 flex flex-col">
        <div className="flex items-center gap-3 mb-1.5"><Logo height={26} /><span className="text-xs text-slate-400 ml-auto font-mono">requirement chat</span></div>
        {link && (link.clientId || link.dealId) && (
          <p className="font-mono text-[11px] text-slate-400 mb-3">
            {[link.clientId && "Client " + link.clientId, link.dealId && "Deal " + link.dealId].filter(Boolean).join(" · ")}
          </p>
        )}
        {err && !link && <p className="text-sm text-red-600 mt-6">{err}</p>}
        {!err && !link && <p className="text-sm text-slate-400 mt-6 flex items-center gap-2"><Loader2 size={15} className="animate-spin" /> Loading…</p>}
        {link && (
          <div className="bg-white border border-slate-200 rounded-2xl flex-1 flex flex-col min-h-0 shadow-sm">
            <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
              {sent && !started && (
                <div className="text-center py-10">
                  <CheckCircle2 size={30} className="mx-auto text-green-600 mb-2" />
                  <p className="text-sm font-semibold">{sanctioned ? "Requirement received and your project sanctioning application is in — thank you!" : "We already have your requirement — thank you!"}</p>
                  {sanctioned && <p className="text-xs text-slate-500 mt-1">Elecbits' leadership reviews the application and comes back with the decision.</p>}
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={cls("flex", m.who === "me" ? "justify-end" : "justify-start")}>
                  <div className={cls("max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] whitespace-pre-wrap leading-relaxed",
                    m.who === "me" ? "bg-blue-600 text-white rounded-br-md" : "bg-slate-100 text-slate-800 rounded-bl-md")}>
                    {m.text}
                  </div>
                </div>
              ))}
              {typing && <div className="flex"><div className="bg-slate-100 rounded-2xl rounded-bl-md px-3.5 py-2 text-slate-400 text-sm">…</div></div>}
            </div>

            {!sent && cur && !typing && (
              <div className="border-t border-slate-100 p-3">
                {cur.type === "chips" ? (
                  <div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {cur.options.map((o) => (
                        <button key={o} onClick={() => setPicks(picks.includes(o) ? picks.filter((x) => x !== o) : [...picks, o])}
                          className={cls("px-2.5 py-1.5 rounded-lg text-xs font-medium border", picks.includes(o) ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300 hover:border-blue-400")}>{o}</button>
                      ))}
                    </div>
                    <Btn kind="primary" size="sm" disabled={!picks.length} onClick={submitChips}><Check size={12} /> That's them</Btn>
                  </div>
                ) : (
                  <div className="flex items-end gap-2">
                    {cur.type === "textarea"
                      ? <TA value={input} onChange={(e) => setInput(e.target.value)} className="min-h-16 flex-1" placeholder={cur.placeholder} />
                      : <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder={cur.placeholder}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitText(); } }} />}
                    <div className="flex flex-col gap-1">
                      <Btn kind="primary" size="sm" disabled={!input.trim() && !cur.skip} onClick={submitText}><Send size={13} /></Btn>
                      {cur.skip && !input.trim() && <button onClick={submitText} className="text-[11px] text-slate-400 hover:text-slate-600">skip</button>}
                    </div>
                  </div>
                )}
              </div>
            )}
            {!sent && !cur && started && (
              <div className="border-t border-slate-100 p-3">
                <Btn kind="primary" disabled={busy} onClick={sendAll} className="w-full justify-center">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send to Elecbits
                </Btn>
                {err && <p className="text-xs text-red-600 mt-1.5">{err}</p>}
              </div>
            )}
            {/* Submitted, form not finished: the basics, then the last stage. */}
            {sent && phase === "post" && postStep < POST_STEPS.length && !typing && (
              <div className="border-t border-slate-100 p-3">
                <div className="flex items-end gap-2">
                  <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder={POST_STEPS[postStep].placeholder}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submitPost(); } }} />
                  <div className="flex flex-col gap-1">
                    <Btn kind="primary" size="sm" disabled={!input.trim() && !POST_STEPS[postStep].skip} onClick={submitPost}><Send size={13} /></Btn>
                    {POST_STEPS[postStep].skip && !input.trim() && <button onClick={submitPost} className="text-[11px] text-slate-400 hover:text-slate-600">skip</button>}
                  </div>
                </div>
              </div>
            )}
            {sent && phase === "post" && postStep >= POST_STEPS.length && !typing && (
              <div className="border-t border-slate-100 p-3">
                <Btn kind="primary" disabled={busy} onClick={applySanction} className="w-full justify-center">
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Rocket size={15} />} Apply for project sanctioning
                </Btn>
                {err && <p className="text-xs text-red-600 mt-1.5">{err}</p>}
              </div>
            )}
          </div>
        )}
        <p className="text-[11px] text-slate-400 text-center mt-3">Powered by the Elecbits Sales OS. Your details reach only the Elecbits team.</p>
      </div>
    </div>
  );
}

function ProjectIdModal({ me, data, company, deal, onClose, onSubmitted }) {
  const { questionSets } = data;
  const criteria = (questionSets.boxbuild_criteria && questionSets.boxbuild_criteria.questions) || [];
  const [kind, setKind] = useState("odm");
  const [svc, setSvc] = useState("01");
  const [priority, setPriority] = useState("P2");
  const [spoc, setSpoc] = useState(company.contactPerson || "");
  const [desc, setDesc] = useState("");
  const [target, setTarget] = useState("");
  const [margin, setMargin] = useState("");
  const [value, setValue] = useState(deal ? String(deal.value || "") : "");
  const [pm, setPm] = useState("");
  const [checks, setChecks] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Requirement analysis: paste everything, the AI structures it, the
  // unknowns become the questions to take back to the client. The analysed
  // requirement travels to ULM as data — no more random emails.
  const [raw, setRaw] = useState("");
  const [req, setReq] = useState(null);       // REQ_JSON output
  const [analysing, setAnalysing] = useState(false);
  const analyse = async () => {
    if (!raw.trim() || analysing) return;
    setAnalysing(true); setErr("");
    try {
      const reply = await withTimeout(askClaude(reqSystem(company),
        [{ role: "user", content: raw.trim().slice(0, 100000) }], { maxTokens: 1500 }), 30000);
      const v = extractMarkedJSON(reply, "REQ_JSON");
      if (!v || !v.what) throw new Error("unparseable");
      setReq(v);
      if (v.kind && ["odm", "boxbuild"].includes(v.kind)) setKind(v.kind);
      if (!desc.trim()) setDesc(v.what + ((v.specs || []).length ? "\n\nSpecs:\n" + v.specs.map((x) => "• " + x).join("\n") : ""));
    } catch (e) { setErr("Could not analyse — try again, or fill the form by hand."); }
    setAnalysing(false);
  };

  const allChecked = criteria.every((_, i) => checks[i]);
  const understood = !req || !(req.unknowns || []).length;
  const ready = desc.trim() && spoc.trim() && (kind !== "boxbuild" || allChecked);

  const submit = async () => {
    setBusy(true); setErr("");
    const title = (req && req.title) || (company.name + " — " + (kind === "boxbuild" ? "Box Build" : "ODM") + " (" + (svc === "01" ? "01 R&D" : "02 SCS") + ")");
    const summary = [
      "Priority: " + priority, "Customer SPOC: " + spoc, "Service category: " + (svc === "01" ? "01 R&D" : "02 SCS/Manufacturing"),
      "Description: " + desc.trim(), margin ? "Margin %: " + margin : "", pm ? "Proposed PM: " + pm : "",
      deal ? "Deal: " + deal.did : "",
      req && (req.services || []).length ? "Services: " + req.services.join(", ") : "",
      req && req.qty ? "Qty: " + req.qty : "", req && req.timeline ? "Timeline: " + req.timeline : "",
      req && req.budget ? "Budget signal: " + req.budget : "",
      req && (req.unknowns || []).length ? "STILL UNKNOWN: " + req.unknowns.join(" · ") : "",
      kind === "boxbuild" ? "Box-build acceptance criteria: ALL " + criteria.length + " passed" : "",
    ].filter(Boolean).join("\n");
    const id = await submitProjectRequest({
      companyId: company.id, title, summary, kind, targetDate: target || null,
      value: value || 0, urgency: priority === "P0" ? "high" : priority === "P3" ? "low" : "normal", by: me.id,
      requirement: req ? { ...req, raw: raw.trim().slice(0, 20000), spoc, priority, svc } : { spoc, priority, svc, description: desc.trim() },
    });
    setBusy(false);
    if (!id) { setErr("Submission failed — check connection and that the Phase-1 SQL has run."); return; }
    onSubmitted(id, title);
  };

  return (
    <Modal title={"Apply for Project ID — " + company.name} onClose={onClose} wide
      footer={<>
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={!ready || busy} onClick={submit}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} Submit to ULM for sanction</Btn>
      </>}>
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Requirement first, sanction second. On sanction, ULM mints the official project ID <span className="font-mono">{c0(company)}-{svc}-…</span> and allocates the project.</p>

        {/* ── requirement analysis ── */}
        <div className="border border-blue-200 bg-blue-50/40 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <Lbl className="mr-auto">The requirement — added, then understood</Lbl>
            <Btn size="sm" kind="primary" disabled={analysing || !raw.trim()} onClick={analyse}>
              {analysing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Analyse
            </Btn>
          </div>
          <TA value={raw} onChange={(e) => setRaw(e.target.value)} className="min-h-20 bg-white"
            placeholder="Paste everything about this request — the client's email, call notes, the transcript. The AI structures it and names what is still unknown." />
          {req && (
            <div className="mt-2.5 space-y-2 text-sm">
              <p className="text-slate-800">{req.what}</p>
              {(req.services || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">{req.services.map((s, i) => <Chip key={i} color="blue">{s}</Chip>)}</div>
              )}
              <p className="text-xs text-slate-500 font-mono">
                {[req.qty && "qty " + req.qty, req.timeline && "when: " + req.timeline, req.budget && "budget: " + req.budget].filter(Boolean).join(" · ")}
              </p>
              {(req.specs || []).length > 0 && (
                <div><Lbl>Hard requirements</Lbl>{req.specs.map((x, i) => <p key={i} className="text-xs text-slate-700 py-0.5">• {x}</p>)}</div>
              )}
              {(req.unknowns || []).length > 0 ? (
                <div className="border border-amber-300 bg-amber-50 rounded-md p-2.5">
                  <p className="text-xs font-semibold text-amber-800 mb-1">Not understood yet — ask the client before sanctioning:</p>
                  {req.unknowns.map((x, i) => <p key={i} className="text-xs text-amber-800 py-0.5">? {x}</p>)}
                  <p className="text-[11px] text-amber-700 mt-1">You can still submit — the unknowns travel with the request so ULM sees them.</p>
                </div>
              ) : (
                <p className="text-xs text-green-700 flex items-center gap-1"><CheckCircle2 size={12} /> Requirement understood — nothing flagged unknown.</p>
              )}
            </div>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Project kind" req>
            <Sel value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="odm">ODM (design + build)</option>
              <option value="boxbuild">Box Build</option>
            </Sel>
          </Field>
          <Field label="Service category" req>
            <Sel value={svc} onChange={(e) => setSvc(e.target.value)}>
              <option value="01">01 — R&D</option>
              <option value="02">02 — SCS / Manufacturing</option>
            </Sel>
          </Field>
          <Field label="Priority" req>
            <Sel value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option>P0</option><option>P1</option><option>P2</option><option>P3</option>
            </Sel>
          </Field>
          <Field label="Customer SPOC" req><Input value={spoc} onChange={(e) => setSpoc(e.target.value)} placeholder="Name — designation — phone" /></Field>
          <Field label="Target delivery date"><Input type="date" value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
          <Field label="Expected order value (₹)"><Input type="number" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
          <Field label="Margin %"><Input type="number" value={margin} onChange={(e) => setMargin(e.target.value)} /></Field>
          <Field label="Proposed PM"><Input value={pm} onChange={(e) => setPm(e.target.value)} /></Field>
        </div>
        <Field label="Project description" req hint="What exactly is being built or supplied — this is what ULM sanctions."><TA value={desc} onChange={(e) => setDesc(e.target.value)} className="min-h-24" /></Field>
        {kind === "boxbuild" && (
          <div className="border border-amber-200 bg-amber-50/60 rounded-lg p-3">
            <p className="text-xs font-semibold text-amber-800 mb-2">Box-build RFQ acceptance criteria — every box must be ticked or this cannot be submitted</p>
            {criteria.map((q, i) => (
              <label key={i} className="flex items-start gap-2 text-sm py-1 cursor-pointer">
                <input type="checkbox" checked={!!checks[i]} onChange={(e) => setChecks({ ...checks, [i]: e.target.checked })} className="mt-0.5" />
                <span className="text-slate-700">{q}</span>
              </label>
            ))}
          </div>
        )}
        
        <p className="text-xs text-slate-500">Attach the RFQ file in the company's Drive folder (Documents card) — reviewers open the same folder.</p>
        {err && <p className="text-xs text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
const c0 = (company) => company.official ? company.cid : "Eb-…";

/* ============================================================
   MY TASKS — today / tomorrow, grouped per company
   ============================================================ */

/* ── task-gate helpers ── */
const parseWin = (w) => {
  const s = String(w || "");
  const h = (n, ap, apOther) => { let x = Number(n) % 12; const a = (ap || apOther || "").toLowerCase(); if (a === "pm") x += 12; return x; };
  const p = (n) => String(n).padStart(2, "0");
  const m = s.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:to|–|-|—)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (m) return { start: p(h(m[1], m[3], m[6])) + ":" + (m[2] || "00"), end: p(h(m[4], m[6], m[3])) + ":" + (m[5] || "00") };
  // "by 2pm" / "before 14:00" / "at 2pm" — a deadline, not a window
  const d = s.match(/(?:by|before|till|until|at)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (d) return { start: "", end: p(h(d[1], d[3], "")) + ":" + (d[2] || "00") };
  return { start: "", end: "" };
};
// Normalise any transcript flavour into "Speaker: text" lines. Meet's live
// captions repeat rolling text; VTT/SRT carry cue numbers and timecodes. Left
// raw, all of it triples the token bill and confuses the reader.
function normaliseTranscript(input) {
  let raw = String(input || "").trim();
  if (raw.startsWith("{") || raw.startsWith("[")) {
    try {
      const j = JSON.parse(raw);
      const sents = j.sentences || (j.transcript && j.transcript.sentences) || (Array.isArray(j) ? j : null);
      if (sents) raw = sents.map((x) => (x.speaker_name || x.speaker || "Speaker") + ": " + (x.text || x.raw_text || "")).join("\n");
    } catch (e) { /* not JSON after all */ }
  }
  const out = [];
  for (let l of raw.split(/\r?\n/)) {
    l = l.trim();
    if (!l) continue;
    if (/^WEBVTT/i.test(l) || /^NOTE\b/.test(l)) continue;
    if (/^\d+$/.test(l)) continue;                                      // SRT cue number
    if (/\d{1,2}:\d{2}(:\d{2})?[.,]?\d*\s*-->\s*/.test(l)) continue;    // timecode
    l = l.replace(/^\[?\d{1,2}:\d{2}(:\d{2})?\]?\s*/, "");
    l = l.replace(/^(.{1,40}?)\s*\(\d{1,2}:\d{2}(:\d{2})?\)\s*:?\s*/, "$1: ");
    l = l.replace(/<[^>]+>/g, "");
    if (!l.trim()) continue;
    const prev = out[out.length - 1];
    if (prev === l) continue;
    if (prev && (prev.endsWith(l) || l.startsWith(prev))) { out[out.length - 1] = l.length > prev.length ? l : prev; continue; }
    out.push(l);
  }
  const merged = [];
  for (const l of out) {
    const m = l.match(/^([A-Z][\w .'-]{1,38}):\s*(.*)$/);
    const last = merged[merged.length - 1];
    if (m && last && last.speaker === m[1]) { last.text += " " + m[2]; continue; }
    merged.push(m ? { speaker: m[1], text: m[2] } : { speaker: "", text: l });
  }
  const speakers = [...new Set(merged.map((x) => x.speaker).filter(Boolean))];
  const text = merged.map((x) => (x.speaker ? x.speaker + ": " : "") + x.text).join("\n");
  return { text, speakers, words: text ? text.split(/\s+/).length : 0, chars: text.length };
}

// Reading a real call is a different job from reading a typed note: most of a
// transcript is chatter, and only the commitments matter.
const scrumTranscriptSystem = (date, users, companies, attendance) => [
  "You are the Elecbits Sales OS scrum-call reader. You are given the RAW, UNEDITED transcript of the 'Eb - Daily scrum' Google Meet: speech-to-text, no punctuation discipline, people talking over each other, names misspelt by the transcriber. Your job is to return the day's COMMITTED WORK — not a summary of the conversation.",
  "DATE OF THE CALL: " + date,
  "TEAM ROSTER (every owner must be one of these people; transcriber spellings vary — 'Akash', 'akash s', 'Aakash' are the same person): " + users.filter((u) => u.active !== false).map((u) => u.name).join(", "),
  "COMPANIES with their account owners (match a client mentioned even loosely — 'Sunrise Company' means 'Sunrise Retail Tech'): " + companies.map((c) => { const o = users.find((u) => u.id === c.accountOwner); return c.name + (o ? " (owner: " + o.name + ")" : ""); }).join(", "),
  attendance ? "MARKED PRESENT BEFORE THE CALL WAS READ: " + attendance : "",
  "",
  "WHAT COUNTS AS A TASK — extract it only if a human will DO something after this call:",
  "  · an explicit commitment ('I'll send Sunrise the quote by 2')",
  "  · an instruction that was accepted ('Ankit, call Nevon today' — 'ok, done by 1')",
  "  · a promise made to a client, repeated in the call ('I told them Friday')",
  "  · a decision that requires an action to become real",
  "  · an if/else contingency ('if Greenline shares the BOM, price it; if not, chase the SPOC')",
  "",
  "WHAT TO THROW AWAY — greetings, roll-call, 'can you hear me', screen-share fumbling, small talk, jokes, opinions with no action, someone restating another person's point, and STATUS REPORTS ABOUT WORK ALREADY FINISHED. A 5,000-word scrum contains 6 to 15 real tasks. If you return 40 you have transcribed chatter; if you return 2 you have missed commitments.",
  "NEVER INVENT. If a time, a company or an owner was not said, leave the field empty. An empty field is correct; a guessed field is a lie the team will act on.",
  "AGREEMENT: if work was assigned but nobody accepted it, still extract it and set agreed=false. If something was raised and explicitly dropped in the call, do not extract it at all.",
  "OWNERS: 'I' and 'me' mean the person speaking that line. 'the account owner' means that company's owner from the list above — put the roster NAME, never the phrase. If genuinely unattributed, leave owner empty rather than defaulting it to anyone.",
  "TIME WINDOWS: 24h HH:MM only. 'by 2' → end 14:00, start empty. '12 to 1' → 12:00–13:00. 'first thing' / 'morning' → empty. 'end of day' → end 18:30.",
  "THE DAY: put it in \"date\" as YYYY-MM-DD. No day said = " + date + "; 'tomorrow' = the day after " + date + "; a weekday name = the next such day on or after " + date + ". Work promised for tomorrow must land on tomorrow, not on the day of the call.",
  "STEPS: when someone spelt out how they will do it, break that into short imperative steps. A one-action commitment has no steps — leave the array empty rather than restating the task.",
  "CONDITIONS: every if/else heard in the call becomes a STRUCTURED row — the condition, the action, and a timebox in minutes if one was said. 'if they don't reply in an hour, call the SPOC' is {if:\"they don't reply\", then:\"call the SPOC\", timeboxMinutes:60}. Never leave a contingency inside the task sentence.",
  "EVIDENCE: every task carries \"said\" — the verbatim fragment of the transcript it came from, 140 characters maximum, copied exactly, so a human can check you in two seconds. A task with no quotable line is a task you invented: drop it.",
  "TASK TEXT: action-first and short — 'Send Sunrise Retail the pilot quote', not 'Akash mentioned that he would probably try to send'. Keep IDs, part numbers and figures verbatim.",
  "",
  "Reply with ONLY one line, valid JSON, no markdown, no preamble:",
  "SCRUM_JSON {\"summary\":\"one line on what this call actually committed to\",\"speakers\":[{\"heard\":\"label as it appears\",\"name\":\"roster name or empty\",\"guest\":false}],\"tasks\":[{\"owner\":\"roster name or empty\",\"task\":\"...\",\"company\":\"exact company name or empty\",\"date\":\"YYYY-MM-DD\",\"start\":\"HH:MM or empty\",\"end\":\"HH:MM or empty\",\"steps\":[\"\"],\"conditions\":[{\"if\":\"\",\"then\":\"\",\"timeboxMinutes\":60}],\"agreed\":true,\"said\":\"verbatim quote, max 140 chars\"}],\"blockers\":[{\"what\":\"...\",\"who\":\"roster name or empty\"}],\"decisions\":[\"...\"],\"ignored\":\"one line naming what you deliberately left out\"}",
].filter(Boolean).join("\n");

const overdueSecs = (t) => {
  if (!t.due || t.status === "done") return 0;
  const end = new Date(t.due + "T" + (t.windowEnd || "23:59") + ":00");
  return Math.max(0, Math.floor((Date.now() - end.getTime()) / 1000));
};
const fmtDur = (s) => { const p = (n) => String(n).padStart(2, "0"); return p(Math.floor(s / 3600)) + ":" + p(Math.floor((s % 3600) / 60)) + ":" + p(s % 60); };

/* ─── TASK CATEGORIES, ON THREE SEPARATE AXES ────────────────────────────
   The admin overview has to answer "how much is overdue" and "how much is
   in progress" at the same time, and those are not the same kind of
   question. Status is what the person did; a due date is what the calendar
   says; an owner is whether anyone is on the hook at all. Each axis
   partitions the set on its own, and the three are never added together —
   which is the whole defence against eight tiles reading as eight disjoint
   piles that sum to more than the total.

   Every due-date test carries `status !== "done"`. That single rule is what
   stops a task finished three days late being counted once as Completed and
   again as Overdue, and it matches the red "Overdue" heading in the list
   below verbatim, so the tile and the heading can never disagree.

   `buckets` further down is NOT reusable here: it is a four-way render
   grouping whose Today has no status clause, whose Tomorrow is tomorrow
   only, and which merges undated with later. It groups rows; this
   classifies them. ctx = { today, activeIds }. */
const CAT_DEFS = [
  { key: "open",     label: "Pending (open)", axis: "status", test: (t) => t.status === "open" },
  { key: "doing",    label: "In progress",    axis: "status", test: (t) => t.status === "doing" },
  { key: "done",     label: "Completed",      axis: "status", test: (t) => t.status === "done" },
  { key: "overdue",  label: "Overdue",   axis: "due", test: (t, c) => t.status !== "done" && !!t.due && t.due < c.today },
  { key: "today",    label: "Due today", axis: "due", test: (t, c) => t.status !== "done" && t.due === c.today },
  { key: "upcoming", label: "Upcoming",  axis: "due", test: (t, c) => t.status !== "done" && !!t.due && t.due > c.today },
  { key: "nodate",   label: "No deadline", axis: "due", test: (t) => t.status !== "done" && !t.due },
  { key: "unassigned", label: "Unassigned", axis: "own", test: (t) => !t.assignee },
  /* Counts a task whose owner has left or was never on the roster. The
     matrix still gives a named ex-employee their own row — this is the
     category, that is the owner. */
  { key: "offroster",  label: "Owner inactive or off the roster", axis: "own",
    test: (t, c) => !!t.assignee && !c.activeIds.has(t.assignee) },
];
const CAT_BY_KEY = Object.fromEntries(CAT_DEFS.map((c) => [c.key, c]));

/* The newest dated thing that happened to a task. Nothing in the schema
   stores a progress update, so this is derived and labelled as derived —
   an absence reads "no update logged", never as "no progress".

   Keyed on doneAt rather than ai.closedAt on purpose: closedAt is written
   in exactly one place, the admin's one-click close, so keying the close
   answers on it would drop the richest signal the product has on every
   task that actually went through the gate. */
const lastUpdate = (t) => {
  const W = t.work || {}, A = t.ai || {};
  const E = Array.isArray(t.edits) ? t.edits : [];
  const e = E.length ? E[E.length - 1] : null;      // appended in order, so last is newest
  const qa = Array.isArray(A.qa) && A.qa.length ? A.qa[A.qa.length - 1] : null;
  /* Order matters: the sort is stable, so on an equal timestamp the earlier
     entry wins. work.blocker has no timestamp of its own — it is only ever
     written alongside a close — so it is dated by startedAt and placed
     AFTER the close entries. Dating it by doneAt and letting it win the tie
     would show a months-old blocker as today's update and bury the one
     disclosure that matters, that an admin closed the task unchecked. */
  return [
    e && e.at && { at: e.at, text: "changed the " + e.field + (e.to ? " to " + e.to : ""), by: e.by },
    t.doneAt && qa && { at: t.doneAt, text: String(qa.a || "").slice(0, 200) },
    t.doneAt && { at: t.doneAt, text: A.verdict === "admin" ? "closed by an admin without the checks" : "completed" },
    W.blocker && W.startedAt && { at: W.startedAt, text: "blocker when work started: " + W.blocker },
    W.startedAt && { at: W.startedAt, text: "started work" },
  ].filter((x) => x && x.at).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] || null;
};

/* ============================================================
   TASK CLOSE FLOW — work window → honesty gate → AI verdict /
   branch sub-tasks. The PMS closure pattern, on sales tasks.
   ============================================================ */
/* A brief is only usable when it has the full modern shape — prep AND close
   arrays plus the evidence block. Briefs written by earlier versions of this
   flow miss pieces; rendering them raw crashes the modal, so they are
   re-fetched instead. */
const briefOk = (b) => !!(b && b.evidence && Array.isArray(b.prep) && Array.isArray(b.close) && b.close.length);

/* Fetch (or recall) the brief for a task. Never throws, never blocks the UI:
   a dead network yields the local brief instead. */
async function getBrief(t, comp, who) {
  const cached = (t.ai || {}).brief;
  if (briefOk(cached)) return cached;
  try {
    const reply = await withTimeout(
      askClaude(briefSystem(t, comp, who), [{ role: "user", content: "Brief me on this task." }]), 12000);
    return cleanBrief(extractMarkedJSON(reply, "BRIEF_JSON")) || fallbackBrief(t);
  } catch (e) { return fallbackBrief(t); }
}

/* The second close question is always "what is owed now", so its answer is
   already a next action written in the salesperson's own words. This turns
   that sentence into a serviceable task title — first sentence, leading
   "we will / I need to" stripped, capped so the row stays readable. It is a
   starting point, never the last word: the field it fills is editable. */
function nextStepTitle(text) {
  // Leading punctuation ("...awaiting their revert") must not swallow the
  // whole answer: strip it before looking for the first sentence.
  let s = String(text || "").trim().replace(/^[\s.!?,;:—-]+/, "");
  // A sentence ends at . ! or ? followed by a space or the end of the text —
  // NOT at the dot in "4.5L" or "acme.co.in" (no space after), and not after
  // an abbreviation ("Mr. Shiv", "Approx. 2 weeks"), which does have one.
  const ABBR = /(^|\s)(mr|mrs|ms|dr|prof|sr|jr|approx|appx|no|nos|vs|etc|inc|ltd|pvt|co|corp|dept|est|ref|fig|eg|ie|am|pm|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)$/i;
  for (let from = 0; from < s.length; ) {
    const i = s.slice(from).search(/[.!?](\s|$)/);
    if (i < 0) break;
    const at = from + i;
    if (s[at] === "." && ABBR.test(s.slice(0, at))) { from = at + 1; continue; }
    if (at > 0) s = s.slice(0, at);
    break;
  }
  s = s.replace(/^(we|i|they)\s+(will|shall|are going to|am going to|need to|have to|must|should)\s+/i, "");
  s = s.replace(/^(then|and|so|also|next)[\s,]+/i, "");
  s = s.replace(/\s+/g, " ").trim().replace(/[.,;:]+$/, "");
  if (s.length > 90) s = s.slice(0, 87).replace(/\s+\S*$/, "") + "…";
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

/* Answers that mean "nothing is owed" — a close that should NOT mint a
   follow-up. Matched on the whole answer, not a substring, so "No decision
   yet, chase them Friday" is still treated as actionable. */
const NO_NEXT_STEP = new RegExp(
  "^(" +
    "n\\/?a|nil|none|no|nope|nothing|done|closed|complete|completed|" +
    "not applicable|no next step|no next steps|nothing to do|nothing left|" +
    "nothing further|nothing pending|nothing outstanding|no action|" +
    "no follow\\s?-?\\s?up|no further action" +
  ")" +
  // a trailing qualifier is still "nothing owed": "No follow-up needed",
  // "Nothing further required.", "None, we are done."
  "(\\s+(is|are|was|were|needed|required|necessary|owed|pending|expected|for now|from us|from them|at this stage|at this point|yet))*" +
  "[\\s.,!;:—-]*$", "i");

function TaskCloseFlow({ me, data, task: t, onClose, saveTasks }) {
  const { users, companies, tasks } = data;
  const W = t.work || {}, A = t.ai || {};
  const comp = companies.find((c) => c.id === t.companyId);
  const who = users.find((u) => u.id === t.assignee);
  const deptHead = users.find((u) => u.role === "dept_head" && u.active !== false);
  const [brief, setBrief] = useState(briefOk(A.brief) ? A.brief : null);
  const [step, setStep] = useState("close"); // close | verdict | branch
  const [answers, setAnswers] = useState(() => {
    const seed = {};
    if (!briefOk(A.brief)) return seed;
    A.brief.close.forEach((q, i) => {
      const prior = (A.qa || []).find((x) => x.q === q);
      if (prior && prior.a) seed[i] = prior.a;
      else if ((W.prepAnswers || {})[i] && String(W.prepAnswers[i]).length > 12 && A.brief.prep.length === A.brief.close.length) seed[i] = W.prepAnswers[i];
    });
    return seed;
  });
  const [file, setFile] = useState(W.file || "");
  const [path, setPath] = useState(W.path || (comp ? "/Eb-07-Sales/" + driveFolderName(comp) + "/" : ""));
  const [link, setLink] = useState(W.link || "");
  const [checking, setChecking] = useState("");
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState(null);
  const [escalate, setEscalate] = useState(!!t.escalated);
  const [showEsc, setShowEsc] = useState(false);
  const [blocker, setBlocker] = useState("");
  const [subs, setSubs] = useState([]);
  /* closeTask awaits for up to half a minute. Anything read after those
     awaits must come from a ref, or it is a snapshot of a screen the user
     has since changed. */
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  // A task started before this flow existed has no brief — fetch on open.
  useEffect(() => {
    let alive = true;
    if (!brief) getBrief(t, comp, who).then((b) => { if (alive) setBrief(b); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (verdict && verdict.pass) { const h = setTimeout(onClose, madeNext ? 3200 : 1500); return () => clearTimeout(h); }
  }, [verdict]);

  /* `extra` are brand-new tasks minted by this closure (today: the follow-up).
     They ride in the SAME saveTasks call as the close, so a half-applied state
     — task closed but its follow-up lost, or the reverse — cannot exist. The
     id filter makes the write idempotent: a follow-up already in the list is
     never added twice, however many times the button is pressed. */
  const patch = (fields, extra) => {
    const now = tasksRef.current || tasks;   // freshest list, not the captured one
    const next = { ...t, ...fields, escalated: escalate || fields.escalated || false };
    const add = (extra || []).filter((n) => n && n.id && !now.some((x) => x.id === n.id));
    saveTasks([...add, ...now.map((x) => (x.id === t.id ? next : x))]);
  };

  const qList = brief ? brief.close : [];
  const qa = qList.map((q, i) => ({ q, a: answers[i] || "" }));
  const evKind = (brief && brief.evidence && brief.evidence.kind) || "none";
  const needsEvidence = evKind !== "none";
  /* The first two questions are the task: what happened, and what is owed.
     A third, when the model earned one, is a bonus — asked because it is
     worth knowing, never a wall between a finished job and a closed task. */
  const REQUIRED_Q = 2;
  const allAnswered = qList.length > 0 &&
    qList.every((_, i) => i >= REQUIRED_Q || String(answers[i] || "").trim());

  /* ── THE NEXT ACTION ───────────────────────────────────────────────────
     By the time anyone reaches the button the next action has already been
     typed, so asking for it again on a separate screen is the duplicate data
     entry this block exists to remove.
     close[1] is "what is owed now" in every brief — the AI prompt fixes the
     order and every QUESTION_BANK fallback follows it. Pinning the index
     here, rather than taking the last question, is what lets an optional
     third question exist without the follow-up being built from it. */
  const nextIdx = Math.min(1, Math.max(0, qList.length - 1));
  const nextAnswer = String(answers[nextIdx] || "").trim();
  const actionable = nextAnswer.length >= 4 && !NO_NEXT_STEP.test(nextAnswer);
  const [nextTouched, setNextTouched] = useState(false);
  const [nextOn, setNextOn] = useState(false);
  const [titleEdited, setTitleEdited] = useState(false);
  const [detailsEdited, setDetailsEdited] = useState(false);
  const [nextTitle, setNextTitle] = useState("");
  const [nextDetails, setNextDetails] = useState("");
  const [nextDue, setNextDue] = useState(() => addDays(todayStr(), 3));
  const [nextOwner, setNextOwner] = useState(me.id || t.assignee || "");
  const [madeNext, setMadeNext] = useState(null);
  // Until the user touches the checkbox, the answer itself decides. "Nothing
  // further" closes clean, with no task nobody asked for.
  const wantNext = nextTouched ? nextOn : actionable;

  // Prefill follows what they type, and stops per field the moment that field
  // is edited by hand — touching the title must not freeze the details.
  useEffect(() => {
    if (!titleEdited) setNextTitle(nextStepTitle(nextAnswer));
    if (!detailsEdited) setNextDetails(nextAnswer);
  }, [nextAnswer, titleEdited, detailsEdited]);

  /* closeTask awaits the Drive check and the gate — up to half a minute —
     and the form stays live throughout. Reading the follow-up fields out of
     the render closure would mint the values as they were at click time, so
     an untick or a corrected date made during the wait would be ignored.
     This ref is rewritten every render, so buildFollowUp always sees the
     form as it stands when it actually runs. */
  const liveRef = useRef(null);
  liveRef.current = { wantNext, nextTitle, nextDetails, nextDue, nextOwner };

  /* One id, minted once per open modal. Pressing the button twice, or
     retrying after a failed save, reuses it — so the follow-up is created
     exactly once no matter how the network behaves. */
  const nextIdRef = useRef(null);
  if (!nextIdRef.current) nextIdRef.current = uid();
  const madeRef = useRef(false);

  const buildFollowUp = () => {
    const L = liveRef.current || {};
    const title = String(L.nextTitle || "").trim();
    if (!L.wantNext || !title) return [];
    // madeRef and the id cover one modal. work.nextTaskId is what makes the
    // guarantee survive the modal: reopen a closed task, close it again, and
    // the follow-up it already minted is found and not minted twice. If that
    // row was deleted in the meantime, a fresh one is allowed.
    const now = tasksRef.current || tasks;
    const prior = (t.work || {}).nextTaskId;
    if (madeRef.current) return [];
    if (now.some((x) => x.id === nextIdRef.current)) return [];
    if (prior && now.some((x) => x.id === prior)) return [];
    // The rest of the app refuses to mint an open task that duplicates one
    // already on the same client and project; this path must not be the
    // exception that quietly reintroduces them.
    if (openTaskDupe(now, t.companyId || "", title, t.dealId || "")) return [];
    madeRef.current = true;
    const row = makeTask({
      id: nextIdRef.current,
      companyId: t.companyId || "",      // company and project carry over
      dealId: t.dealId || "",            // untouched, so it lands on the same board
      assignee: L.nextOwner || t.assignee || me.id,
      author: me.id,
      title,
      details: String(L.nextDetails || "").trim() || title,
      due: L.nextDue || todayStr(),
      // "manual", not "system": a person read this, edited it and confirmed
      // it. The deal-room realigner is allowed to drop system-suggested rows.
      source: "manual",
      branchedFrom: t.id,
    });
    setMadeNext(row);
    return [row];
  };

  const closeTask = async () => {
    if (!brief) return;
    setBusy(true);
    // The path box is seeded with the company folder, so storing it when no
    // file was named would record an attachment that does not exist.
    const keptFile = needsEvidence ? file.trim() : "";
    const workOut = { ...W, prepAnswers: W.prepAnswers || {},
      file: keptFile, path: keptFile ? path : "", link: needsEvidence ? link.trim() : "",
      what: qa.map((x) => x.q + " — " + x.a).join(" · ") };
    // Claiming a file is not the same as saving one — look in the folder.
    let driveCheck = "";
    if (needsEvidence && file.trim() && comp) {
      setChecking("Looking for “" + file.trim() + "” in the Drive folder…");
      try {
        const r = await withTimeout(drive.verify(driveFolderName(comp), file.trim()), 12000);
        driveCheck = r && r.found
          ? "FOUND — " + r.matches.map((m) => m.name + " (in " + m.where + ")").join("; ")
          // An error means the tool could not look, which is nothing to do
          // with the user. Saying NOT FOUND there would turn an optional
          // attachment back into a reason to reject the close.
          : (!r || r.error)
            ? "COULD NOT CHECK — Drive is unreachable or not configured for this workspace."
            : "NOT FOUND — nothing matching that name in " + (r.folderFound ? "the company folder or its sub-folders" : "Drive (the folder itself is not shared with this tool)");
        workOut.driveCheck = driveCheck;
      } catch (e) { driveCheck = ""; }
      setChecking("");
    }
    try {
      const reply = await withTimeout(
        askClaude(verdictSystem(t, comp, brief, qa, file, path, link, driveCheck), [{ role: "user", content: "Judge this closure." }]), 20000);
      const v = extractMarkedJSON(reply, "VERDICT_JSON");
      if (!v || typeof v.pass !== "boolean") throw new Error("unparseable");
      const out = { pass: !!v.pass, score: Number(v.score) || (v.pass ? 7 : 3), reasons: String(v.reasons || ""), offline: false };
      setVerdict(out);
      // The follow-up is minted only on a real close: a failed gate leaves
      // nothing behind, and the retry mints it then.
      const follow = out.pass ? buildFollowUp() : [];
      patch({ status: out.pass ? "done" : t.status, doneAt: out.pass ? nowTS() : null,
        work: follow.length ? { ...workOut, nextTaskId: follow[0].id } : workOut,
        ai: { ...A, brief, qa, ...out } }, follow);
    } catch (e) {
      // AI unreachable: judge locally so nobody is trapped with finished work.
      // Attachments are optional, so the offline judge reads the answers only.
      // Q1 carries the substance and needs a real sentence; Q2 may legitimately
      // be "nothing further", so it is held to a much lower bar.
      const solid = qa.every((x, i) => i >= REQUIRED_Q || x.a.trim().length >= (i === 0 ? 12 : 4));
      const out = { pass: solid, score: solid ? 6 : 3, offline: true,
        reasons: solid
          ? "Checked offline — the AI was unreachable, so this closed on your answers alone. Substance not verified."
          : "Checked offline — your answers are too thin to stand on their own. Add the who, the when, and the number." };
      setVerdict(out);
      const follow = out.pass ? buildFollowUp() : [];
      patch({ status: out.pass ? "done" : t.status, doneAt: out.pass ? nowTS() : null,
        work: follow.length ? { ...workOut, nextTaskId: follow[0].id } : workOut,
        ai: { ...A, brief, qa, ...out } }, follow);
    }
    setBusy(false);
    setStep("verdict");
  };

  const suggestSubs = async () => {
    setBusy(true);
    try {
      const sys = "Break the remaining or blocked work on this task into 2 to 4 concrete next actions. Imperative titles, realistic minutes."
        + "\nTASK: " + t.title + (comp ? " (company: " + comp.name + ")" : "")
        + "\nWHAT REMAINS / BLOCKER: " + (blocker || "(unstated)")
        + "\nReply with ONLY: BRANCH_JSON {\"subtasks\":[{\"title\":\"...\",\"mins\":30}]}";
      const reply = await withTimeout(askClaude(sys, [{ role: "user", content: "Propose the next actions." }]), 15000);
      const out = extractMarkedJSON(reply, "BRANCH_JSON");
      const list = out && Array.isArray(out.subtasks) ? out.subtasks : null;
      if (list && list.length) setSubs(list.slice(0, 4).map((s) => ({ title: String(s.title || ""), mins: Number(s.mins) || 30, assignee: t.assignee })));
    } catch (e) { /* manual rows remain */ }
    setBusy(false);
  };

  const createSubs = () => {
    const fresh = subs.filter((s) => s.title.trim()).map((s) => (makeTask({
      companyId: t.companyId || (matchCompany(s.title + " " + t.title + " " + blocker, companies) || {}).id || "",
      dealId: t.dealId, assignee: s.assignee || t.assignee, author: me.id,
      title: s.title, details: blocker ? "From blocker: " + blocker : "", due: todayStr(),
      source: "system", branchedFrom: t.id,
    })));
    const closed = { ...t, status: "done", doneAt: nowTS(), escalated: escalate,
      work: { ...W, blocker }, ai: { ...A, brief, verdict: "branched", reasons: blocker } };
    saveTasks([...fresh, ...tasks.map((x) => (x.id === t.id ? closed : x))]);
    onClose();
  };

  const EscBlock = showEsc ? (
    <label className="flex items-start gap-2 border border-dashed border-slate-300 rounded-lg p-3 cursor-pointer mt-3">
      <input type="checkbox" checked={escalate} onChange={(e) => setEscalate(e.target.checked)} className="mt-0.5" />
      <span className="text-sm text-slate-700">Shall I escalate this to {deptHead ? deptHead.name : "the dept head"}?
        <span className="block text-xs text-slate-400">Escalations are tracked in the KPI block — fewer is better, but a needed escalation beats a silently stuck task.</span></span>
    </label>
  ) : null;

  return (
    <Modal title={"Close: " + t.title} onClose={busy ? () => {} : onClose} wide
      footer={step === "close" ? <>
        <button onClick={() => { setSubs([{ title: "", mins: 30, assignee: t.assignee }]); setStep("branch"); suggestSubs(); }}
          className="text-xs text-slate-500 hover:text-slate-800">Not finished? Split what's left →</button>
        <button onClick={() => setShowEsc(!showEsc)} className="text-xs text-slate-500 hover:text-slate-800 ml-3 mr-auto">
          Escalate to {deptHead ? deptHead.name : "dept head"}
        </button>
        {checking && <span className="text-[11px] text-slate-400 mr-2 self-center">{checking}</span>}
        <Btn kind="primary" disabled={busy || !brief || !allAnswered || (wantNext && !nextTitle.trim())} onClick={closeTask}>
          {busy ? <><Loader2 size={14} className="animate-spin" /> Checking…</>
                : <><CheckCircle2 size={14} /> {wantNext ? "Close & create next task" : "Close task"}</>}
        </Btn>
      </> : null}>

      {step === "close" && (!brief ? (
        <p className="text-sm text-slate-400 flex items-center gap-2 py-6"><Loader2 size={15} className="animate-spin" /> Reading the task…</p>
      ) : (<>
        <p className="text-xs text-slate-400 -mt-2 mb-4">
          {[comp && comp.name, who && who.name].filter(Boolean).join(" · ")}
          {(comp || who) ? " · " : ""}the gate protects closure quality
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          <TaskScopeCard task={t} comp={comp} brief={brief} companies={companies}
            onLink={(id) => saveTasks(tasks.map((x) => (x.id === t.id ? { ...x, companyId: id } : x)))} />
          <div className="space-y-3">
            <div>
              <Lbl>How did it go?</Lbl>
              <p className="text-[11px] text-slate-400 mt-1">Short answers are fine — name the person, the date, the number.</p>
            </div>
            {qList.map((q, i) => (
              <div key={i}>
                <p className="text-[12.5px] text-slate-700 mb-1.5">
                  {q}
                  {/* Only this task got asked this. Saying so is what stops it
                      reading as one more box on a longer form. */}
                  {i === 2 && (
                    <span className="ml-1.5 align-middle text-[9.5px] font-bold uppercase tracking-[0.06em] text-blue-500">
                      asked for this task · optional
                    </span>
                  )}
                </p>
                <TA className="min-h-14" value={answers[i] || ""} onChange={(e) => setAnswers({ ...answers, [i]: e.target.value })} />
              </div>
            ))}
            {(nextAnswer.length >= 3 || wantNext) && (
              <div className="border-t border-slate-200 pt-3 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Lbl className="">Next action</Lbl>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {wantNext
                        ? "Created the moment this task closes, on the same client and project. Waiting on the customer? Set the date and it becomes your reminder."
                        : "Nothing owed — this task will simply close, with no follow-up task."}
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5 text-[12px] text-slate-600 cursor-pointer flex-none pt-0.5">
                    <input type="checkbox" checked={wantNext}
                      onChange={(e) => { setNextTouched(true); setNextOn(e.target.checked); }} />
                    Follow-up task
                  </label>
                </div>
                {wantNext && (<>
                  <div>
                    <p className="text-[12.5px] text-slate-700 mb-1.5">Task</p>
                    <Input value={nextTitle} placeholder="e.g. Chase Sunanda for the materials"
                      onChange={(e) => { setTitleEdited(true); setNextTitle(e.target.value); }} />
                  </div>
                  <div>
                    <p className="text-[12.5px] text-slate-700 mb-1.5">Details</p>
                    <TA className="min-h-12" value={nextDetails}
                      onChange={(e) => { setDetailsEdited(true); setNextDetails(e.target.value); }} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="flex-1 min-w-36">
                      <p className="text-[12.5px] text-slate-700 mb-1.5">Due</p>
                      <Input type="date" value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
                    </div>
                    <div className="flex-1 min-w-36">
                      <p className="text-[12.5px] text-slate-700 mb-1.5">Owner</p>
                      <Sel value={nextOwner} onChange={(e) => setNextOwner(e.target.value)}>
                        {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </Sel>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[{ lbl: "Tomorrow", n: 1 }, { lbl: "In 3 days", n: 3 }, { lbl: "Next week", n: 7 }].map(({ lbl, n }) => (
                      <button key={lbl} onClick={() => setNextDue(addDays(todayStr(), n))}
                        className={cls("text-[11px] px-2 py-0.5 rounded border transition-colors",
                          nextDue === addDays(todayStr(), n)
                            ? "border-blue-400 text-blue-700 bg-blue-50"
                            : "border-slate-200 text-slate-500 hover:border-slate-300")}>{lbl}</button>
                    ))}
                    <span className="text-[11px] text-slate-400 ml-1">
                      {comp ? comp.name : "no client linked"}{t.dealId ? " · same project" : ""} — carried over for you
                    </span>
                  </div>
                </>)}
              </div>
            )}
            {needsEvidence && (
              <div className="border-t border-slate-200 pt-3 space-y-3">
                <Lbl>{evKind === "link" ? "Minutes or recording — optional" : "The document — optional"}</Lbl>
                <p className="text-[11px] text-slate-400 -mt-1.5">
                  {evKind === "link"
                    ? "Only if you have one. Save the MoM in the company's Drive folder and name it below, or paste a link — Fireflies transcript, Meet recording, or the doc itself. Leaving this empty will not block the close."
                    : "Only if you have one. Name the file and where you saved it, and the gate will check the folder. Leaving this empty will not block the close."}
                </p>
                <div>
                  <p className="text-[12.5px] text-slate-700 mb-1.5">{evKind === "link" ? "MoM / file name in Drive" : "File produced (name)"}</p>
                  <Input value={file} onChange={(e) => setFile(e.target.value)}
                    placeholder={evKind === "link" ? "e.g. 2026-08-14_MoM_Sunrise-pricing.docx" : "e.g. 2026-08-14_quote_FMS-200.pdf"} />
                </div>
                {file.trim() && (
                  <div>
                    <p className="text-[12.5px] text-slate-700 mb-1.5">Stored at (Drive path)</p>
                    <Input value={path} onChange={(e) => setPath(e.target.value)} />
                  </div>
                )}
                <div>
                  <p className="text-[12.5px] text-slate-700 mb-1.5">
                    {evKind === "link" ? "…or paste a link" : "…or a link, if it lives outside Drive"}
                  </p>
                  <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https:// — Fireflies, Meet recording, Drive link" />
                </div>
                <p className="text-[11px] text-slate-400 flex items-start gap-1.5">
                  <Search size={12} className="mt-0.5 flex-none" />
                  Nothing here is required. If you do name a file, the gate goes into the Drive folder and checks it is really there.
                </p>
              </div>
            )}
            {EscBlock}
          </div>
        </div>
      </>))}

      {step === "verdict" && verdict && (
        <div className="space-y-3">
          <div className={cls("rounded-xl border p-4", verdict.pass ? "bg-green-50 border-green-300" : "bg-red-50 border-red-300")}>
            <p className={cls("text-sm font-bold flex items-center gap-2", verdict.pass ? "text-green-700" : "text-red-700")}>
              {verdict.pass ? <CheckCircle2 size={16} /> : <XCircle size={16} />} {verdict.pass ? "CLOSED" : "NOT YET"} · {verdict.score}/10
              {verdict.offline && <Chip color="amber">checked offline</Chip>}
            </p>
            <p className="text-sm text-slate-700 mt-1">{verdict.reasons}</p>
          </div>
          {verdict.pass && madeNext && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
              <p className="text-[12.5px] text-blue-900 flex items-start gap-2">
                <ArrowRight size={14} className="mt-0.5 flex-none" />
                <span>Next task created: <span className="font-semibold">{madeNext.title}</span>
                  <span className="block text-[11px] text-blue-700/80 mt-0.5">
                    {(users.find((u) => u.id === madeNext.assignee) || {}).name || "unassigned"} · due {madeNext.due}
                    {comp ? " · " + comp.name : ""} — it is on My Tasks now.
                  </span></span>
              </p>
            </div>
          )}
          {verdict.pass
            ? <div className="flex justify-end"><Btn kind="primary" onClick={onClose}><Check size={14} /> Done</Btn></div>
            : <div className="flex gap-2">
                <Btn onClick={() => { setVerdict(null); setStep("close"); }}>Fix my answers</Btn>
                <Btn kind="primary" onClick={() => { setSubs([{ title: "", mins: 30, assignee: t.assignee }]); setStep("branch"); suggestSubs(); }}>Split what's left</Btn>
              </div>}
        </div>
      )}

      {step === "branch" && (
        <div className="space-y-3">
          <Field label="What's the blocker / what remains?">
            <TA value={blocker} onChange={(e) => setBlocker(e.target.value)} className="min-h-16" placeholder="e.g. client hasn't shared the BOM — quote can't be finalised" />
          </Field>
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Sub-tasks</p>
            <button onClick={suggestSubs} disabled={busy} className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} AI re-suggest from blocker
            </button>
          </div>
          {subs.map((s, i) => (
            <div key={i} className="flex gap-2 items-center">
              <Input value={s.title} onChange={(e) => setSubs(subs.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} placeholder="next action" />
              <Sel className="w-40" value={s.assignee} onChange={(e) => setSubs(subs.map((x, j) => j === i ? { ...x, assignee: e.target.value } : x))}>
                {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Sel>
              <Input type="number" className="w-20" value={s.mins} onChange={(e) => setSubs(subs.map((x, j) => j === i ? { ...x, mins: e.target.value } : x))} />
              <span className="text-xs text-slate-400">min</span>
              <button onClick={() => setSubs(subs.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-500"><Trash2 size={13} /></button>
            </div>
          ))}
          <button onClick={() => setSubs([...subs, { title: "", mins: 30, assignee: t.assignee }])} className="text-xs text-blue-600 hover:underline flex items-center gap-1"><Plus size={11} /> add row</button>
          <Btn kind="primary" disabled={!subs.some((s) => s.title.trim())} onClick={createSubs}><ArrowRight size={14} /> Create sub-tasks &amp; close this as branched</Btn>
          {EscBlock}
        </div>
      )}
    </Modal>
  );
}

/* Small-caps section label — the PMS's typographic signature. */
function Lbl({ children, className }) {
  return <p className={cls("text-[10.5px] font-bold text-slate-400 uppercase tracking-[0.06em]", className)}>{children}</p>;
}

/* The scope card that sits on the left of both task modals, exactly as the
   ODM PMS lays it out: what the task is, where its files live, the quality
   bar, and the deadline with a live overdue counter. */
function TaskScopeCard({ task: t, comp, brief, companies, onLink }) {
  const secs = overdueSecs(t);
  const suggestion = !comp && companies ? matchCompany(t.title + " " + (t.details || ""), companies) : null;
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3.5">
      <div>
        <Lbl>Scope &amp; guidance</Lbl>
        <p className="text-sm text-slate-800 mt-1.5">{t.title}</p>
        {t.details && <p className="text-xs text-slate-500 mt-1 whitespace-pre-wrap">{t.details}</p>}
        {brief && (brief.kind || brief.tip) && (
          <div className="flex items-start gap-2 mt-2 flex-wrap">
            {brief.kind && <Chip color="blue">{brief.kind}</Chip>}
            {brief.tip && <span className="text-xs text-slate-600 flex-1">{brief.tip}</span>}
          </div>
        )}
      </div>
      {!comp && onLink && (
        <div className="border-t border-slate-200 pt-3">
          <Lbl>Company</Lbl>
          <p className="text-[11px] text-slate-400 mt-1 mb-1.5">
            Not linked to a company, so it will not show up on any client's record.
            {suggestion ? " This looks like " + suggestion.name + "." : ""}
          </p>
          <div className="flex gap-2">
            <Sel className="flex-1" value="" onChange={(e) => e.target.value && onLink(e.target.value)}>
              <option value="">— pick a company —</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Sel>
            {suggestion && <Btn size="sm" onClick={() => onLink(suggestion.id)}>Link {suggestion.name.split(" ")[0]}</Btn>}
          </div>
        </div>
      )}
      {comp && (
        <div className="border-t border-slate-200 pt-3">
          <Lbl>Where things live</Lbl>
          <p className="text-xs text-blue-700 font-mono mt-1.5 break-all">/Eb-07-Sales/{driveFolderName(comp)}/</p>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            Everything for {comp.name} — RFQs, quotes, drawings, mails worth keeping — belongs in that folder.
            File names are not consistent, so look at what is actually in there rather than expecting a name.
          </p>
        </div>
      )}
      <div className="bg-blue-50/60 border border-blue-100 rounded-md px-3 py-2.5">
        <p className="text-[11px] text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-700">Task quality bar:</span>{" "}
          {(() => {
            const k = (brief && brief.evidence && brief.evidence.kind) || "none";
            if (k === "file") return <>this one usually produces {(brief.evidence.what) || "a document"}. Naming the file and where you saved it helps the next person — but it is optional, and a clear written outcome closes the task on its own.</>;
            if (k === "link") return <>this one is a conversation. Say what was agreed and what is owed next; a MoM or a Fireflies / Meet link is welcome but never required.</>;
            return <>this one produces an outcome, not a document. Name the person, the date and what was agreed — that is the artifact.</>;
          })()}
        </p>
      </div>
      <p className="text-[11px] text-slate-400">
        Due {t.due ? fmtDate(t.due) : "—"}
        {(t.windowStart || t.windowEnd) && <span className="font-mono"> · {t.windowStart || "…"}–{t.windowEnd || "…"}</span>}
        {secs > 0 && <span className="ml-2 text-red-600 font-mono font-semibold">OVERDUE {fmtDur(secs)}</span>}
      </p>
    </div>
  );
}

/* WORK WINDOW — the PMS layout: full scope on the left, your prep on the
   right. Opened from the row while a task is in progress. */
/* ── WHICH STAGE IS THIS TASK PART OF? ─────────────────────────────────────
   The PMS equivalent searches 308 process steps. Sales has ten pipeline
   stages, so this is a list rather than a search — but the point is the same:
   link it once, and the task opens with what that stage demands and what it
   has to leave behind. */
function StagePicker({ task, onPick }) {
  const suggestion = useMemo(() => {
    // A task raised against a company usually belongs to that deal's current
    // stage. Offered, never applied — a guess written to the record silently
    // is worse than no guess.
    const txt = String(task.title || "").toLowerCase();
    const hit = STAGES.find((st) => txt.includes(st.name.toLowerCase()));
    return hit ? hit.key : "";
  }, [task.title]);

  return (
    <div className="mt-3 pt-3 border-t border-dashed border-slate-200">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Which stage of the deal is this?
        </span>
      </div>
      <p className="text-[11.5px] text-slate-400 mt-1 mb-2">
        Link it once and this task opens with what the stage needs and what it should produce.
      </p>
      <div className="flex items-center gap-2 flex-wrap">
        <Sel className="w-52" value={task.stage || ""} onChange={(e) => onPick(e.target.value)}>
          <option value="">— no stage (admin work) —</option>
          {STAGES.map((st, i) => (
            <option key={st.key} value={st.key}>{String(i + 1).padStart(2, "0")} · {st.name}</option>
          ))}
        </Sel>
        {!task.stage && suggestion && (
          <button onClick={() => onPick(suggestion)} className="text-[11.5px] text-blue-600 hover:underline">
            looks like {stageName(suggestion)} — use that?
          </button>
        )}
      </div>
    </div>
  );
}

/* ── WHAT THE STAGE ASKS OF YOU ────────────────────────────────────────────
   The PMS reads this off a generated process map: the step's action, its
   entry and exit questions, its template and the exact Drive path its output
   is filed at. Sales has no such map, so the parts here come from different
   places and are labelled accordingly — the exit questions are the real gate
   the deal will be interviewed against, the rest is a first draft in
   src/data/stages.ts for the team to correct. */
function StageGuidance({ task, comp, onPick }) {
  const g = guideFor(task.stage);
  if (!g) return null;
  const i = stageIdx(task.stage);
  const exits = DEFAULT_GATES[task.stage] || [];
  const entries = entryGatesFor(task.stage);
  const folder = comp ? driveFolderName(comp) : "";

  return (
    <div className="mt-3 pt-3 border-t border-dashed border-slate-200">
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <Chip color="purple">Stage {String(i + 1).padStart(2, "0")}</Chip>
        <Chip color="slate">{stageName(task.stage)}</Chip>
        <button onClick={() => onPick("")} className="ml-auto text-[11px] text-slate-400 hover:underline">not this stage?</button>
      </div>

      <p className="text-[12.5px] leading-relaxed mb-3"><b>{g.action}:</b> {g.whatToDo}</p>

      <div className="flex flex-col gap-1.5 mb-3">
        <div className="flex gap-2 text-[11.5px] leading-snug">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 flex-none mt-1.5" />
          <span><b className="text-amber-600">Before you start</b> <span className="text-slate-600">— {g.entry}</span></span>
        </div>
        <div className="flex gap-2 text-[11.5px] leading-snug">
          <span className="w-1.5 h-1.5 rounded-full bg-green-600 flex-none mt-1.5" />
          <span><b className="text-green-700">Before you close</b> <span className="text-slate-600">— the stage gate will ask {exits.length} question{exits.length === 1 ? "" : "s"}</span></span>
        </div>
      </div>

      {/* The real gate, verbatim. Not a paraphrase — this is the list the
          stage-gate interview runs against, so seeing it now is the whole
          advantage of linking the task to a stage. */}
      {exits.length > 0 && (
        <div className="border border-slate-200 rounded-lg bg-white px-3 py-2.5 mb-2">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">What the gate will ask</p>
          <ol className="list-decimal ml-4 space-y-0.5">
            {exits.map((q, n) => <li key={n} className="text-[11.5px] text-slate-600">{q}</li>)}
          </ol>
        </div>
      )}

      {entries.length > 0 && (
        <details className="mb-2">
          <summary className="text-[11px] text-slate-400 cursor-pointer hover:text-slate-600">
            {entries.length} thing{entries.length === 1 ? "" : "s"} the previous stage should already have answered
          </summary>
          <ol className="list-decimal ml-5 mt-1 space-y-0.5">
            {entries.map((q, n) => <li key={n} className="text-[11px] text-slate-400">{q}</li>)}
          </ol>
        </details>
      )}

      <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2.5 mb-2">
        <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-400 mb-1">This stage should leave behind</p>
        <p className="text-[11.5px] text-slate-600">{g.produces}</p>
        {folder && <p className="font-mono text-[10.5px] text-blue-600 mt-1 break-all">Drive · {folder}</p>}
      </div>

      <div className="border border-slate-200 rounded-lg bg-slate-50 px-3 py-2.5">
        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">How to do it</p>
        <p className="text-[11.5px] text-slate-600 leading-relaxed">{g.guidance}</p>
      </div>
    </div>
  );
}

/* ── TALK IT THROUGH WHILE YOU WORK ────────────────────────────────────────
   The PMS's WorkChat can read AND WRITE the step's Drive document. Sales
   cannot: its Drive layer lists, verifies and files, but nothing here edits a
   document in place. So this is the readable half — a conversation that knows
   the task, the company, the deal and the stage, and can go and look in the
   company's Drive folder to answer a question about it.

   Kept ON the task (t.workChat), not in the chats table: this is working
   context for one job, and it should die with the task rather than turn into
   another thread somebody has to keep. Trimmed to the last 60 turns.        */
function TaskChat({ task: t, comp, data, saveTasks, saveCompanies }) {
  const { users, deals, tasks } = data;
  const [msgs, setMsgs] = useState((t.work || {}).chat || []);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [atts, setAtts] = useState([]);
  const fileRef = useRef(null);
  const scrollRef = useRef(null);
  useEffect(() => { scrollRef.current?.scrollTo({ top: 1e6 }); }, [msgs, busy]);
  const addFiles = (files) => { [...files].forEach((f) => fileToBlock(f).then((b) => b && setAtts((a) => [...a, b]))); };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.items || [])].map((it) => it.getAsFile && it.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };

  // Recover a previous day's chat about this company from the work log.
  const [histDate, setHistDate] = useState("");
  const [hist, setHist] = useState(null);
  useEffect(() => {
    if (!histDate || !t.companyId) { setHist(null); return; }
    let a = true;
    loadClientLog(t.companyId).then((rows) => {
      if (!a) return;
      const all = rows.filter((r) => r.date === histDate).flatMap((r) => r.messages);
      const taskOnly = all.filter((m) => String(m.kind || "").startsWith("task"));
      setHist(taskOnly.length ? taskOnly : all);
    }).catch(() => a && setHist([]));
    return () => { a = false; };
  }, [histDate]);

  const persist = (next) => {
    setMsgs(next);
    const trimmed = next.slice(-60);
    saveTasks(tasks.map((x) => (x.id === t.id ? { ...x, work: { ...(x.work || {}), chat: trimmed } } : x)));
  };

  // Executing what the conversation produced: facts onto the company record,
  // notes onto the activity trail, documents into the client's Drive folder.
  const runActs = async (list) => {
    const done = [];
    let nextCompanies = null;
    const FIELDS = { contactPerson: "contact person", designation: "designation", phone: "phone", email: "email", website: "website", address: "address", city: "city" };
    for (const a of Array.isArray(list) ? list : []) {
      try {
        if (a.type === "fact" && comp && FIELDS[a.field] && a.value != null && String(a.value).trim()) {
          const v = String(a.value).trim();
          nextCompanies = (nextCompanies || data.companies).map((c) => (c.id === comp.id
            ? { ...c, [a.field]: v, activity: [...(c.activity || []), { at: nowTS(), by: t.assignee, text: "Set " + FIELDS[a.field] + " = " + v + " (from the task chat)." }] } : c));
          done.push("✓ saved: " + FIELDS[a.field] + " = " + v + " — edit any time on the company Overview.");
        }
        if (a.type === "note" && comp && a.text) {
          nextCompanies = (nextCompanies || data.companies).map((c) => (c.id === comp.id
            ? { ...c, activity: [...(c.activity || []), { at: nowTS(), by: t.assignee, text: String(a.text).slice(0, 500) }] } : c));
          done.push("✓ noted on the company record.");
        }
        if (a.type === "file" && comp && a.fileName && a.content) {
          const okd = await drive.write(driveFolderName(comp), "", String(a.fileName), String(a.content));
          done.push(okd ? "✓ filed in Drive: " + a.fileName + " → " + driveFolderName(comp)
            : "✗ couldn't file " + a.fileName + " — is the client folder shared with the tool?");
        }
      } catch (e) { /* one bad action never sinks the chat */ }
    }
    if (nextCompanies && saveCompanies) saveCompanies(nextCompanies);
    return done;
  };

  const send = async () => {
    const q = draft.trim();
    if ((!q && !atts.length) || busy) return;
    const content = atts.length
      ? [...atts.map(({ _name, ...b }) => b), { type: "text", text: q || "See the attached." }]
      : q;
    const display = (q || "") + (atts.length ? (q ? "\n" : "") + atts.map((a) => "📎 " + a._name).join("  ") : "");
    const sentAtts = atts.map(({ _name, ...b }) => b);
    setAtts([]);
    const next = [...msgs, { role: "user", content, display, at: nowTS() }];
    persist(next); setDraft(""); setBusy(true); setNote("");

    const deal = deals.find((d) => d.companyId === t.companyId && !d.lost);
    const g = guideFor(t.stage);
    const owner = users.find((u) => u.id === t.assignee);
    const system = [
      "You are helping one person finish one task at Elecbits. Be short and concrete — they are mid-job, not reading a report.",
      "THE TASK: " + t.title,
      t.details ? "Detail: " + t.details : "",
      "Owner: " + (owner ? owner.name : "unassigned") + ". Due " + (t.due || "no date") +
        ((t.windowStart || t.windowEnd) ? ", window " + (t.windowStart || "…") + "–" + (t.windowEnd || "…") : "") + ".",
      (t.steps || []).length ? "Steps already written on it: " + t.steps.join(" · ") : "",
      (t.conditions || []).length ? "Contingencies: " + t.conditions.map((c) => "if " + c.if + " then " + c.then).join(" · ") : "",
      comp ? "THE ACCOUNT: " + comp.name + (comp.cid ? " (" + comp.cid + ")" : "") +
        [comp.city && ", " + comp.city, comp.industry && ", " + comp.industry].filter(Boolean).join("") +
        (comp.whatTheyDo ? ". They do: " + comp.whatTheyDo : "") : "No company linked to this task.",
      deal ? "THE DEAL: " + (deal.did || "") + " at stage " + stageName(deal.stage) + ", value " + fmtINR(deal.value) + "." : "",
      g ? "THIS TASK'S STAGE — " + stageName(t.stage) + ". " + g.action + ": " + g.whatToDo +
          " It should leave behind: " + g.produces +
          " The gate will ask: " + (DEFAULT_GATES[t.stage] || []).join(" | ") : "",
      comp ? "Their Drive folder is named exactly: " + driveFolderName(comp) : "",
      "",
      DRIVE_TOOL_PROMPT,
      "",
      "YOUR REAL JOB — carry this task to done:",
      "1. TAKE the information the person has (ask for what is missing — the who, the when, the number; they can paste screenshots and attach files right here).",
      "2. CHECK its quality against what this task must produce. Thin or mismatched data gets a follow-up question, not a filing.",
      "3. When the data is good, ACT — file it. End your reply with ONE line:",
      'TASK_ACT_JSON {"actions":[{"type":"fact","field":"contactPerson|designation|phone|email|website|address|city","value":"..."} | {"type":"note","text":"a dated note for the company activity trail"} | {"type":"file","fileName":"e.g. Stakeholder-Notes-' + todayStr() + '.txt","content":"the document text, complete"}]}',
      "fact = updates the company record (the person can edit it later on the Overview). note = the activity trail. file = creates the document in the client's Drive folder. Never emit the line when nothing was collected; never show its contents in prose.",
      "Answer from what you are given. If you genuinely do not know, say so and say what would settle it — never invent a file, a figure or a commitment.",
    ].filter(Boolean).join("\n");

    try {
      const convo = next.slice(-12).map((m) => ({ role: m.role, content: m.content }));
      const { reply, notes } = await askWithDrive(system, convo);
      const acts = extractMarkedJSON(reply, "TASK_ACT_JSON");
      const done = await runActs(acts && acts.actions);
      const shown = stripToolLines(String(reply).replace(/TASK_ACT_JSON[\s\S]*$/, "")).trim()
        + (done.length ? "\n\n" + done.join("\n") : "");
      persist([...next, { role: "assistant", content: shown, at: nowTS() }]);
      if (t.companyId) logClientChat(t.assignee, t.companyId, "task: " + String(t.title).slice(0, 40),
        [{ role: "user", content: display, atts: sentAtts }, { role: "assistant", content: shown }]);
      if (notes.length) setNote(notes.join(" · "));
    } catch (e) {
      persist([...next, { role: "assistant", content: "Could not reach the assistant. Your message is kept — try again.", at: nowTS() }]);
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col border border-slate-200 rounded-lg bg-white overflow-hidden" style={{ minHeight: 220 }}>
      <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-2">
        <Bot size={13} className="text-blue-600" />
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mr-auto">Talk it through</span>
        {t.companyId && <input type="date" value={histDate} onChange={(e) => setHistDate(e.target.value)} max={todayStr()}
          className="text-[10px] border border-slate-200 rounded px-1 py-0.5 text-slate-500 bg-white" title="Read a previous day's chat" />}
        {msgs.length > 0 && !histDate && (
          <button onClick={() => persist([])} className="text-[11px] text-slate-400 hover:text-red-500">clear</button>
        )}
      </div>
      {histDate && (
        <div className="px-3 py-1 bg-amber-50 border-b border-amber-200 flex items-center gap-2">
          <span className="text-[10.5px] text-amber-800 mr-auto">log · {fmtDate(histDate)}</span>
          <button onClick={() => setHistDate("")} className="text-[10.5px] text-blue-600 hover:underline">back to live →</button>
        </div>
      )}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-2 space-y-2" style={{ maxHeight: 260 }}>
        {histDate ? (<>
          {hist === null && <p className="text-[11.5px] text-slate-400 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> opening the log…</p>}
          {hist && !hist.length && <p className="text-[11.5px] text-slate-400">Nothing logged for {fmtDate(histDate)}.</p>}
          {(hist || []).map((m, i) => (
            <div key={i} className={cls("text-[12.5px] leading-relaxed", m.role === "user" ? "text-slate-800" : "text-slate-600")}>
              {m.kind && <span className="text-[9px] font-bold uppercase tracking-wide text-purple-500 mr-1.5">{m.kind}</span>}
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mr-1.5">{m.role === "user" ? "you" : "ai"}</span>
              <span className="whitespace-pre-wrap">{typeof m.content === "string" ? m.content : "📎"}</span>
              {(m.images || []).length > 0 && <span className="flex gap-1.5 mt-1 flex-wrap">
                {m.images.slice(0, 4).map((src, k) => <a key={k} href={src} target="_blank" rel="noreferrer"><img src={src} alt="attachment" className="h-16 rounded border border-slate-200 object-cover" /></a>)}
              </span>}
            </div>
          ))}
        </>) : (<>
          {msgs.length === 0 && (
            <p className="text-[11.5px] text-slate-400">
              It knows this task, the account, the deal and what the stage has to produce — and it can look in {comp ? "their" : "the"} Drive folder. Give it what you have (paste a screenshot straight in) — it checks the quality, then files it: the record, the trail, or a document in the client's folder.
            </p>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cls("text-[12.5px] leading-relaxed", m.role === "user" ? "text-slate-800" : "text-slate-600")}>
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mr-1.5">{m.role === "user" ? "you" : "ai"}</span>
              <span className="whitespace-pre-wrap">{m.display || (typeof m.content === "string" ? m.content : "📎")}</span>
            </div>
          ))}
          {busy && <p className="text-[11.5px] text-slate-400 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> thinking…</p>}
          {note && !busy && <p className="text-[10.5px] text-slate-400 italic">{note}</p>}
        </>)}
      </div>
      <div className="border-t border-slate-100 p-2">
        {atts.length > 0 && (
          <p className="text-[10.5px] text-slate-500 mb-1">{atts.map((a, i) => (
            <span key={i} className="inline-flex items-center gap-1 mr-2.5">📎 {a._name}
              <button onClick={() => setAtts(atts.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500"><X size={10} /></button></span>
          ))}</p>
        )}
        <div className="flex items-center gap-1.5">
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files || []); e.target.value = ""; }} />
          <button title="Attach a file or image" onClick={() => fileRef.current && fileRef.current.click()}
            className="text-slate-400 hover:text-blue-600 p-1 flex-none"><Paperclip size={14} /></button>
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} onPaste={onPaste}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="what should I do next? (paste an image straight in)" className="text-[12.5px]" />
          <Btn size="sm" kind="primary" disabled={busy || (!draft.trim() && !atts.length)} onClick={send}><Send size={12} /></Btn>
        </div>
      </div>
    </div>
  );
}

/* Where the deal exactly is — no questionnaires, just the position: the
   phase strip, why it sits there, and the committed step. */
function DealPosition({ data, companyId }) {
  const deal = (data.deals || []).filter((x) => x.companyId === companyId && !x.lost && x.stage !== "po")
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
  if (!deal) return null;
  const phase = deal.temperature || "cold";
  const idx = ["cold", "warm", "rfq", "hot"].indexOf(phase);
  const vel = tempVelocity(deal);
  const ns = nextStepState(deal, data.tasks, data.deals);
  return (
    <div className="mt-3 pt-3 border-t border-dashed border-slate-200">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">Where the deal is · <span className="font-mono">{deal.did}</span></p>
      <div className="flex gap-1">
        {["cold", "warm", "rfq", "hot"].map((k, i) => (
          <div key={k} className="flex-1 text-center">
            <div className={cls("h-1.5 rounded-full", i < idx ? "bg-slate-300" : i === idx ? "bg-blue-500" : "bg-slate-100")} />
            <p className={cls("text-[10px] font-mono mt-1", i === idx ? "text-blue-700 font-bold" : "text-slate-400")}>{k}{i === idx ? " · " + vel[k] + "d" : ""}</p>
          </div>
        ))}
      </div>
      {deal.temperatureWhy && <p className="text-[11.5px] text-slate-600 mt-2 leading-snug">{deal.temperatureWhy}</p>}
      {ns.key === "overdue" ? <p className="text-[11.5px] font-semibold text-red-600 mt-1.5">OVERDUE since {fmtDate(ns.due)}: {commitLine(deal, ns)}</p>
        : ns.key === "committed" ? <p className="text-[11.5px] text-slate-600 mt-1.5">next: {commitLine(deal, ns)}</p>
        : <p className="text-[11.5px] text-amber-700 mt-1.5">{ns.unowned ? ns.unowned + " task" + (ns.unowned === 1 ? "" : "s") + " with nobody assigned" : "nothing committed"}</p>}
    </div>
  );
}

function WorkWindow({ task: t, data, saveTasks, saveCompanies, onClose, onComplete }) {
  const { users, companies, tasks } = data;
  const comp = companies.find((c) => c.id === t.companyId);
  const who = users.find((u) => u.id === t.assignee);
  const [brief, setBrief] = useState(briefOk((t.ai || {}).brief) ? (t.ai || {}).brief : null);

  useEffect(() => {
    let alive = true;
    if (!brief) getBrief(t, comp, who).then((b) => {
      if (!alive) return;
      setBrief(b);
      saveTasks(tasks.map((x) => (x.id === t.id ? { ...x, ai: { ...(x.ai || {}), brief: b } } : x)));
    });
    return () => { alive = false; };
  }, [t.id]);

  return (
    <Modal title={t.title} onClose={onClose} wide
      footer={<>
        <Btn onClick={onClose}>Save progress</Btn>
        <Btn kind="primary" onClick={onComplete}><CheckCircle2 size={14} /> Complete Now</Btn>
      </>}>
      <p className="text-xs text-slate-400 -mt-2 mb-4">
        {[comp && comp.name, who && who.name, (t.windowStart || t.windowEnd) ? (t.windowStart || "…") + "–" + (t.windowEnd || "…") : null]
          .filter(Boolean).join(" · ")} · scope and the deal's position on the left, the AI on the right
      </p>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <TaskScopeCard task={t} comp={comp} brief={brief} companies={companies}
            onLink={(id) => saveTasks(tasks.map((x) => (x.id === t.id ? { ...x, companyId: id } : x)))} />
          {/* No questionnaires — just where the deal exactly is. */}
          <DealPosition data={data} companyId={t.companyId} />
        </div>
        <div className="space-y-3">
          <TaskChat task={t} comp={comp} data={data} saveTasks={saveTasks} saveCompanies={saveCompanies} />
        </div>
      </div>
    </Modal>
  );
}

/* My Tasks = one room for the whole working day: the Scrum Master chat on
   the left (free-flowing — it files next steps, marks activities, raises
   tasks), and the live task list on the right, where anything can also be
   finished by plain clicking. Same data, two doors. */
/* <main key={tab}> remounts every view on every tab change, so clicking a
   project name and coming back would otherwise reset the grouping, the
   filters and the scroll position — the exact cost that stops people using
   the link. Same shape as the dashboard's own filter memory. */
const TASK_FILTER_KEY = (userId) => "eb.tasks.filters.v1." + (userId || "anon");

function MyTasksView({ me, data, saveTasks, saveScrums, saveDeals, saveCompanies, openCompany, openDeal, focusCompanyId }) {
  // `deals` is here so a task raised from this side can name its project —
  // without it every task written here was company-wide, which on a client
  // with several live projects means it reaches none of their deal rooms.
  const { users, companies, tasks, deals } = data;
  const [showDone, setShowDone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ title: "", companyId: "", dealId: "", due: localISO(new Date(Date.now() + 86400000)), assignee: me.id });
  const today = todayStr();
  const tomorrow = localISO(new Date(Date.now() + 86400000));

  const canTeam = me.role !== "agent";
  /* Company-wide numbers are admin-only, and deliberately stricter than
     canTeam: a dept_head keeps Mine/Team and does not get the overview. */
  const canAllTasks = me.role === "admin";

  /* What this screen looked like when it was last left. Read once, as a
     plain value rather than state: it seeds the initialisers below and is
     never consulted again. */
  const saved = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(TASK_FILTER_KEY(me.id)) || "null") || {}; }
    catch (e) { return {}; }
  }, []);

  /* scope was being written to the saved blob but never read back, so a
     round trip through the Deal Room always landed on Mine. Restored here,
     re-checked against the role: a demoted ex-admin must not be parked on
     the overview by a stale localStorage entry. */
  const [scope, setScope] = useState(
    saved.scope === "overview" ? (canAllTasks ? "overview" : "mine")
    : saved.scope === "team" ? (canTeam ? "team" : "mine")
    : "mine");
  const [group, setGroup] = useState(
    ["due", "company", "project", "person"].includes(saved.group) ? saved.group : "due");
  /* "all" | a person id | "__none__" (unassigned) | "__off__" (owner off the
     roster). The two sentinels are admin-only, so a stale one is dropped for
     anyone else rather than silently filtering their list to nothing. */
  const [personF, setPersonF] = useState(() => {
    const v = canTeam && saved.personF ? saved.personF : "all";
    return (!canAllTasks && String(v).startsWith("__")) ? "all" : v;
  });
  /* The overview's own filters. All three are inert outside the overview —
     every clause that reads them is gated — so a value left over from an
     earlier session can never filter the ordinary Mine or Team list. */
  const [cat, setCat] = useState(canAllTasks && CAT_BY_KEY[saved.cat] ? saved.cat : "all");
  const [statusF, setStatusF] = useState(["open", "doing", "done"].includes(saved.statusF) ? saved.statusF : "all");
  const [dueWin, setDueWin] = useState(
    ["overdue", "today", "7", "30", "none", "custom"].includes(saved.dueWin) ? saved.dueWin : "all");
  // A project the task-to-deal link points at — never a name match.
  const [projectF, setProjectF] = useState(saved.projectF || "all");
  const [q, setQ] = useState("");
  /* Arriving from a deal room's "update in My Tasks" lands filtered to that
     client. A plain visit starts unfiltered. It is a useState initialiser
     rather than an effect on purpose: an effect would snap the filter back
     to that client every time this screen re-rendered, so the person could
     never widen it again without leaving and coming back. */
  const [companyF, setCompanyF] = useState(focusCompanyId || saved.companyF || "all");
  const [dueFrom, setDueFrom] = useState(saved.dueFrom || today);
  const [dueTo, setDueTo] = useState(saved.dueTo || addDays(today, 30));
  /* True once a number has been clicked. Not persisted: coming back from the
     Deal Room restores the filters, and those are what put the list back. */
  const [pinned, setPinned] = useState(false);

  /* ── THE TASK → PROJECT LINK ───────────────────────────────────────────
     Resolved through task.dealId and nothing else. A task whose dealId is
     empty is an unlinked task and says so; it is never attached to a
     project by matching its company or reading its title, because a client
     with three live projects would get the wrong one and nobody would be
     able to tell. */
  /* Declared up here, not beside the filter chain: projectOpts' memo reads
     it during the same render, which is before a later const is assigned. */
  const ov = scope === "overview" && canAllTasks;
  const dealById = useMemo(() => new Map<string, any>((deals || []).map((d) => [d.id, d])), [deals]);
  const dealOf = (t) => (t.dealId ? dealById.get(t.dealId) || null : null);
  const companyById = useMemo(() => new Map<string, any>((companies || []).map((c) => [c.id, c])), [companies]);
  const userById = useMemo(() => new Map<string, any>((users || []).map((u) => [u.id, u])), [users]);
  /* data.users keeps inactive people rather than filtering them out, which
     is what makes "owner off the roster" a coherent category at all. */
  const activeIds = useMemo(() => new Set((users || []).filter((u) => u.active !== false).map((u) => u.id)), [users]);
  const ctx = { today, activeIds };

  /* Who may follow a project link. The same rule the pipeline board uses to
     decide what a person can see, so a task can never become a side door
     into a deal its owner would not be shown. The project's NAME still
     appears on their own task — that is context for work already assigned
     to them — but the link is inert. */
  const reachIds = useMemo(() => (me.role === "agent" ? [me.id]
    : me.role === "dept_head" ? [me.id, ...teamOf(me, users).map((u) => u.id)]
    : users.map((u) => u.id)), [me.id, me.role, users]);
  const rosterIds = useMemo(() => new Set(users.map((u) => u.id)), [users]);
  const mayOpen = (d) => !!d && !!openDeal
    && (onDealAny(d, reachIds) || (me.role !== "agent" && !dealPeople(d).some((id) => rosterIds.has(id))));

  // Search covers what someone would actually type: the task, the client,
  // the project and the Sales OS deal ID.
  const projectOpts = useMemo(() => {
    const live = new Set<string>();
    for (const t of tasks) {
      if (!t.dealId) continue;
      if (scope === "mine" && t.assignee !== me.id) continue;
      if (companyF !== "all" && t.companyId !== companyF) continue;
      // Narrows to the chosen employee, but only under the overview: on
      // Mine and Team the person filter is an existing control and this
      // would drop a project the user had already selected.
      if (ov && personF !== "all" && !String(personF).startsWith("__") && t.assignee !== personF) continue;
      live.add(t.dealId);
    }
    return [...live].map((id) => dealById.get(id)).filter(Boolean)
      .sort((a, b) => String(a.product || "").localeCompare(String(b.product || "")));
  }, [tasks, dealById, companyF, scope, ov, personF, me.id]);

  /* Sorting a filter result in place is safe; sorting `mine` or `tasks` is not. */
  const byDue = (list) => [...list].sort((a, b) => ((a.due || "9999") < (b.due || "9999") ? -1 : 1));
  const groupByDeal = (list) => {
    const m = new Map();
    for (const t of list) if (t.dealId) { if (!m.has(t.dealId)) m.set(t.dealId, []); m.get(t.dealId).push(t); }
    return [...m.entries()].sort((a, b) =>
      String((dealById.get(a[0]) || {}).product || "").localeCompare(String((dealById.get(b[0]) || {}).product || "")));
  };
  /* The heading of a project group. Clickable only where the viewer may open
     the deal — the same rule the row itself uses, so the two never disagree. */
  const projectHead = (key) => {
    if (key === "none") return <span className="text-slate-400 italic font-normal">Unlinked tasks</span>;
    const d = dealById.get(key);
    if (!d) return <span className="text-slate-400 italic font-normal">Unknown project</span>;
    const comp = companies.find((c) => c.id === d.companyId);
    return (
      <>
        {mayOpen(d)
          ? <button className="text-blue-600 hover:underline" onClick={() => openDeal(d.id)}>{d.product || "Untitled project"}</button>
          : <span>{d.product || "Untitled project"}</span>}
        {d.did && <span className="font-mono text-[10px] text-slate-400 font-normal">{d.did}</span>}
        {comp && group === "project" && <span className="text-[11px] text-slate-400 font-normal">{comp.name}</span>}
        <Chip color={phaseChip(phaseOfDeal(d))} className="!py-0 !px-1.5 !text-[10px]">{phaseLabel(phaseOfDeal(d))}</Chip>
      </>
    );
  };

  const needle = q.trim().toLowerCase();
  const hits = (t) => {
    if (!needle) return true;
    const d = dealOf(t), c = companyById.get(t.companyId);
    return [t.title, t.details, c && c.name, d && d.product, d && d.did]
      .filter(Boolean).join(" ").toLowerCase().includes(needle);
  };

  /* ── THE OVERVIEW'S FILTERS ────────────────────────────────────────────
     `ov` gates every clause below that the overview adds. Under Mine and
     Team the predicate is what it has always been, which is what keeps the
     regression surface to this one function. */
  /* One predicate for a person selection, shared by the list, the matrix
     rows and the By-person grouping — so the table, the group heading and
     the rows underneath cannot disagree about who owns what. */
  const rowTest = (key) => (t) =>
    key === "all" ? true
      : key === "__none__" ? !t.assignee
      : key === "__off__" ? (!!t.assignee && !userById.has(t.assignee))
      : t.assignee === key;
  const inDueWin = (t) =>
    dueWin === "all" ? true
      : dueWin === "overdue" ? (t.status !== "done" && !!t.due && t.due < today)
      : dueWin === "today" ? (t.status !== "done" && t.due === today)
      : dueWin === "7" ? (t.status !== "done" && !!t.due && t.due >= today && t.due <= addDays(today, 7))
      : dueWin === "30" ? (t.status !== "done" && !!t.due && t.due >= today && t.due <= addDays(today, 30))
      : dueWin === "none" ? (t.status !== "done" && !t.due)
      : (!!t.due && (!dueFrom || t.due >= dueFrom) && (!dueTo || t.due <= dueTo));
  /* Clicking a Completed count has to show completed work. Without this the
     list's last clause drops every done task and the drill opens empty,
     which reads as data loss rather than as a hidden filter. */
  const effShowDone = showDone || (ov && (cat === "done" || statusF === "done"
    || (CAT_BY_KEY[cat] && CAT_BY_KEY[cat].axis === "own")));

  const mine = tasks.filter((t) =>
    (scope === "mine" ? t.assignee === me.id : true) &&
    rowTest(personF)(t) &&
    (companyF === "all" || t.companyId === companyF) &&
    (projectF === "all" || (projectF === "none" ? !t.dealId : t.dealId === projectF)) &&
    hits(t) &&
    (!ov || cat === "all" || CAT_BY_KEY[cat].test(t, ctx)) &&
    (!ov || statusF === "all" || t.status === statusF) &&
    (!ov || inDueWin(t)) &&
    (effShowDone ? true : t.status !== "done"));
  /* How many rows these filters would return if completed work were not
     being hidden. Lets the empty state tell the truth about WHY it is
     empty, rather than guessing from which filter happens to be set. */
  const mineIgnoringDone = tasks.filter((t) =>
    (scope === "mine" ? t.assignee === me.id : true) &&
    rowTest(personF)(t) &&
    (companyF === "all" || t.companyId === companyF) &&
    (projectF === "all" || (projectF === "none" ? !t.dealId : t.dealId === projectF)) &&
    hits(t) &&
    (!ov || cat === "all" || CAT_BY_KEY[cat].test(t, ctx)) &&
    (!ov || statusF === "all" || t.status === statusF) &&
    (!ov || inDueWin(t))).length;
  const projectGroups = groupByDeal(mine);
  const buckets = [
    ["Overdue", mine.filter((t) => t.status !== "done" && t.due && t.due < today)],
    ["Today", mine.filter((t) => t.due === today)],
    ["Tomorrow", mine.filter((t) => t.due === tomorrow)],
    ["Later / no date", mine.filter((t) => (!t.due || t.due > tomorrow) && !(t.status !== "done" && t.due && t.due < today))],
    /* A task finished after its due date matches none of the four buckets
       above — Overdue excludes done, Today and Tomorrow need an exact date,
       Later needs a future date — so it is counted in the total and rendered
       in no bucket. That hole predates this change and is left alone
       everywhere except the overview, where a management screen that drops
       rows would be worse than a new heading. No existing row moves. */
    ...(ov ? [["Completed, past its due date", mine.filter((t) => t.status === "done" && t.due && t.due < today)]] : []),
  ];

  /* Remember the view, and put it back. The ref mirrors current state so
     the unmount write (the one that matters when a project link takes the
     user to the Deal Room) does not read a stale closure. */
  const viewRef = useRef(null);
  viewRef.current = { group, personF, companyF, projectF, showDone,
    scope: canTeam ? scope : undefined,
    cat: canAllTasks ? cat : undefined, statusF, dueWin, dueFrom, dueTo };
  const scrollY = useRef(0);
  const persist = (y = null) => {
    try {
      localStorage.setItem(TASK_FILTER_KEY(me.id),
        JSON.stringify({ ...viewRef.current, y: y == null ? scrollY.current : y }));
    } catch (e) { /* a full or blocked store is not worth breaking the page for */ }
  };
  useEffect(() => { persist(); }, [group, personF, companyF, projectF, showDone, scope, cat, statusF, dueWin, dueFrom, dueTo]);
  useEffect(() => {
    const onScroll = () => { scrollY.current = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });
    // Restore after the list has rendered — before that there is nothing
    // tall enough to scroll.
    const h = setTimeout(() => { const y = Number(saved.y) || 0; if (y > 0) window.scrollTo(0, y); }, 80);
    return () => { window.removeEventListener("scroll", onScroll); clearTimeout(h); persist(); };
  }, []);

  const toggle = (t) => saveTasks(tasks.map((x) => x.id === t.id ? { ...x, status: "open", doneAt: null } : x));

  /* ── CLOSING A TASK WITHOUT THE INTERVIEW ───────────────────────────────
     The normal way out is TaskCloseFlow: it fetches an AI brief, asks every
     question on it, can demand a file in Drive, and then grades the answer.
     That is right for the person who did the work — it is how the evidence
     gets captured — and wrong for an admin going down a list of other
     people's overdue items deciding which ones are simply finished.

     So: admins get one click. No brief, no questions, no evidence, no
     Start first.

     It is honest about itself rather than pretending the gate was passed.
     The row records WHO waved it through, and the list says "closed by
     admin" where a properly closed task says "gate 8/10" — so the two are
     never mistaken for each other in a report or a week's time.

     No confirm step, deliberately: the user asked for fewer questions, and
     unlike deleting this is reversible — the green tick reopens it. */
  const fastDone = (t) => saveTasks(tasks.map((x) => (x.id !== t.id ? x : {
    ...x, status: "done", doneAt: nowTS(),
    ai: { ...(x.ai || {}), verdict: "admin", closedBy: me.id, closedAt: nowTS(),
          note: "Closed by an admin without the completion checks." },
  })));
  /* Deleting is explicit — the sync layer never prunes, so the DB row must go
     here. The second line is not bookkeeping: branched_from is a self-FK with
     `on delete set null` (13-task-gate.sql:11), so deleting a parent silently
     nulls its children in the database while this browser still has them
     pointing at the dead id. syncTasks upserts the whole array, so the next
     save would be rejected by the FK in full — every task write in the
     session, until a reload. Cut the children loose here as well. */
  const remove = (t) => { deleteTask(t.id); saveTasks(detachChildren(tasks, t.id)); };

  /* Carried from the ODM PMS: a row offers only the buttons this viewer is
     allowed to press. Seeing a task is not the same as owning it — the
     Mine/Team toggle above decides what is on screen, this decides what can
     be done to it. Admin acts on anything; a dept head on their own team. */
  const teamIds = useMemo(() => new Set(teamOf(me, users).map((u) => u.id)), [me, users]);
  const canAct = (t) => t.assignee === me.id || t.author === me.id || me.role === "admin"
    || (me.role === "dept_head" && teamIds.has(t.assignee));

  /* Also from the PMS: deleting arms first and deletes second, and looking
     away for four seconds disarms it. remove() calls deleteTask() straight
     against the DB with no undo — one stray click must not be enough. One
     task armed at a time; the id lives here so a parent re-render (a filter
     change, a sync) cannot strand a row in the armed state. */
  const [armDel, setArmDel] = useState(null);
  useEffect(() => { if (!armDel) return; const h = setTimeout(() => setArmDel(null), 4000); return () => clearTimeout(h); }, [armDel]);
  const add = () => {
    if (!f.title.trim()) return;
    // A project was pickable here; if one was not picked, the lone-deal
    // fallback still files it correctly on a single-project client.
    const dealId = f.dealId || soleDealId(f.companyId, deals);
    saveTasks([makeTask({ companyId: f.companyId, dealId, assignee: f.assignee,
      author: me.id, title: f.title, due: f.due }), ...tasks]);
    setAdding(false); setF({ ...f, title: "" });
  };

  const [closing, setClosing] = useState(null);   // the task being closed
  const [working, setWorking] = useState(null);   // task whose Work window is open
  // Start is instant: the row flips to "doing" with no modal and no AI wait.
  const startTask = (t) => {
    saveTasks(tasks.map((x) => (x.id === t.id
      ? { ...x, status: "doing", work: { ...(x.work || {}), startedAt: (x.work || {}).startedAt || nowTS() } }
      : x)));
    setWorking({ ...t, status: "doing" });
  };

  const TaskRow = ({ t }) => {
    const comp = companyById.get(t.companyId);
    const deal = dealOf(t);
    const canOpen = mayOpen(deal);
    const who = userById.get(t.assignee);
    const secs = overdueSecs(t);
    const W = t.work || {}, A = t.ai || {};
    const mayAct = canAct(t);
    return (
      <div>
        <div className="flex items-center gap-2.5 border border-slate-200 rounded-md px-3 py-2 bg-white">
          {t.status === "open" && <span className="w-4 h-4 rounded-full border border-slate-300 flex-none" />}
          {t.status === "doing" && (mayAct
            ? <button title="Complete this task" onClick={() => setClosing(t)} className="w-4 h-4 rounded-full border-2 border-blue-500 flex-none hover:bg-blue-50" />
            : <span className="w-4 h-4 rounded-full border-2 border-blue-500 flex-none" />
          )}
          {t.status === "done" && (mayAct
            ? <button title="Reopen" onClick={() => toggle(t)} className="w-4 h-4 rounded border bg-green-600 border-green-600 text-white flex-none flex items-center justify-center"><Check size={11} /></button>
            : <span className="w-4 h-4 rounded border bg-green-600 border-green-600 text-white flex-none flex items-center justify-center"><Check size={11} /></span>
          )}
          <div className="min-w-0 mr-auto">
            <p className={cls("text-sm", t.status === "done" ? "line-through text-slate-400" : "text-slate-800")}>{t.title}
              {t.status === "doing" && <span className="ml-1.5 text-[10px] text-blue-600 uppercase">in progress</span>}
              {/* branched_from carries two meanings now: the child a blocked
                  task spawned, and a sub-task written under a parent. Both
                  are "part of something bigger", which is what to show. */}
              {t.branchedFrom && (
                <span className="ml-1.5 text-[10px] text-purple-600 uppercase"
                  title={(() => { const p0 = tasks.find((x) => x.id === t.branchedFrom); return p0 ? "Part of: " + p0.title : "Part of another task"; })()}>
                  sub-task
                </span>
              )}
              {t.escalated && <span className="ml-1.5 text-[10px] text-red-600 uppercase">escalated</span>}</p>
            {/* Where this task lives. The project is the thing a salesperson
                navigates by, so it leads; the company sits behind it and the
                deal code is there for anyone cross-referencing the pipeline. */}
            <p className="text-xs flex items-center gap-1.5 flex-wrap mt-0.5">
              {comp && <button className="text-slate-500 hover:underline hover:text-slate-700" onClick={() => openCompany(comp.id)}>{comp.name}</button>}
              {comp && <span className="text-slate-300">/</span>}
              {deal
                ? (canOpen
                  ? <button className="font-medium text-blue-600 hover:underline" title={"Open the deal room for " + (deal.product || deal.did)}
                      onClick={() => openDeal(deal.id)}>{deal.product || "Untitled project"}</button>
                  : <span className="font-medium text-slate-600" title="You do not have access to this project">{deal.product || "Untitled project"}</span>)
                : <span className="text-slate-400 italic" title="This task is not linked to any deal">Unlinked task</span>}
              {deal && deal.did && <span className="font-mono text-[10px] text-slate-400">{deal.did}</span>}
              {deal && <Chip color={phaseChip(phaseOfDeal(deal))} className="!py-0 !px-1.5 !text-[10px]">{phaseLabel(phaseOfDeal(deal))}</Chip>}
            </p>
            <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
              {who && scope !== "mine" && <span>{who.name}{ov && who.active === false ? " (inactive)" : ""}</span>}
              {ov && !t.assignee && <span className="text-amber-700 font-medium">unassigned</span>}
              {ov && !!t.assignee && !who && <span className="text-amber-700 font-medium">owner not on the roster</span>}
              {(t.windowStart || t.windowEnd) && <span className="font-mono">{t.windowStart || "…"}–{t.windowEnd || "…"}</span>}
              {t.due && <span>due {fmtDate(t.due)}</span>}
              {secs > 0 && <span className="text-red-600 font-mono font-semibold flex items-center gap-0.5"><Clock size={10} /> OVERDUE {fmtDur(secs)}</span>}
              {t.status === "doing" && W.startedAt && <span>started {fmtTime(W.startedAt)}</span>}
              <span className="uppercase text-[10px] tracking-wide">{t.source}</span>
              {t.status === "done" && A.score != null && <span className="text-green-600 font-mono">gate {A.score}/10</span>}
              {t.status === "done" && A.offline && <span className="text-amber-600">checked offline</span>}
              {t.status === "done" && A.verdict === "branched" && <span className="text-purple-600">branched</span>}
              {/* Waved through rather than gated. Said plainly here so a
                  closed task is never read as evidence that it was done. */}
              {t.status === "done" && A.verdict === "admin" && (
                <span className="text-slate-500" title={"Closed without the completion checks by "
                  + ((userById.get(A.closedBy) || {}).name || "an admin")}>
                  closed by admin{A.closedBy && A.closedBy !== t.assignee ? " (" + ((userById.get(A.closedBy) || {}).name || "?").split(" ")[0] + ")" : ""}
                </span>
              )}
            </p>
            {/* Management columns. Only under the overview, so an ordinary
                task list keeps the two tight lines it has today. */}
            {ov && (() => {
              const u = lastUpdate(t);
              /* There is no assigned-date column. The one real assignment
                 date in the system is a reassignment logged in edits; for
                 anything else the honest answer is when the row was
                 written, said in those words. */
              const re = (Array.isArray(t.edits) ? t.edits : []).filter((e) => e && e.field === "assignee").slice(-1)[0];
              return (
                <p className="text-xs flex items-center gap-1.5 flex-wrap mt-0.5">
                  <Chip color={t.status === "done" ? "green" : t.status === "doing" ? "blue" : "slate"} className="!py-0 !px-1.5 !text-[10px]">
                    {t.status === "done" ? "completed" : t.status === "doing" ? "in progress" : "pending"}
                  </Chip>
                  {re && re.at
                    ? <span className="text-slate-400" title={"Reassigned on " + fmtDate(re.at) + " — the only assignment date Sales OS actually records."}>reassigned {fmtDate(re.at)}</span>
                    : t.createdAt ? <span className="text-slate-400"
                        title="When the task row was created. Sales OS records no separate assignment date, so a task reassigned later still shows when it was first written.">added {fmtDate(t.createdAt)}</span> : null}
                  {u
                    ? <span className="text-slate-500 truncate max-w-[26rem]" title={fmtDate(u.at) + " — " + u.text}>
                        last update {fmtDate(u.at)} — {u.text}
                      </span>
                    : <span className="text-slate-300 italic" title="Nothing has been recorded against this task since it was written. That is a recording gap, not necessarily a lack of progress.">no update logged</span>}
                </p>
              );
            })()}
          </div>
          {mayAct && t.status === "open" && <Btn size="sm" kind="primary" onClick={() => startTask(t)}><Play size={12} /> Start</Btn>}
          {mayAct && t.status === "doing" && <>
            <Btn size="sm" onClick={() => setWorking(t)}><FileText size={12} /> Work window</Btn>
            <Btn size="sm" kind="primary" onClick={() => setClosing(t)}><CheckCircle2 size={12} /> Complete Now</Btn>
          </>}
          {/* The admin's way out. A quiet text link rather than a third
              button: it must not compete with "Complete Now", which is
              still the right route for whoever actually did the work. */}
          {me.role === "admin" && t.status !== "done" && (
            <button onClick={() => fastDone(t)}
              title="Mark done now — skips the questions and the evidence check, and is recorded as closed by you"
              className="text-[11px] text-slate-400 hover:text-green-700 hover:underline flex-none">mark done</button>
          )}
          {!mayAct && <span className="text-[10px] uppercase tracking-wide text-slate-400 flex-none">view only</span>}
          {mayAct && (armDel === t.id
            ? <Btn size="sm" kind="danger" onClick={() => { setArmDel(null); remove(t); }}><Trash2 size={12} /> Sure — delete</Btn>
            : <button onClick={() => setArmDel(t.id)} title="Delete this task" className="text-slate-300 hover:text-red-500"><Trash2 size={13} /></button>
          )}
        </div>
      </div>
    );
  };

  /* ═══ ADMIN: TEAM TASK OVERVIEW ════════════════════════════════════════
     The counts are computed over `scoped`, NOT over the list below. Company,
     project and search narrow it; person, status, due window and "show done"
     do not. Counting over the filtered list would collapse the table to one
     row with one non-zero number the instant a cell was clicked, which looks
     exactly like data loss. */
  const scoped = useMemo(() => tasks.filter((t) =>
    (companyF === "all" || t.companyId === companyF) &&
    (projectF === "all" || (projectF === "none" ? !t.dealId : t.dealId === projectF)) &&
    hits(t)), [tasks, companyF, projectF, needle, companyById, dealById]);

  /* One assign-once pass, not nine parallel filters — nine filters is how a
     dashboard ends up with counts that do not add up. Each task increments
     its owner's row once and each axis independently. */
  const counts: any = useMemo(() => {
    const blank = () => { const o: any = { total: 0 }; for (const c of CAT_DEFS) o[c.key] = 0; return o; };
    const rows = new Map<string, any>(), tot = blank();
    for (const t of scoped) {
      const key = !t.assignee ? "__none__" : (userById.has(t.assignee) ? t.assignee : "__off__");
      const r = rows.get(key) || blank();
      r.total++; tot.total++;
      for (const c of CAT_DEFS) if (c.test(t, ctx)) { r[c.key]++; tot[c.key]++; }
      rows.set(key, r);
    }
    return { rows, tot };
  }, [scoped, users, today]);

  /* Clicking a number sets every filter it implies at once, so the bar can
     never say something different from the headline. */
  const drill = (person, k) => {
    /* Explicitly pinned, because "Everyone × Total assigned" sets every
       filter to its default and would otherwise read as a dead click. */
    setPinned(true);
    setPersonF(person);
    setCat(k);
    setStatusF("all"); setDueWin("all");      // the category IS the filter
    /* A Completed drill leaves the checkbox alone and lets effShowDone
       carry it, so the box reads checked-and-locked rather than ticked and
       apparently ignorable. A Total drill genuinely includes done work, so
       there the box is ticked and stays the user's to untick. */
    setShowDone(k === "all");
    setGroup(person === "all" ? "person" : "due");
    if (typeof window !== "undefined") window.scrollTo(0, 0);
  };
  /* Two different intents, so two functions.

     "Back to the overview" means exactly that: drop the person too, or the
     panel never comes back and the button lies.

     A Mine/Team click only means "show me that scope". It must not discard
     a person selection or untick "show done" — both are ordinary controls
     that predate this feature. It does drop a sentinel, because no other
     scope renders an option for one. */
  const clearDrill = () => {
    setCat("all"); setStatusF("all"); setDueWin("all"); setPinned(false);
    setPersonF("all"); setShowDone(false);
  };
  const leaveOverview = () => {
    setCat("all"); setStatusF("all"); setDueWin("all"); setPinned(false);
    if (String(personF).startsWith("__")) setPersonF("all");
  };
  /* Under the overview the numbers come first; the list appears once a
     number has been clicked, or a filter set by hand. */
  const drilled = pinned || cat !== "all" || personF !== "all" || statusF !== "all" || dueWin !== "all";
  const listOpen = !ov || drilled;

  const rowsForTable = useMemo(() => {
    if (!ov) return [];
    const people = (users || [])
      .filter((u) => u.active !== false || (counts.rows.get(u.id) || {}).total)
      .map((u) => ({ id: u.id, name: u.name, inactive: u.active === false }));
    const extra = [{ id: "__none__", name: "Unassigned", flag: true },
                   { id: "__off__", name: "Owner not on the roster", flag: true }]
      .filter((x) => (counts.rows.get(x.id) || {}).total);
    /* Triage order, not alphabetical: the longest overdue list is the thing
       a manager opens this screen to find. */
    const key = (r) => (counts.rows.get(r.id) || { overdue: 0 }).overdue;
    return [...people.sort((a, b) => (key(b) - key(a)) || String(a.name).localeCompare(String(b.name))), ...extra];
  }, [ov, users, counts]);

  /* "No deadline" earns its column: without it the due-date cells only add
     up to a row's outstanding work when nobody has an undated task, and the
     legend would be stating an identity the table cannot satisfy. */
  const MATRIX_COLS = [
    ["total", "Total assigned"], ["overdue", "Overdue"], ["today", "Due today"],
    ["upcoming", "Upcoming"], ["nodate", "No deadline"],
    ["doing", "In progress"], ["done", "Completed"],
  ];

  const Num = ({ n, person, k, bold }) => (n
    ? <button type="button" onClick={() => drill(person, k)}
        className={cls("font-mono tabular-nums hover:underline hover:text-blue-600", bold && "font-semibold text-slate-800")}>{n}</button>
    : <span className="font-mono tabular-nums text-slate-300">0</span>);

  const TeamOverview = () => {
    const T: any = counts.tot;
    /* A guard rail, not a proof. As the classifier stands these three sums
       hold by construction, so they will not fire today; they exist to
       catch a later edit that breaks the partitioning — dropping a status
       clause from a due-date test, or widening two categories so they
       overlap. Cheap, and it fails loudly instead of quietly rendering
       eight confident numbers. */
    const sums = {
      status: T.open + T.doing + T.done === T.total,
      due: T.overdue + T.today + T.upcoming + T.nodate === T.open + T.doing,
      rows: [...counts.rows.values()].reduce((a, r) => a + r.total, 0) === scoped.length,
    };
    const reconciles = sums.status && sums.due && sums.rows;
    const tile = (k) => {
      const c = CAT_BY_KEY[k];
      return <Stat key={k} label={c.label} value={T[k]} dim={!T[k]} color={k === "overdue" && T[k] ? "red" : "blue"}
        sub={null} of={null} pct={null}
        onDrill={T[k] ? () => drill("all", k) : undefined}
        hint={k === "done" && T.done ? "Includes tasks closed by an admin without the completion checks." : null} />;
    };
    return (
      <div className="space-y-4 mb-5">
        {!reconciles && (
          <div className="bg-red-50 border border-red-300 rounded-lg px-3 py-2 text-xs text-red-700">
            These counts do not reconcile — treat them as unreliable and tell whoever maintains Sales OS.
          </div>
        )}
        {tasks.length >= 1000 && (
          <div className="bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-xs text-amber-800">
            {tasks.length} task rows loaded. The database returns at most 1000 rows per request, so these totals may be short. Narrow by company or project before trusting them.
          </div>
        )}

        <div>
          <p className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
            By status · <span className="font-mono text-slate-600">{T.total}</span> tasks
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">{["open", "doing", "done"].map(tile)}</div>
        </div>

        <div>
          <p className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
            By due date — open and in progress only · <span className="font-mono text-slate-600">{T.open + T.doing}</span> tasks
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">{["overdue", "today", "upcoming", "nodate"].map(tile)}</div>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            Two readings of the same {T.total} tasks, never added together. A pending task is also overdue, or due today, or upcoming, or undated — one of each, never two. Completed work is left out of the due-date row on purpose, so a task finished late is not counted both as done and as overdue.
          </p>
        </div>

        <div>
          <p className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Needs an owner</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {["unassigned", "offroster"].map(tile)}
            {/* Priority is not a column in this database and is not inferred
                from anything here — a made-up priority reads as a product
                decision nobody took. */}
            <NoSource what="Priority"
              why="Sales OS records no priority on a task, and none is inferred here. Due date is the only ordering signal, and the grouped lists below are ordered by it." />
          </div>
          {!T.unassigned && !T.offroster && (
            <p className="text-[11px] text-slate-400 mt-1.5">
              {companyF === "all" && projectF === "all" && !needle
                ? "Every task has an owner who is on the roster."
                : "No task matching these filters has lost its owner."}
              {" "}Both are watched so the first one that does surfaces here instead of disappearing.
            </p>
          )}
        </div>

        <div>
          <SectionTitle right={null}>Employee-wise summary</SectionTitle>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* The wrapper is load-bearing: <main> carries overflow-x-hidden,
                and this column is ~60% of the viewport. */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                  <th className="py-2.5 px-4">Employee</th>
                  {MATRIX_COLS.map(([, l]) => <th key={l} className="py-2.5 px-4">{l}</th>)}
                </tr></thead>
                <tbody>
                  {rowsForTable.map((u) => {
                    const r = counts.rows.get(u.id) || { total: 0 };
                    return (
                      <tr key={u.id} className={cls("border-b border-slate-100 last:border-0", u.flag && "bg-amber-50/40")}>
                        <td className="py-2.5 px-4">
                          <span className="flex items-center gap-2">
                            {!u.flag && <Avatar name={u.name} size="sm" />}
                            <span className={cls("text-slate-700", u.flag && "text-amber-800 font-medium")}>{u.name}</span>
                            {u.inactive && <Chip color="amber" className="!py-0 !px-1.5 !text-[10px]">inactive</Chip>}
                          </span>
                        </td>
                        {MATRIX_COLS.map(([k]) => (
                          <td key={k} className="py-2.5 px-4"><Num n={r[k] || 0} person={u.id} k={k === "total" ? "all" : k} bold={k === "total"} /></td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr className="border-t border-slate-300 bg-slate-50/60">
                    <td className="py-2.5 px-4 font-semibold text-slate-700">Everyone</td>
                    {MATRIX_COLS.map(([k]) => (
                      <td key={k} className="py-2.5 px-4"><Num n={T[k] || 0} person="all" k={k === "total" ? "all" : k} bold /></td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            Every number opens the list it counts, and the rows are sorted by overdue first. “In progress” and “Completed” are statuses. “Overdue”, “Due today”, “Upcoming” and “No deadline” are due dates on work that is not yet done, so those four add up to a row's outstanding tasks — its total minus its completed ones — not to its total.
            {scoped.length > 0 && <> {scoped.filter((t) => lastUpdate(t)).length} of {scoped.length} tasks here have anything recorded against them; the rest read “no update logged”, which means nothing was written down, not that nothing happened.</>}
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto grid gap-4 items-start xl:grid-cols-[minmax(0,25rem),minmax(0,1fr)]">
      {/* left: the daily conversation. Sticky and full-height on wide screens,
          a bounded card above the list on narrow ones. */}
      <div className="min-h-0 xl:sticky xl:top-4 h-[26rem] xl:h-[calc(100vh-6.5rem)]">
        <ScrumMasterPanel me={me} data={data} saveScrums={saveScrums} saveTasks={saveTasks} saveDeals={saveDeals} />
      </div>

      {/* right: the aligned tasks */}
      <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-auto">My Tasks</h1>
        {canTeam && (
          <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
            {/* Clicking a segment is an explicit "show me this", so it always
                clears a drill. A remount — coming back from the Deal Room —
                does not, which is what keeps that round trip intact. */}
            {["mine", "team", ...(canAllTasks ? ["overview"] : [])].map((s) => (
              <button key={s} onClick={() => { setScope(s); leaveOverview(); }}
                title={s === "overview" ? "Every employee's tasks, counted and drillable" : undefined}
                className={cls("px-3 py-1.5 font-medium", scope === s ? "bg-blue-600 text-white" : "bg-white text-slate-600")}>
                {s === "mine" ? "Mine" : s === "team" ? "Team" : "Team overview"}
              </button>
            ))}
          </div>
        )}
        {/* Under a Completed drill the category itself forces finished work
            into view, so the box is ticked and locked rather than sitting
            there looking broken. */}
        <label className={cls("text-xs flex items-center gap-1.5", effShowDone !== showDone ? "text-slate-400" : "text-slate-500")}
          title={effShowDone !== showDone ? "Locked on: you are looking at completed tasks." : undefined}>
          <input type="checkbox" checked={effShowDone} disabled={effShowDone !== showDone}
            onChange={(e) => setShowDone(e.target.checked)} /> show done
        </label>
        <Btn kind="primary" size="sm" onClick={() => setAdding(true)}><Plus size={13} /> New task</Btn>
      </div>

      {/* the PMS filter bar: grouping toggle · people · companies · count */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 flex flex-wrap items-center gap-2.5">
        <div className="flex rounded-lg border border-slate-300 overflow-hidden text-xs">
          {[["due", "By due date"], ["company", "By company"], ["project", "By project"], ["person", "By person"]].map(([k, l]) => (
            <button key={k} onClick={() => setGroup(k)} className={cls("px-3 py-1.5 font-medium flex items-center gap-1", group === k ? "bg-blue-600 text-white" : "bg-white text-slate-600")}>
              {k === "company" ? <Building2 size={12} /> : k === "project" ? <Columns size={12} /> : k === "person" ? <Users size={12} /> : <Clock size={12} />} {l}
            </button>
          ))}
        </div>
        {canTeam && (
          <Sel className="w-48" value={personF} onChange={(e) => { setPersonF(e.target.value); setCat("all"); }}>
            <option value="all">All people</option>
            {users.filter((u) => u.active !== false).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            {/* An inactive person keeps their OWN id as the option value. A
                controlled select whose value matches no option falls back to
                showing "All people" over a filtered list, which is how a
                drill into an ex-employee would quietly lie. */}
            {ov && (
              <optgroup label="Needs attention">
                <option value="__none__">Unassigned</option>
                <option value="__off__">Owner not on the roster</option>
                {users.filter((u) => u.active === false).map((u) => <option key={u.id} value={u.id}>{u.name + " (inactive)"}</option>)}
              </optgroup>
            )}
          </Sel>
        )}
        <Sel className="w-48" value={companyF} onChange={(e) => { setCompanyF(e.target.value); setProjectF("all"); }}>
          <option value="all">All companies</option>
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Sel>
        <Sel className="w-56" value={projectF} onChange={(e) => setProjectF(e.target.value)}>
          <option value="all">All projects</option>
          <option value="none">Unlinked tasks</option>
          {projectOpts.map((d) => <option key={d.id} value={d.id}>{(d.product || "Untitled project") + " \u00b7 " + (d.did || "")}</option>)}
          {/* Keep whatever is selected on the list even if the narrowing
              above dropped it, so the control never renders blank over a
              filter that is still being applied. */}
          {projectF !== "all" && projectF !== "none" && !projectOpts.some((d) => d.id === projectF) && (() => {
            const d = dealById.get(projectF);
            return <option value={projectF}>{(d ? (d.product || "Untitled project") + " \u00b7 " + (d.did || "") : "This project") + " — no task here"}</option>;
          })()}
        </Sel>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <Input className="w-56 !pl-8" placeholder="Search task, company, project, ID" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {/* Status and due date are separate axes, so they are separate
            controls. Setting either by hand clears the category, so the
            headline and the bar can never state two different things. */}
        {ov && (
          <Sel className="w-40" value={statusF} onChange={(e) => { setStatusF(e.target.value); setCat("all"); }}>
            <option value="all">Any status</option>
            <option value="open">Pending (open)</option>
            <option value="doing">In progress</option>
            <option value="done">Completed</option>
          </Sel>
        )}
        {ov && (
          <Sel className="w-44" value={dueWin} onChange={(e) => { setDueWin(e.target.value); setCat("all"); }}>
            <option value="all">Any due date</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
            <option value="7">Next 7 days</option>
            <option value="30">Next 30 days</option>
            <option value="none">No deadline</option>
            <option value="custom">Custom range…</option>
          </Sel>
        )}
        {ov && dueWin === "custom" && (
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            <Input type="date" className="w-36" value={dueFrom} onChange={(e) => setDueFrom(e.target.value)} />
            <span>to</span>
            <Input type="date" className="w-36" value={dueTo} onChange={(e) => setDueTo(e.target.value)} />
          </span>
        )}
        {!(ov && !drilled) && (
          <span className="ml-auto text-xs text-slate-500"><b className="text-slate-800 font-mono tabular-nums">{mine.length}</b> task{mine.length !== 1 ? "s" : ""}</span>
        )}
      </div>

      {/* What a clicked number opened. The table counts over company,
          project and search only, while the list below also honours the
          person, status and due filters — so when those differ, the two
          numbers legitimately differ and this strip says why. */}
      {ov && drilled && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 mb-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Team overview</span>
          <span className="text-slate-300">›</span>
          <span className="font-medium text-slate-800">
            {personF === "all" ? "Everyone"
              : personF === "__none__" ? "Unassigned"
              : personF === "__off__" ? "Owner not on the roster"
              : ((userById.get(personF) || {}).name || "Unknown person")}
          </span>
          {cat !== "all" && <><span className="text-slate-300">›</span><span className="font-medium text-slate-800">{CAT_BY_KEY[cat].label}</span></>}
          {statusF !== "all" && <Chip color="blue" className="">{CAT_BY_KEY[statusF].label}</Chip>}
          {dueWin !== "all" && <Chip color="blue" className="">{dueWin === "custom" ? dueFrom + " → " + dueTo : (CAT_BY_KEY[dueWin] || { label: dueWin === "7" ? "Next 7 days" : dueWin === "30" ? "Next 30 days" : "No deadline" }).label}</Chip>}
          <span className="text-slate-500">· <b className="font-mono tabular-nums text-slate-800">{mine.length}</b> task{mine.length !== 1 ? "s" : ""}</span>
          <Btn size="sm" className="ml-auto" disabled={false} title="" onClick={clearDrill}>Back to the overview</Btn>
        </div>
      )}

      {tasks.length === 0 && <Empty icon={ListTodo} title="No tasks yet" sub="Tasks arrive from the company chat, Daily Scrum, or by hand — and every one is tied to a company." action={<Btn kind="primary" onClick={() => setAdding(true)}><Plus size={14} /> New task</Btn>} />}
      {ov && !drilled && TeamOverview()}
      {/* A drill that lands on nothing must say so. The empty state above
          only fires when the company has no tasks at all, so without this a
          filtered-to-nothing list renders as a blank page. */}
      {listOpen && tasks.length > 0 && mine.length === 0 && (
        <Empty icon={ListTodo} title="Nothing here"
          sub={(!effShowDone && mineIgnoringDone > 0)
            ? "Every task matching these filters is complete — tick “show done” above to see them."
            : "No task matches these filters. Clear one and try again."}
          action={ov && drilled ? <Btn onClick={clearDrill} disabled={false} className="" title="">Back to the overview</Btn> : null} />
      )}
      {listOpen && group === "due" && (
        <div className="space-y-5">
          {buckets.map(([label, list]) => list.length > 0 && (
            <div key={label}>
              <p className={cls("text-xs font-semibold uppercase tracking-wide mb-2", label === "Overdue" ? "text-red-600" : "text-slate-500")}>{label} · {list.length}</p>
              <div className="space-y-1.5">{list.map((t) => <TaskRow key={t.id} t={t} />)}</div>
            </div>
          ))}
        </div>
      )}
      {/* Grouped by project: one card per deal, so a salesperson sees the
          whole of what a project is asking of them in one place. */}
      {listOpen && group === "project" && (
        <div className="space-y-5">
          {[...projectGroups, ["none", mine.filter((t) => !t.dealId)]].map(([key, list]) => list.length > 0 && (
            <div key={key} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2 flex-wrap">
                <Columns size={14} className="text-slate-400" />
                {projectHead(key)}
                <Chip color="blue" className="">{list.filter((t) => t.status !== "done").length} open</Chip>
              </p>
              <div className="space-y-1.5">{byDue(list).map((t) => <TaskRow key={t.id} t={t} />)}</div>
            </div>
          ))}
        </div>
      )}
      {listOpen && (group === "company" || group === "person") && (
        <div className="space-y-5">
          {(group === "company"
            ? [...companies.map((c) => [{ id: c.id, name: c.name }, mine.filter((t) => t.companyId === c.id)]),
               [{ id: "__nocomp__", name: "No company" }, mine.filter((t) => !t.companyId)]]
            : (ov
                ? [...users.map((u) => ({ id: u.id, name: u.name, inactive: u.active === false })),
                   { id: "__none__", name: "Unassigned", flag: true },
                   { id: "__off__", name: "Owner not on the roster", flag: true }]
                : users.filter((u) => u.active !== false).map((u) => ({ id: u.id, name: u.name }))
              ).map((u: any) => [u, mine.filter(rowTest(u.id))])
          ).map(([head, list]: any) => list.length > 0 && (
            <div key={head.id} className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2">
                {group === "person" && !head.flag ? <Avatar name={head.name} size="sm" /> : group === "person" ? null : <Building2 size={14} className="text-slate-400" />}
                <span className={cls(head.flag && "text-amber-800")}>{head.name}</span>
                {head.inactive && <Chip color="amber" className="!py-0 !px-1.5 !text-[10px]">inactive</Chip>}
                <Chip color="blue" className="">{list.filter((t) => t.status !== "done").length} open</Chip>
              </p>
              {/* Under a company, the projects are what distinguish one task
                  from the next — so they become subgroups, not a flat list. */}
              {group === "company"
                ? <div className="space-y-3">
                    {[...groupByDeal(list), ["none", list.filter((t) => !t.dealId)]].map(([key, sub]) => sub.length > 0 && (
                      <div key={key}>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5 flex items-center gap-1.5 flex-wrap">{projectHead(key)}</p>
                        <div className="space-y-1.5 pl-3 border-l-2 border-slate-100">{byDue(sub).map((t) => <TaskRow key={t.id} t={t} />)}</div>
                      </div>
                    ))}
                  </div>
                : <div className="space-y-1.5">{byDue(list).map((t) => <TaskRow key={t.id} t={t} />)}</div>}
            </div>
          ))}
        </div>
      )}
      {working && !closing && <WorkWindow task={tasks.find((x) => x.id === working.id) || working} data={data} saveTasks={saveTasks} saveCompanies={saveCompanies}
        onClose={() => setWorking(null)} onComplete={() => { const t = tasks.find((x) => x.id === working.id) || working; setWorking(null); setClosing(t); }} />}
      {closing && <TaskCloseFlow me={me} data={data} task={tasks.find((x) => x.id === closing.id) || closing} onClose={() => setClosing(null)} saveTasks={saveTasks} saveCompanies={saveCompanies} />}
      {adding && (
        <Modal title="New task" onClose={() => setAdding(false)}
          footer={<><Btn onClick={() => setAdding(false)}>Cancel</Btn><Btn kind="primary" disabled={!f.title.trim()} onClick={add}><Check size={14} /> Add</Btn></>}>
          <TaskFields f={f} setF={setF} users={users} companies={companies} deals={deals} me={me} />
        </Modal>
      )}
      </div>
    </div>
  );
}

/* ============================================================
   RESOURCES — carried from the ODM PMS Resources module, driven
   by this tool's data: Team View · Resource Planning · Efficiency
   ============================================================ */

/* ============================================================
   SCRUM MASTER — the daily AI check-in. Interaction IS attendance:
   no check-in by the 10:30 cutoff = absent for the day. The team
   scrum needs its transcript as proof or it counts as a NO, and
   the no's are counted per week — that is how the team lead is
   evaluated. Then it walks your companies, one by one, and every
   answer leaves a committed next step. (23-pipeline-brain.sql)
   ============================================================ */

const SM_CUTOFF_MIN = 10 * 60 + 30; // 10:30 IST

function istMinutesNow() {
  try {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
    const [h, m] = p.split(":").map(Number);
    return h * 60 + m;
  } catch (e) { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
}

/* The Scrum Master's brain: one system prompt carrying the person's whole
   book — phases, plans, pending activities, commitments — and a protocol
   for acting on what gets said. Tool lines are stripped before display. */
const smChatSystem = (me, ctx) => [
  "You are the SCRUM MASTER on the Elecbits Sales OS — a sharp, warm daily interviewer for " + me.name + ". Today is " + todayStr() + ".",
  "YOUR JOB, in order:",
  "1. If the team-scrum question is still open (see STATE), start by asking: did the team have its scrum discussion today? If they say yes, ask them to attach the transcript with the buttons under the chat (paste / upload / Fireflies) — a yes without a transcript counts as no. If no, note it without lecturing and move on.",
  "2. Walk their companies ONE AT A TIME, worst first (overdue commitments, then no committed step). For each: ask where things stand, question the OPEN TASKS by name, and pin down the next step WITH A DATE in their words. One or two questions per message, never a wall of text.",
  "3. When they give you something concrete, confirm it in one short line and move to the next thing. Keep the whole check-in under ten minutes of chat.",
  "4. NEVER take 'done' on faith. Before emitting an activity_done action, get one line of evidence — what exactly happened, with whom, when, and where the artefact lives (document name, mail thread). If they finished a committed step, tell them to close it in the Deal Room, where the AI checks the evidence (they can attach the doc or pull the mail chain there). A bare 'yes, done' gets a follow-up question, not an action.",
  "THEIR BOOK TODAY:\n" + ctx,
  "ACTING ON WHAT THEY SAY — end your reply with ONE line when (and only when) something concrete was agreed:",
  "SM_ACT_JSON {\"actions\":[{\"type\":\"team_scrum\",\"answer\":\"yes|no\"} | {\"type\":\"next_step\",\"company\":\"exact company name\",\"what\":\"...\",\"due\":\"YYYY-MM-DD\"} | {\"type\":\"task_done\",\"company\":\"exact company name\",\"task\":\"the open task's title, close to verbatim\"} | {\"type\":\"task_due\",\"company\":\"exact company name\",\"task\":\"the open task's title\",\"due\":\"YYYY-MM-DD\"} | {\"type\":\"task\",\"company\":\"exact company name\",\"title\":\"...\",\"due\":\"YYYY-MM-DD or empty\"}]}",
  "Dates: 'tomorrow' = " + localISO(new Date(Date.now() + 86400000)) + ". Never invent a date they did not say — ask for it instead. Never show the SM_ACT_JSON line's contents in prose.",
].join("\n");

function ScrumMasterPanel({ me, data, saveScrums, saveTasks, saveDeals }) {
  const { users, companies, deals, tasks, scrums } = data;
  const [session, setSession] = useState(undefined);  // undefined = loading, null = none yet
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [trOpen, setTrOpen] = useState(false);
  const [tr, setTr] = useState("");
  const [ffOn, setFfOn] = useState(false);
  const [ffBusy, setFfBusy] = useState(false);
  const trFileRef = useRef(null);
  const bodyRef = useRef(null);
  const today = todayStr();

  useEffect(() => {
    let a = true;
    loadScrumSessions(today).then((list) => {
      if (a) setSession(list.find((x) => x.personId === me.id && x.date === today) || null);
    });
    fetch("/api/fireflies?action=status").then((r) => r.json()).then((j) => a && setFfOn(!!j.connected)).catch(() => {});
    return () => { a = false; };
  }, []);
  // The date option: read a previous day's check-in, read-only.
  const [histDate, setHistDate] = useState("");
  const [histSess, setHistSess] = useState(null);
  useEffect(() => {
    if (!histDate || histDate === today) { setHistSess(null); if (histDate === today) setHistDate(""); return; }
    let a = true;
    loadScrumSessions(histDate).then((list) => {
      if (a) setHistSess(list.find((x) => x.personId === me.id && x.date === histDate) || { messages: [] });
    }).catch(() => a && setHistSess({ messages: [] }));
    return () => { a = false; };
  }, [histDate]);
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [session, busy]);

  // ── the book the Scrum Master reads from ──
  const myBook = companies.filter((c) => c.accountOwner === me.id).map((c) => {
    const d = deals.filter((x) => x.companyId === c.id && !x.lost)
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0] || null;
    return { c, d };
  });
  const bookCtx = myBook.length ? myBook.map(({ c, d }) => {
    if (!d) return "• " + c.name + " — no open deal.";
    const ns = nextStepState(d, tasks, deals);
    const pend = tasks.filter((t) => t.companyId === c.id && t.status !== "done").map((t) => t.title).slice(0, 6);
    return "• " + c.name + " — " + (d.temperature || "cold") + ", ₹" + (d.value || 0)
      + (ns.key === "overdue" ? "; COMMITMENT OVERDUE since " + fmtDate(ns.due) + " (" + commitLine(d, ns) + ")"
        : ns.key === "none" ? (ns.unowned ? "; NOT COMMITTED — " + ns.unowned + " task(s) with nobody assigned" : "; nothing committed")
        : "; committed: " + commitLine(d, ns))
      + (pend.length ? "; open tasks: " + pend.join(" | ") : "; no open tasks");
  }).join("\n") : "(no companies assigned)";

  const persist = (patch) => {
    const base = session || { personId: me.id, date: today, startedAt: nowTS(), onTime: istMinutesNow() <= SM_CUTOFF_MIN, messages: [], covered: [], status: "open", teamScrum: "" };
    const next = { ...base, ...patch };
    setSession(next);
    upsertScrumSession(next).then((saved) => { if (saved) setSession((cur) => (cur === next ? saved : cur)); });
    return next;
  };

  const stateNote = (sess) => "STATE: team scrum " + (sess.teamScrum ? "answered (" + sess.teamScrum + (sess.scrumNoteId ? ", transcript filed" : ", no transcript yet") + ")" : "NOT asked/answered yet") + ".";

  // ── executing what the conversation agreed ──
  const runActions = (list, sess) => {
    let nextDeals = deals, nextTasks = tasks, patch = {};
    for (const a of Array.isArray(list) ? list : []) {
      try {
        if (a.type === "team_scrum" && ["yes", "no"].includes(a.answer)) patch.teamScrum = a.answer;
        const comp = a.company ? (matchCompany(a.company, companies) || companies.find((c) => c.name === a.company)) : null;
        const deal = comp ? nextDeals.filter((x) => x.companyId === comp.id && !x.lost).sort((x, y) => (x.updatedAt < y.updatedAt ? 1 : -1))[0] : null;
        /* The Scrum Master's "next step" is a task, like everyone else's.
           It used to write the deal's own sentence AND raise a task that
           said the same thing. */
        if (a.type === "next_step" && deal && a.what
            && !openTaskDupe(nextTasks, comp.id, a.what, deal.id)) {
          nextTasks = [makeTask({ companyId: comp.id, dealId: deal.id, assignee: me.id, author: me.id,
            title: a.what, details: "From the Scrum Master check-in", due: a.due,
            source: "step", scrumNoteId: sess.scrumNoteId }), ...nextTasks];
        }
        if ((a.type === "task_done" || a.type === "activity_done") && comp && (a.task || a.activity)) {
          const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const want = norm(a.task || a.activity);
          let hit = false;
          nextTasks = nextTasks.map((x) => {
            if (hit || x.status === "done" || x.companyId !== comp.id) return x;
            if (norm(x.title).includes(want) || want.includes(norm(x.title))) { hit = true; return { ...x, status: "done", doneAt: nowTS() }; }
            return x;
          });
        }
        if (a.type === "task_due" && comp && a.task && a.due) {
          const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
          const want = norm(a.task);
          let hit = false;
          nextTasks = nextTasks.map((x) => {
            if (hit || x.status === "done" || x.companyId !== comp.id) return x;
            if (norm(x.title).includes(want) || want.includes(norm(x.title))) { hit = true; return { ...x, due: a.due }; }
            return x;
          });
        }
        if (a.type === "task" && a.title && !openTaskDupe(nextTasks, comp ? comp.id : "", a.title, deal ? deal.id : "")) {
          nextTasks = [makeTask({ companyId: comp ? comp.id : "", dealId: deal ? deal.id : soleDealId(comp ? comp.id : "", deals), assignee: me.id, author: me.id,
            title: a.title, details: "From the Scrum Master check-in", due: a.due || today, source: "scrum",
            scrumNoteId: sess.scrumNoteId }), ...nextTasks];
        }
      } catch (e) { /* one bad action never sinks the chat */ }
    }
    if (nextDeals !== deals) saveDeals(nextDeals);
    if (nextTasks !== tasks) saveTasks(nextTasks);
    return patch;
  };

  const converse = async (sess, userText) => {
    setBusy(true); setErr("");
    const msgs = userText === null ? sess.messages : [...sess.messages, { role: "user", content: userText, at: nowTS() }];
    if (userText !== null) persist({ messages: msgs });
    try {
      const convo = msgs.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
      if (!convo.length) convo.push({ role: "user", content: "Start today's check-in." });
      const reply = await withTimeout(askClaude(smChatSystem(me, bookCtx + "\n" + stateNote(sess)), convo, { maxTokens: 700 }), 30000);
      const acts = extractMarkedJSON(reply, "SM_ACT_JSON");
      const patch = runActions(acts && acts.actions, sess);
      const shown = String(reply).replace(/SM_ACT_JSON[\s\S]*$/, "").trim() || "Noted.";
      persist({ ...patch, messages: [...msgs, { role: "assistant", content: shown, at: nowTS() }] });
    } catch (e) { setErr("The Scrum Master couldn't reply — send that again."); }
    setBusy(false);
  };

  const start = () => { const sess = persist({}); converse(sess, null); };
  const send = () => { const t = input.trim(); if (!t || busy || !session || histDate) return; setInput(""); converse(session, t); };

  const fileTranscript = (text) => {
    const clean = String(text || "").trim();
    if (!clean || !session) return;
    const noteId = uid();
    saveScrums([{ id: noteId, userId: me.id, date: today, raw: "Team scrum — transcript filed from the Scrum Master check-in.",
      tasks: [], summary: "", createdAt: nowTS(), source: "transcript", transcript: clean, link: "", attendance: {}, blockers: [], decisions: [], ignored: "", transcriptUrl: "" }, ...scrums]);
    const sess = persist({ teamScrum: "yes", scrumNoteId: noteId });
    setTr(""); setTrOpen(false);
    mineTranscript(clean, { ...sess, scrumNoteId: noteId, teamScrum: "yes" });
  };

  // A filed transcript is not just attendance proof — the decisions in it
  // belong on the deals. Mine it: next steps with dates, activities finished,
  // tasks to raise, applied through the same runActions the live chat uses,
  // so the Deal Room and My Tasks reflect the meeting immediately.
  const mineTranscript = async (clean, sess) => {
    setBusy(true); setErr("");
    const keep = (obj) => { setSession(obj); upsertScrumSession(obj).then((saved) => { if (saved) setSession((cur) => (cur === obj ? saved : cur)); }); return obj; };
    const userMsg = { role: "user", content: "(Filed the team scrum transcript — " + clean.split(/\s+/).length + " words.)", at: nowTS() };
    let cur = keep({ ...sess, messages: [...(sess.messages || []), userMsg] });
    try {
      const convo = [...cur.messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content })).slice(0, -1),
        { role: "user", content: "Team scrum transcript below. Pull out ONLY what was decided about MY companies — next steps with dates, activities completed, new tasks — summarise what you found in a few short lines, and act on all of it via SM_ACT_JSON. Skip companies that are not in my book.\n\n" + clean.slice(0, 9000) }];
      const reply = await withTimeout(askClaude(smChatSystem(me, bookCtx + "\n" + stateNote(cur)), convo, { maxTokens: 800 }), 40000);
      const acts = extractMarkedJSON(reply, "SM_ACT_JSON");
      const patch = runActions(acts && acts.actions, cur);
      const shown = String(reply).replace(/SM_ACT_JSON[\s\S]*$/, "").trim() || "Transcript filed.";
      keep({ ...cur, ...patch, messages: [...cur.messages, { role: "assistant", content: shown, at: nowTS() }] });
    } catch (e) { setErr("Transcript filed, but I couldn't mine it — tell me the decisions in chat instead."); }
    setBusy(false);
  };

  const pullFireflies = async () => {
    setFfBusy(true); setErr("");
    try {
      const from = today + "T00:00:00+05:30", to = today + "T23:59:59+05:30";
      const j = await fetch("/api/fireflies?action=list&from=" + encodeURIComponent(from) + "&to=" + encodeURIComponent(to)).then((r) => r.json());
      const items = j.items || [];
      if (!items.length) { setErr("Fireflies has no meeting recorded today."); setFfBusy(false); return; }
      const pick = items.find((x) => /scrum|stand[- ]?up|daily/i.test(x.title || "")) || items[0];
      const t = await fetch("/api/fireflies?action=get&id=" + encodeURIComponent(pick.id)).then((r) => r.json());
      if (t.error) setErr("Fireflies: " + t.error); else fileTranscript(t.text || "");
    } catch (e) { setErr("Could not reach Fireflies."); }
    setFfBusy(false);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl h-full min-h-0 flex flex-col">
      <div className="px-4 pt-3 pb-2.5 border-b border-slate-100 flex items-center gap-2">
        <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center flex-none"><Mic size={14} /></span>
        <div className="mr-auto min-w-0">
          <p className="text-sm font-semibold text-slate-800 leading-tight">Scrum Master</p>
          <p className="text-[11px] text-slate-400 leading-tight truncate">Talk it through — steps and tasks land on the right.</p>
        </div>
        <input type="date" value={histDate} onChange={(e) => setHistDate(e.target.value)} max={todayStr()}
          className="text-[10px] border border-slate-200 rounded px-1 py-0.5 text-slate-500 bg-white flex-none" title="Read a previous day's check-in" />
        {session && session.scrumNoteId && <Chip color="green">scrum proven</Chip>}
        {session && session.teamScrum === "no" && <Chip color="red">no team scrum</Chip>}
      </div>
      {histDate && (
        <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2">
          <span className="text-[11px] text-amber-800 mr-auto">Check-in from {fmtDate(histDate)}</span>
          <button onClick={() => setHistDate("")} className="text-[11px] text-blue-600 hover:underline">back to today →</button>
        </div>
      )}
      {histDate ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {histSess === null && <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> opening…</p>}
          {histSess && !(histSess.messages || []).length && <p className="text-sm text-slate-400">No check-in on {fmtDate(histDate)}.</p>}
          {histSess && (histSess.messages || []).map((m, i) => (
            <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap leading-relaxed",
                m.role === "user" ? "bg-blue-600/80 text-white rounded-br-md" : "bg-slate-100 text-slate-700 rounded-bl-md")}>{m.content}</div>
            </div>
          ))}
        </div>
      ) : (
        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {session === undefined && <p className="text-sm text-slate-400 flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Loading…</p>}
          {session === null && (
            <div className="text-center py-10">
              <Mic size={28} className="mx-auto text-blue-600 mb-2" />
              <p className="text-sm font-semibold text-slate-800">Ready for today's check-in?</p>
              <p className="text-xs text-slate-400 mt-1 mb-3">{myBook.length} compan{myBook.length === 1 ? "y" : "ies"} on your book.</p>
              <Btn kind="primary" onClick={start}><Play size={14} /> Start</Btn>
            </div>
          )}
          {session && (session.messages || []).map((m, i) => (
            <div key={i} className={cls("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cls("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap leading-relaxed",
                m.role === "user" ? "bg-blue-600 text-white rounded-br-md" : "bg-slate-100 text-slate-800 rounded-bl-md")}>
                {m.content}
              </div>
            </div>
          ))}
          {busy && <p className="text-xs text-slate-400 flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> thinking…</p>}
        </div>
      )}

        {trOpen && session && (
          <div className="border-t border-slate-100 p-3 space-y-2 bg-slate-50">
            <TA value={tr} onChange={(e) => setTr(e.target.value)} className="min-h-20" placeholder="Paste the team scrum transcript here…" />
            <div className="flex items-center gap-2">
              <Btn kind="primary" size="sm" disabled={!tr.trim()} onClick={() => fileTranscript(tr)}><Check size={12} /> File it</Btn>
              <Btn size="sm" onClick={() => setTrOpen(false)}>cancel</Btn>
            </div>
          </div>
        )}

        <div className="border-t border-slate-100 p-3">
          <div className="flex items-center gap-2">
            <Input value={input} onChange={(e) => setInput(e.target.value)} disabled={!session}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={session ? "Type your answer…" : "Press Start above"} />
            <Btn kind="primary" disabled={busy || !session || !input.trim()} onClick={send}><Send size={14} /></Btn>
          </div>
          {session && !session.scrumNoteId && (
            <div className="flex items-center gap-3 mt-2 text-[11.5px] text-slate-500">
              <span>Team scrum transcript:</span>
              <button onClick={() => setTrOpen(!trOpen)} className="text-blue-600 hover:underline">paste</button>
              <input ref={trFileRef} type="file" accept=".txt,.vtt,.srt,.md,.json" className="hidden"
                onChange={(e) => { const f = e.target.files && e.target.files[0]; if (f) f.text().then(fileTranscript); e.target.value = ""; }} />
              <button onClick={() => trFileRef.current && trFileRef.current.click()} className="text-blue-600 hover:underline">upload</button>
              {ffOn && <button onClick={pullFireflies} disabled={ffBusy} className="text-blue-600 hover:underline">{ffBusy ? "pulling…" : "pull from Fireflies"}</button>}
            </div>
          )}
          {err && <p className="text-xs text-red-600 mt-1.5">{err}</p>}
        </div>
      </div>
  );
}

function ResourcesView({ me, data, saveUsers, openCompany }) {
  const { users, companies, deals, tasks, corePeople } = data;
  const isAdmin = me.role === "admin" || me.role === "dept_head";
  const [rtab, setRtab] = useState("team");   // team | planning | efficiency
  const [q, setQ] = useState("");
  const [roleF, setRoleF] = useState("all");
  // Resource Planning window — defaults to the next two months.
  const [pFrom, setPFrom] = useState(todayStr());
  const [pTo, setPTo] = useState(localISO(new Date(Date.now() + 61 * 86400000)));
  const [editing, setEditing] = useState(null); // "new" | user object
  const [f, setF] = useState({ name: "", email: "", role: "agent", active: true, capacity: 3 });
  const [err, setErr] = useState("");
  const [adopted, setAdopted] = useState({});   // core ids just added, hidden from the offer list
  const setCorePeopleAdopted = (id) => setAdopted((a) => ({ ...a, [id]: true }));
  const [adoptErr, setAdoptErr] = useState("");

  const roleChip = (r) => r === "admin" ? "purple" : r === "dept_head" ? "blue" : r === "finance" ? "amber" : "green";

  const loadOf = (u) => {
    const comps = companies.filter((c) => c.accountOwner === u.id);
    /* PRIMARY ONLY, and deliberately so. Capacity asks how much this person
       is answerable for; a deal both people carried would be counted twice
       across the team and put two people "At Capacity" for one piece of
       work. Being second on a deal is real load though, so it is counted
       separately and shown beside the number rather than folded into it. */
    const openDeals = deals.filter((d) => d.ownerId === u.id && !d.lost && d.stage !== "po");
    const secondOn = deals.filter((d) => d.secondaryOwnerId === u.id && !d.lost && d.stage !== "po").length;
    const openTasks = tasks.filter((t) => t.assignee === u.id && t.status !== "done");
    // Step-side only — the [] is deliberate. The task half of the overdue
    // count is the line below it; passing tasks in here would count the
    // same late task twice.
    const overdue = openDeals.filter((d) => nextStepState(d, [], deals).key === "overdue").length
      + openTasks.filter((t) => t.due && t.due < todayStr()).length;
    return { comps, openDeals: openDeals.length, secondOn, openTasks: openTasks.length, overdue };
  };
  // The ODM CAP number: open deals vs. what the person can carry.
  const capOf = (u) => (Number(u.capacity) > 0 ? Number(u.capacity) : 3);
  const statusOf = (u, L) => u.active === false ? ["inactive", "slate"]
    : L.overdue > 0 ? ["Overdue work", "red"]
    : L.openDeals >= capOf(u) ? ["At Capacity", "red"]
    : L.openDeals + L.openTasks > 0 ? ["Deployed", "amber"]
    : ["Available", "green"];

  // What sits on a person inside the planning window: committed deal steps
  // due in range + tasks due in range. That IS a salesperson's deployment.
  const planOf = (u) => {
    const openDeals = deals.filter((d) => d.ownerId === u.id && !d.lost && d.stage !== "po")
      .map((d) => ({ d, comp: companies.find((c) => c.id === d.companyId) }));
    const day = (x) => String(x || "").slice(0, 10);
    const tasksIn = tasks.filter((t) => t.assignee === u.id && t.status !== "done" && t.due && t.due >= pFrom && t.due <= pTo);
    // Step-side only, for the same reason as loadOf above: the late tasks
    // are added on the next line.
    const overdue = openDeals.filter(({ d }) => nextStepState(d, [], deals).key === "overdue").length
      + tasks.filter((t) => t.assignee === u.id && t.status !== "done" && t.due && t.due < todayStr()).length;
    return { openDeals, tasksIn, load: tasksIn.length, overdue };
  };
  const planStatus = (u, P) => u.active === false ? ["inactive", "slate"]
    : P.overdue > 0 ? ["Overdue work", "red"]
    : P.openDeals.length >= capOf(u) ? ["At Capacity", "red"]
    : P.load > 0 ? ["Deployed", "amber"]
    : ["Available", "green"];

  // All-time efficiency: companies carried, deals, wins, tasks and completion.
  const effOf = (u) => {
    const comps = companies.filter((c) => c.accountOwner === u.id).length;
    const uDeals = deals.filter((d) => d.ownerId === u.id);
    const won = uDeals.filter((d) => d.stage === "po").length;
    const uTasks = tasks.filter((t) => t.assignee === u.id);
    const done = uTasks.filter((t) => t.status === "done").length;
    const overdue = uTasks.filter((t) => t.status !== "done" && t.due && t.due < todayStr()).length;
    const pct = uTasks.length ? Math.round((done / uTasks.length) * 100) : 0;
    return { comps, deals: uDeals.filter((d) => !d.lost && d.stage !== "po").length, won, tasks: uTasks.length, done, overdue, pct };
  };

  const roster = users
    .filter((u) => roleF === "all" || u.role === roleF)
    .filter((u) => !q.trim() || (u.name + " " + (u.email || "")).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const openEdit = (u) => { setEditing(u); setF({ name: u.name, email: u.email || "", role: u.role, active: u.active !== false, capacity: capOf(u) }); setErr(""); };
  const openNew = () => { setEditing("new"); setF({ name: "", email: "", role: "agent", active: true, capacity: 3 }); setErr(""); };
  const save = () => {
    if (!f.name.trim()) { setErr("Name is required."); return; }
    if (!f.email.includes("@")) { setErr("A real email is required — it is how they sign in."); return; }
    if (editing === "new") {
      if (users.some((u) => (u.email || "").toLowerCase() === f.email.trim().toLowerCase())) { setErr("That email is already on the roster."); return; }
      // Explicit, awaited, and loud: the fire-and-forget path swallowed RPC
      // failures and people silently never reached core.people.
      supabase.rpc("upsert_person", {
        p_id: null, p_name: f.name.trim(), p_email: f.email.trim().toLowerCase(),
        p_role: f.role, p_dept: "Sales", p_active: true,
      }).then(({ data: newId, error }) => {
        if (error) { setErr("Not saved: " + error.message); return; }
        const cap = Number(f.capacity) > 0 ? Number(f.capacity) : 3;
        if (newId && cap !== 3) setCapacity(newId, cap);
        saveUsers([...users, { id: newId || uid(), name: f.name.trim(), email: f.email.trim().toLowerCase(), role: f.role, dept: "Sales", active: true, capacity: cap }]);
        setEditing(null);
      });
      return;
    } else {
      const cap = Number(f.capacity) > 0 ? Number(f.capacity) : 3;
      if (cap !== capOf(editing)) setCapacity(editing.id, cap);
      saveUsers(users.map((u) => (u.id === editing.id ? { ...u, name: f.name.trim(), email: f.email.trim().toLowerCase(), role: f.role, active: f.active, capacity: cap } : u)));
    }
    setEditing(null);
  };
  const remove = async (u) => {
    const L = loadOf(u);
    const warn = L.comps.length || L.openDeals || L.openTasks
      ? "\nThey still own " + L.comps.length + " compan" + (L.comps.length === 1 ? "y" : "ies") + ", " + L.openDeals + " open deal(s) and " + L.openTasks + " open task(s) — reassign those first if they matter."
      : "";
    if (!window.confirm("Remove " + u.name + " from the sales roster? Their shared core record and history stay." + warn)) return;
    const okd = await removeFromRoster(u.id);
    if (!okd) { window.alert("Could not remove — only a sales admin can manage the roster."); return; }
    saveUsers(users.filter((x) => x.id !== u.id));
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-4">
        <h1 className="text-lg font-semibold flex items-center gap-2"><Users size={18} className="text-blue-600" /> Resources</h1>
        <p className="text-xs text-slate-500 mt-0.5">Team roster, availability &amp; load — the Sales department, from <span className="font-mono">core.people</span>.</p>
      </div>

      {/* the ODM pattern: tabs left · search, count, action right */}
      <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center text-[13px] font-medium mr-auto">
          {[["team", "Team View", Users], ["planning", "Resource Planning", CalendarCheck2], ["efficiency", "Efficiency", Gauge]].map(([k, l, I]) => (
            <button key={k} onClick={() => setRtab(k)}
              className={cls("px-3 py-1.5 flex items-center gap-1.5 border-b-2 -mb-2 pb-2.5 transition-colors",
                rtab === k ? "text-blue-700 border-blue-600" : "text-slate-500 border-transparent hover:text-slate-800")}>
              <I size={14} /> {l}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="w-52 pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" />
        </div>
        <span className="text-xs text-slate-400"><b className="text-slate-700 font-mono tabular-nums">{roster.length}</b> resources</span>
        {isAdmin && <Btn kind="primary" onClick={openNew}><Plus size={14} /> Add Resource</Btn>}
      </div>

      {/* planning filters — role + the period, PMS-style */}
      {rtab === "planning" && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 mb-3 flex flex-wrap items-end gap-4">
          <Field label="Role"><Sel className="w-44" value={roleF} onChange={(e) => setRoleF(e.target.value)}>
            <option value="all">All Roles</option>
            {ROLES.filter(({ key }) => key !== "finance").map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </Sel></Field>
          <Field label="Available from"><Input type="date" className="w-40" value={pFrom} onChange={(e) => setPFrom(e.target.value)} /></Field>
          <Field label="Available to"><Input type="date" className="w-40" value={pTo} onChange={(e) => setPTo(e.target.value)} /></Field>
          <p className="text-xs text-slate-500 pb-2.5 ml-auto">Showing availability <b className="text-slate-700">{fmtDate(pFrom)} → {fmtDate(pTo)}</b></p>
        </div>
      )}
      {rtab !== "planning" && (
        <div className="flex items-center gap-2 mb-3">
          <Sel className="w-44" value={roleF} onChange={(e) => setRoleF(e.target.value)}>
            <option value="all">All roles</option>
            {ROLES.filter(({ key }) => key !== "finance").map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </Sel>
        </div>
      )}

      {/* ── RESOURCE PLANNING: who is free in the window, who is loaded ── */}
      {rtab === "planning" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                <th className="py-2.5 px-4">Resource</th><th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Availability in period</th>
                <th className="py-2.5 px-4">Deployed on</th><th className="py-2.5 px-4">Status</th>
              </tr></thead>
              <tbody>
                {roster.map((u) => {
                  const P = planOf(u);
                  const [st, sc] = planStatus(u, P);
                  return (
                    <tr key={u.id} className={cls("border-b border-slate-100 last:border-0 hover:bg-slate-50/50 align-top", u.active === false && "opacity-50")}>
                      <td className="py-3 px-4"><span className="flex items-center gap-2.5"><Avatar name={u.name} /><span className="font-medium text-slate-900">{u.name}</span></span></td>
                      <td className="py-3 px-4"><Chip color={roleChip(u.role)}>{roleLabel(u.role)}</Chip></td>
                      <td className="py-3 px-4">
                        {P.load === 0
                          ? <span className="text-sm font-semibold text-green-700">Fully free {fmtDate(pFrom)} → {fmtDate(pTo)}</span>
                          : <span className={cls("text-sm font-semibold", P.openDeals.length >= capOf(u) ? "text-red-600" : "text-slate-800")}>
                              {P.openDeals.length >= capOf(u) ? "At capacity in this period" : P.load + " commitment" + (P.load > 1 ? "s" : "") + " in this period"}
                            </span>}
                        {P.tasksIn.length > 0 && (
                          <p className="text-[11px] text-slate-400 mt-0.5 font-mono">{P.tasksIn.length} task{P.tasksIn.length !== 1 ? "s" : ""} due</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {P.openDeals.length ? (
                          <div className="space-y-1.5">
                            {P.openDeals.slice(0, 4).map(({ d, comp }) => (
                              <div key={d.id} className="leading-tight">
                                <button onClick={() => comp && openCompany(comp.id)} className="text-[13px] font-medium text-slate-800 hover:text-blue-700 hover:underline text-left">{comp ? comp.name : d.did}</button>
                                <p className="text-[11px] font-mono text-slate-400">
                                  {(d.temperature || "cold")} · {commitLine(d, nextStepState(d, tasks, deals)) || "nothing committed"}
                                </p>
                              </div>
                            ))}
                            {P.openDeals.length > 4 && <p className="text-[11px] text-slate-400">+{P.openDeals.length - 4} more</p>}
                          </div>
                        ) : <span className="text-slate-300 text-xs">None in range</span>}
                      </td>
                      <td className="py-3 px-4"><Chip color={sc}>{st}</Chip></td>
                    </tr>
                  );
                })}
                {roster.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-sm text-slate-400">Nobody matches.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── EFFICIENCY: the numbers a person actually produced ── */}
      {rtab === "efficiency" && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                <th className="py-2.5 px-4">Name</th><th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4 text-center">Companies</th><th className="py-2.5 px-4 text-center">Open deals</th>
                <th className="py-2.5 px-4 text-center">Won</th><th className="py-2.5 px-4 text-center">Tasks</th>
                <th className="py-2.5 px-4 text-center">Done</th><th className="py-2.5 px-4 text-center">Overdue</th>
                <th className="py-2.5 px-4">Completion</th>
              </tr></thead>
              <tbody>
                {roster.map((u) => {
                  const E = effOf(u);
                  return (
                    <tr key={u.id} className={cls("border-b border-slate-100 last:border-0 hover:bg-slate-50/50", u.active === false && "opacity-50")}>
                      <td className="py-3 px-4"><span className="flex items-center gap-2.5"><Avatar name={u.name} /><span className="font-medium text-slate-900">{u.name}</span></span></td>
                      <td className="py-3 px-4"><Chip color={roleChip(u.role)}>{roleLabel(u.role)}</Chip></td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">{E.comps || <span className="text-slate-300">0</span>}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">{E.deals || <span className="text-slate-300">0</span>}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-green-700">{E.won || <span className="text-slate-300">0</span>}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">{E.tasks || <span className="text-slate-300">0</span>}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums text-green-700">{E.done || <span className="text-slate-300">0</span>}</td>
                      <td className="py-3 px-4 text-center font-mono tabular-nums">{E.overdue ? <span className="text-red-600 font-semibold">{E.overdue}</span> : <span className="text-slate-300">0</span>}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-green-500" style={{ width: E.pct + "%" }} /></div>
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">{E.pct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {roster.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-sm text-slate-400">Nobody matches.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rtab === "team" && (<>
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
              <th className="py-2.5 px-4">Name</th><th className="py-2.5 px-4">Role</th>
              <th className="py-2.5 px-4">Companies</th><th className="py-2.5 px-4">Open deals</th>
              <th className="py-2.5 px-4">Open tasks</th><th className="py-2.5 px-4">Cap</th><th className="py-2.5 px-4">Status</th>
              {isAdmin && <th className="py-2.5 px-4 text-right">Actions</th>}
            </tr></thead>
            <tbody>
              {roster.map((u) => {
                const L = loadOf(u);
                const [st, sc] = statusOf(u, L);
                return (
                  <tr key={u.id} className={cls("border-b border-slate-100 last:border-0 hover:bg-slate-50/50", u.active === false && "opacity-50")}>
                    <td className="py-3 px-4">
                      <span className="flex items-center gap-2.5">
                        <Avatar name={u.name} />
                        <span>
                          <span className="font-medium text-slate-900 block leading-tight">{u.name}</span>
                          <span className="font-mono text-[11px] text-slate-400">{u.email || "—"}{!u.authId && " · no login yet"}</span>
                        </span>
                      </span>
                    </td>
                    <td className="py-3 px-4"><Chip color={roleChip(u.role)}>{roleLabel(u.role)}</Chip></td>
                    <td className="py-3 px-4">
                      {L.comps.length ? (
                        <div className="space-y-0.5">
                          {L.comps.slice(0, 3).map((c) => (
                            <button key={c.id} onClick={() => openCompany(c.id)} className="block text-xs text-blue-700 hover:underline text-left leading-tight">{c.name}</button>
                          ))}
                          {L.comps.length > 3 && <span className="text-[11px] text-slate-400">+{L.comps.length - 3} more</span>}
                        </div>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {L.openDeals || <span className="text-slate-300">0</span>}
                      {L.secondOn > 0 && <span className="text-slate-400 font-normal" title={"Second on " + L.secondOn + " more — real work, but the primary carries it for capacity"}> +{L.secondOn}</span>}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{L.openTasks || <span className="text-slate-300">0</span>}</td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      <span className={cls("font-semibold", L.openDeals >= capOf(u) ? "text-red-600" : L.openDeals > 0 ? "text-amber-600" : "text-green-700")}>{L.openDeals}/{capOf(u)}</span>
                    </td>
                    <td className="py-3 px-4"><Chip color={sc}>{st}</Chip></td>
                    {isAdmin && (
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 justify-end">
                          <button title="Edit" onClick={() => openEdit(u)} className="text-slate-400 hover:text-blue-600 p-1"><Pencil size={14} /></button>
                          {u.id !== me.id && (
                            <button title="Remove from the roster" onClick={() => remove(u)} className="text-slate-300 hover:text-red-600 p-1"><Trash2 size={14} /></button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
              {roster.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-sm text-slate-400">Nobody matches.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {/* people who exist in core but are not on the sales roster yet */}
      {isAdmin && (corePeople || []).some((p) => !p.onRoster && !adopted[p.id] && !users.some((u) => u.id === p.id)) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 mt-4">
          <SectionTitle right={<span className="text-xs text-slate-400 font-mono">core.people</span>}>Exists in core, not on the sales roster</SectionTitle>
          <div className="space-y-1.5">
            {(corePeople || []).filter((p) => !p.onRoster && !adopted[p.id] && !users.some((u) => u.id === p.id)).map((p) => (
              <div key={p.id} className="flex items-center gap-2.5 border border-slate-200 rounded-md px-3 py-2 text-sm">
                <Avatar name={p.name || "?"} size="sm" />
                <span className="font-medium text-slate-800">{p.name || "(unnamed)"}</span>
                <span className="font-mono text-xs text-slate-400 mr-auto">{p.email || "no email"}</span>
                <Btn size="sm" kind="primary" onClick={() => {
                  // Awaited and loud, like the add-new path: a silently failed
                  // RPC here left people looking adopted but off the roster.
                  setAdoptErr("");
                  supabase.rpc("upsert_person", {
                    p_id: p.id, p_name: p.name || p.email.split("@")[0], p_email: p.email || null,
                    p_role: "agent", p_dept: "Sales", p_active: true,
                  }).then(({ error }) => {
                    if (error) { setAdoptErr((p.name || p.email) + " not added: " + error.message); return; }
                    saveUsers([...users, { id: p.id, name: p.name || p.email.split("@")[0], email: p.email, role: "agent", dept: "Sales", active: true }]);
                    setCorePeopleAdopted(p.id);
                  });
                }}><Plus size={12} /> Add to sales</Btn>
              </div>
            ))}
          </div>
          {adoptErr && <p className="text-xs text-red-600 mt-2">{adoptErr}</p>}
          <p className="text-[11px] text-slate-400 mt-2">Adding links the SAME person — no duplicate is created; they keep their identity across every Elecbits tool.</p>
        </div>
      )}

      <p className="text-[11px] text-slate-400 mt-2">Removing takes a person off the SALES roster only — their shared core record and everything they did stays. Login provisioning and revocation live in Admin → Users.</p>
      </>)}

      {editing && (
        <Modal title={editing === "new" ? "Add a resource" : "Edit " + editing.name} onClose={() => setEditing(null)}
          footer={<>
            <span className="mr-auto text-xs text-red-600">{err}</span>
            <Btn onClick={() => setEditing(null)}>Cancel</Btn>
            <Btn kind="primary" onClick={save}><Check size={14} /> {editing === "new" ? "Add to the roster" : "Save"}</Btn>
          </>}>
          <div className="space-y-3">
            <Field label="Full name" req><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Email (their sign-in)" req><Input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@elecbits.in" /></Field>
            <Field label="Role" req>
              <Sel value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                {ROLES.filter(({ key }) => key !== "finance").map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </Sel>
            </Field>
            <Field label="Capacity" hint="Open deals this person can carry at once — at or over it, the roster shows At Capacity.">
              <Input type="number" min={1} max={20} className="w-24" value={f.capacity}
                onChange={(e) => setF({ ...f, capacity: e.target.value.replace(/[^\d]/g, "") })} />
            </Field>
            {editing !== "new" && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active
              </label>
            )}
            <p className="text-xs text-slate-500">If this email already belongs to someone in core.people (a PMS engineer, say), the roster adopts that person instead of duplicating them.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function LLDView({ me, data, saveLlds }) {
  const { companies, llds, users } = data;
  const [editing, setEditing] = useState(null); // lld | "new"
  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-4">
        <h1 className="text-lg font-semibold mr-auto">LLD Creation</h1>
        <Btn kind="primary" size="sm" onClick={() => setEditing("new")} disabled={!companies.length}><Plus size={13} /> New LLD</Btn>
      </div>
      <p className="text-sm text-slate-500 mb-4">The customer Low-Level Design — the same 30-question set the ODM PMS uses. An ODM project that gets sanctioned needs one before engineering picks it up.</p>
      {llds.length === 0 ? (
        <Empty icon={PencilRuler} title="No LLDs yet" sub="Start one for any company — usually right after ULM sanctions an ODM project." action={<Btn kind="primary" onClick={() => setEditing("new")} disabled={!companies.length}><Plus size={14} /> New LLD</Btn>} />
      ) : (
        <div className="space-y-2">
          {llds.map((l) => {
            const comp = companies.find((c) => c.id === l.companyId);
            const by = users.find((u) => u.id === l.createdBy);
            const answered = LLD_QUESTIONS.filter((q) => String(l.answers[q.id] || "").trim()).length;
            return (
              <button key={l.id} onClick={() => setEditing(l)} className="w-full text-left bg-white border border-slate-200 rounded-xl px-4 py-3 hover:border-blue-400 flex items-center gap-3">
                <div className="min-w-0 mr-auto">
                  <p className="font-medium text-sm text-slate-800">{l.title}</p>
                  <p className="text-xs text-slate-400">{comp ? comp.name : "?"} · {by ? by.name : ""} · {fmtDate(l.updatedAt || l.createdAt)}</p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">{answered}/30</span>
                <Chip color={l.status === "final" ? "green" : "amber"}>{l.status}</Chip>
              </button>
            );
          })}
        </div>
      )}
      {editing && <LldEditor me={me} data={data} lld={editing === "new" ? null : editing} onClose={() => setEditing(null)} saveLlds={saveLlds} />}
    </div>
  );
}

function LldEditor({ me, data, lld, onClose, saveLlds }) {
  const { companies, llds } = data;
  const [companyId, setCompanyId] = useState(lld ? lld.companyId : (companies[0] ? companies[0].id : ""));
  const [title, setTitle] = useState(lld ? lld.title : "");
  const [answers, setAnswers] = useState(lld ? { ...lld.answers } : {});
  const answered = LLD_QUESTIONS.filter((q) => String(answers[q.id] || "").trim()).length;
  const secs = [...new Set(LLD_QUESTIONS.map((q) => q.sec))];

  const save = (status) => {
    const comp = companies.find((c) => c.id === companyId);
    const doc = {
      id: lld ? lld.id : uid(),
      companyId, dealId: lld ? lld.dealId : "",
      title: title.trim() || ((comp ? comp.name : "LLD") + " — customer LLD"),
      answers, status, createdBy: lld ? lld.createdBy : me.id,
      createdAt: lld ? lld.createdAt : nowTS(), updatedAt: nowTS(),
    };
    saveLlds(lld ? llds.map((x) => (x.id === doc.id ? doc : x)) : [doc, ...llds]);
    onClose();
  };

  return (
    <Modal title={lld ? "Edit LLD" : "New LLD"} onClose={onClose} wide
      footer={<>
        <span className="mr-auto font-mono text-xs text-slate-400 self-center">{answered}/30 answered</span>
        <Btn onClick={() => save("draft")}>Save draft</Btn>
        <Btn kind="primary" disabled={answered < 30} title={answered < 30 ? "All 30 questions — hard gate, like the PMS" : ""} onClick={() => save("final")}><BadgeCheck size={14} /> Mark final</Btn>
      </>}>
      <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-2">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Company" req>
            <Sel value={companyId} onChange={(e) => setCompanyId(e.target.value)} disabled={!!lld}>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Sel>
          </Field>
          <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="auto from company" /></Field>
        </div>
        {secs.map((sec) => (
          <div key={sec}>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2 mt-2">{sec}</p>
            <div className="space-y-3">
              {LLD_QUESTIONS.filter((q) => q.sec === sec).map((q) => (
                <div key={q.id}>
                  <p className="text-sm text-slate-700 mb-1"><span className="font-mono text-xs text-slate-400">Q{q.id}</span> {q.text}</p>
                  <TA value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} className="min-h-[38px]" placeholder="Answer, or leave blank for TBD" />
                </div>
              ))}
            </div>
          </div>
        ))}
        <DesignerLld answers={answers} setAnswers={setAnswers} />
      </div>
    </Modal>
  );
}

/* Designer LLD — AI-translated from the customer answers (the PMS's second
   hard gate). Stored alongside the answers as `_designer`. */
function DesignerLld({ answers, setAnswers }) {
  const [busy, setBusy] = useState(false);
  const gen = async () => {
    setBusy(true);
    try {
      const text = LLD_QUESTIONS.map((q) => q.sec + " — " + q.text + "\n→ " + (answers[q.id] || "TBD")).join("\n");
      const sys = "You are Elecbits' senior solution architect. Translate this customer LLD into a concise DESIGNER LLD: main controller choice and tier, power tree, radios + antenna/cert notes, interfaces, enclosure direction, firmware architecture (OTA/sleep), test points and compliance pre-checks. Terse engineering prose, headed sections, no fluff.";
      const reply = await askClaude(sys, [{ role: "user", content: text.slice(0, 6000) }]);
      setAnswers({ ...answers, _designer: reply });
    } catch (e) { /* leave as-is */ }
    setBusy(false);
  };
  return (
    <div className="border-t border-slate-200 pt-4 mt-4">
      <div className="flex items-center gap-2 mb-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mr-auto">Designer LLD — what engineering builds from</p>
        <Btn size="sm" kind="primary" disabled={busy} onClick={gen}>{busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Generate from customer answers</Btn>
      </div>
      <TA value={answers._designer || ""} onChange={(e) => setAnswers({ ...answers, _designer: e.target.value })} className="min-h-40 font-mono text-xs" placeholder="Generate with AI from the 30 answers, or write/paste it manually — like the PMS, an ODM project needs both LLDs." />
    </div>
  );
}

/* ── Whether a person can actually get in ──────────────────────────────────
   Deactivating someone on the roster hides them from the UI and nothing more:
   their session stays valid, and every sales table is readable by any signed-in
   user, so a leaver marked inactive can still read the whole database. This
   column is where that is made visible and undone.

   GIVING SOMEONE A WAY IN. For a long time this column could only report the
   gap: a rostered person read "never signed in" and an admin had nothing to
   click. The only route in was for the person to work out for themselves that
   typing a brand-new password into the sign-in box creates the account.

   /api/admin-users has done the real work all along — it holds the service
   key, checks server-side that the caller is a sales admin, creates the
   account already email-confirmed and attaches it to the roster row by email.
   Only the button was missing.

   One button, two meanings, and the difference is stated rather than assumed:
   for someone with no account it creates one, and for someone who has an
   account the same endpoint RESETS the password — so the panel says which,
   and the resting state offers it as "reset password".

   The password is shown ONCE and stored nowhere: not in the roster, not in
   the database, not in this component once the panel closes. Losing it is not
   a problem — the same button sets another.

   Renders nothing at all when /api/admin-users is unconfigured — an inert
   "Revoke" button beside a leaver's name is worse than no button, because it
   looks like the job is done. */
function LoginCell({ user, me }) {
  const [cfg, setCfg] = useState({ connected: false });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [gone, setGone] = useState(false);
  const [made, setMade] = useState(false);       // provisioned since this page loaded
  const [pw, setPw] = useState(null);            // non-null = the set-a-password panel is open
  const [handover, setHandover] = useState("");  // shown once, then gone for good
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { adminUsers.status().then(setCfg).catch(() => {}); }, []);
  if (!cfg.connected) {
    return <span className="text-xs text-slate-300" title={cfg.reason ? "Login provisioning is not configured: " + cfg.reason : "Login provisioning is not configured."}>—</span>;
  }

  // authId is null for someone rostered who has never signed in.
  const hasLogin = (!!user.authId || made) && !gone;
  const isMe = user.id === me.id;
  const email = String(user.email || "").trim();

  const openPw = () => { setPw(adminUsers.suggestPassword()); setErr(""); setMsg(""); setConfirming(false); };

  const save = async () => {
    if (String(pw || "").length < 8) { setErr("At least 8 characters."); return; }
    setBusy(true); setErr("");
    const r = await adminUsers.provision(email, pw, user.name);
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    /* r.created === false means the address already had a login and its
       password has just been changed. Saying "created" there would send an
       admin off telling someone their account is new when what actually
       happened is that their old password stopped working. */
    setHandover(pw); setPw(null); setMade(true); setGone(false);
    setMsg(r.created === false ? "That address already had a login — its password has been reset." : "Login created.");
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(handover); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (e) { /* clipboard blocked — it is on screen to read */ }
  };

  const revoke = async () => {
    setBusy(true); setMsg("");
    const r = await adminUsers.revoke(email);
    if (r.error) { setMsg(r.error); setBusy(false); return; }
    setGone(true); setMade(false); setConfirming(false); setMsg(r.note || "");
    setBusy(false);
  };

  /* Handed over once. Closing this panel is the last time it exists. */
  if (handover) {
    return (
      <div className="flex flex-col gap-1 items-start max-w-[250px]">
        <p className="text-[11px] font-medium text-green-700">{msg}</p>
        <div className="flex items-center gap-1.5">
          <code className="text-[11.5px] font-mono bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 select-all">{handover}</code>
          <button onClick={copy} className="text-[11px] text-blue-600 hover:underline">{copied ? "copied" : "copy"}</button>
        </div>
        <p className="text-[10.5px] text-slate-500">Send it to {email} now — it is stored nowhere and cannot be shown again.</p>
        <button onClick={() => { setHandover(""); setCopied(false); }} className="text-[11px] text-slate-400 hover:underline">done</button>
      </div>
    );
  }

  if (pw !== null) {
    return (
      <div className="flex flex-col gap-1 items-start max-w-[250px]">
        <p className="text-[11px] text-slate-600">
          {hasLogin
            ? <>Set a <b>new</b> password for {email}. Their current one stops working.</>
            : <>Create a login for {email}.</>}
        </p>
        <Input value={pw} onChange={(e) => setPw(e.target.value)} className="text-xs py-1 font-mono" />
        <div className="flex items-center gap-2 flex-wrap">
          <Btn size="sm" kind="primary" disabled={busy} onClick={save}>
            {busy ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />} {hasLogin ? "Reset it" : "Create login"}
          </Btn>
          <button onClick={() => setPw(adminUsers.suggestPassword())} className="text-[11px] text-slate-400 hover:underline">suggest another</button>
          <button onClick={() => { setPw(null); setErr(""); }} className="text-[11px] text-slate-400 hover:underline">cancel</button>
        </div>
        {err && <p className="text-[11px] text-red-600">{err}</p>}
      </div>
    );
  }

  if (!hasLogin) {
    return (
      <div className="flex flex-col gap-1 items-start">
        <span className="text-xs text-slate-400" title="On the sales roster, but no account yet.">
          {gone ? "revoked" : "never signed in"}
        </span>
        {email
          ? <button onClick={openPw} className="text-[11px] text-blue-600 hover:underline">create login</button>
          : <span className="text-[11px] text-slate-300" title="A login is an email and a password.">add an email first</span>}
        {msg && <p className="text-[11px] text-slate-500 max-w-[230px]">{msg}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 items-start">
      {!confirming ? (
        <div className="flex items-center gap-2">
          <Chip color="blue">can sign in</Chip>
          {/* Not for yourself. Revoking your own login signs you out mid-action
              and the server refuses it anyway; resetting your own password
              belongs somewhere you went on purpose, not in a roster table. */}
          {!isMe && (<>
            <button onClick={openPw}
              className="text-[11px] text-slate-400 hover:text-blue-600 hover:underline">reset password</button>
            <button onClick={() => { setConfirming(true); setMsg(""); }}
              className="text-[11px] text-slate-400 hover:text-red-600 hover:underline">revoke</button>
          </>)}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-[11px] text-slate-600 max-w-[230px]">
            Delete <b>{email}</b>'s login? Their session ends and they lose all
            database access. The roster entry stays, so their name remains on past work.
          </p>
          <div className="flex items-center gap-2">
            <Btn size="sm" kind="danger" disabled={busy} onClick={revoke}>
              {busy ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Revoke
            </Btn>
            <button onClick={() => setConfirming(false)} className="text-[11px] text-slate-400 hover:underline">cancel</button>
          </div>
        </div>
      )}
      {msg && <p className="text-[11px] text-slate-500 max-w-[230px]">{msg}</p>}
    </div>
  );
}

function AdminView({ me, data, saveUsers, saveGates, saveQuestionSet }) {
  const { users, gates, questionSets } = data;
  const QSET_KEYS = ["company_card", "project_id", "boxbuild_criteria"];
  const [qsKey, setQsKey] = useState("company_card");
  const [qsText, setQsText] = useState(() => ((questionSets.company_card || {}).questions || []).join("\n"));
  const [qsSaved, setQsSaved] = useState(false);
  const pickQs = (k) => { setQsKey(k); setQsText(((questionSets[k] || {}).questions || []).join("\n")); };
  const saveQs = () => {
    const lines = qsText.split("\n").map((l) => l.trim()).filter(Boolean);
    saveQuestionSet(qsKey, (questionSets[qsKey] || {}).title || qsKey, lines);
    setQsSaved(true); setTimeout(() => setQsSaved(false), 1500);
  };
  const [editUser, setEditUser] = useState(null); // user | "new"
  const [gateStage, setGateStage] = useState("rfq");
  const [gateText, setGateText] = useState(() => ((gates["rfq"] && gates["rfq"].length ? gates["rfq"] : DEFAULT_GATES["rfq"]) || []).join("\n"));
  const [gateSaved, setGateSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const pickStage = (k) => {
    setGateStage(k);
    setGateText(((gates[k] && gates[k].length ? gates[k] : DEFAULT_GATES[k]) || []).join("\n"));
  };
  const saveGate = () => {
    const lines = gateText.split("\n").map((l) => l.trim()).filter(Boolean);
    saveGates({ ...gates, [gateStage]: lines });
    setGateSaved(true); setTimeout(() => setGateSaved(false), 1500);
  };
  const resetGate = () => {
    const next = { ...gates }; delete next[gateStage];
    saveGates(next); setGateText((DEFAULT_GATES[gateStage] || []).join("\n"));
  };
  const upsertUser = (u) => {
    const exists = users.some((x) => x.id === u.id);
    saveUsers(exists ? users.map((x) => (x.id === u.id ? u : x)) : [...users, u]);
    setEditUser(null);
  };
  const backup = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(data, null, 2)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (e) {}
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle right={<Btn size="sm" kind="primary" onClick={() => setEditUser("new")}><Plus size={13} /> Add user</Btn>}>Users & roles</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-100">
              <th className="py-2 pr-4 font-medium">Name</th><th className="py-2 pr-4 font-medium">Email</th><th className="py-2 pr-4 font-medium">Role</th><th className="py-2 pr-4 font-medium">Department</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 pr-4 font-medium">Login</th><th className="py-2" />
            </tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-50">
                  <td className="py-2 pr-4"><span className="flex items-center gap-2"><Avatar name={u.name} size="sm" />{u.name}{u.id === me.id && <span className="text-xs text-slate-400">(you)</span>}</span></td>
                  <td className="py-2 pr-4 font-mono text-xs text-slate-500">{u.email || "—"}</td>
                  <td className="py-2 pr-4">{roleLabel(u.role)}</td>
                  <td className="py-2 pr-4">{u.dept}</td>
                  <td className="py-2 pr-4">{u.active !== false ? <Chip color="green">Active</Chip> : <Chip color="slate">Inactive</Chip>}</td>
                  <td className="py-2 pr-4"><LoginCell user={u} me={me} /></td>
                  <td className="py-2 text-right"><Btn size="sm" onClick={() => setEditUser(u)}><Pencil size={12} /></Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400 mt-3">KPI chain: you set targets for dept heads; dept heads set targets for their agents — in Performance → Set targets.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle>Stage gate questions — what the AI must extract</SectionTitle>
        <p className="text-xs text-slate-500 mb-3">One requirement per line. The gate interviews the agent until every line is covered with specifics. Edit per stage to match how Elecbits sells.</p>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {STAGES.filter((s) => s.key !== "lead").map((s) => (
            <button key={s.key} onClick={() => pickStage(s.key)}
              className={cls("px-2.5 py-1 rounded-lg text-xs font-medium border", gateStage === s.key ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100")}>
              {s.name}{gates[s.key] && gates[s.key].length ? " •" : ""}
            </button>
          ))}
        </div>
        <TA value={gateText} onChange={(e) => setGateText(e.target.value)} className="min-h-40 font-mono text-xs" />
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <Btn kind="primary" size="sm" onClick={saveGate}><Check size={13} /> Save for {stageName(gateStage)}</Btn>
          <Btn size="sm" onClick={resetGate}>Reset to default</Btn>
          {gateSaved && <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle2 size={12} /> Saved</span>}
          <span className="ml-auto text-xs text-slate-400 font-mono">• = customised</span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle>Trainable question sets</SectionTitle>
        <p className="text-xs text-slate-500 mb-3">One question per line. These drive the company record assistant, the Project-ID application, and the box-build acceptance gate. Requires the Phase-1 SQL (<span className="font-mono">supabase/12-phase1.sql</span>) to have run.</p>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {QSET_KEYS.map((k) => (
            <button key={k} onClick={() => pickQs(k)}
              className={cls("px-2.5 py-1 rounded-lg text-xs font-medium border", qsKey === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100")}>
              {k === "company_card" ? "Company record" : k === "project_id" ? "Project-ID application" : "Box-build criteria"}
            </button>
          ))}
        </div>
        <TA value={qsText} onChange={(e) => setQsText(e.target.value)} className="min-h-40 font-mono text-xs" />
        <div className="flex items-center gap-2 mt-2">
          <Btn kind="primary" size="sm" onClick={saveQs}><Check size={13} /> Save</Btn>
          {qsSaved && <span className="text-xs text-green-600 flex items-center gap-1"><CheckCircle2 size={12} /> Saved</span>}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <SectionTitle>Workspace data</SectionTitle>
        <p className="text-xs text-slate-500 mb-3 flex items-start gap-1.5"><FileText size={13} className="mt-0.5 flex-none" /> Shared relational workspace in eb-core-database-1 (schemas <span className="font-mono">core</span> + <span className="font-mono">sales</span>). Backups and restores live in Supabase — this copies a JSON snapshot for quick reference.</p>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={backup}><Copy size={14} /> {copied ? "Copied" : "Copy backup JSON"}</Btn>
        </div>
      </div>

      {editUser && <UserModal user={editUser === "new" ? null : editUser} me={me} onClose={() => setEditUser(null)} onSave={upsertUser} />}
    </div>
  );
}

function UserModal({ user, me, onClose, onSave }) {
  const [f, setF] = useState(() => user || { id: uid(), name: "", email: "", role: "agent", dept: "Sales", active: true });
  const [err, setErr] = useState("");
  const isSelf = user && user.id === me.id;
  const isNew = !user;

  const save = () => {
    setErr("");
    const email = String(f.email || "").trim().toLowerCase();
    if (!f.name.trim()) { setErr("Name is required."); return; }
    if (!email) { setErr("Email is required — it's how they sign in."); return; }
    onSave({ ...f, email });
  };

  return (
    <Modal title={user ? "Edit " + user.name : "Add user"} onClose={onClose}
      footer={<>
        {err && <span className="mr-auto text-xs text-red-600">{err}</span>}
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={!f.name.trim()} onClick={save}><Check size={15} /> Save user</Btn>
      </>}>
      <div className="space-y-3">
        <Field label="Name" req><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email" req hint="used to sign in">
          <Input type="email" value={f.email || ""} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@elecbits.in" />
        </Field>
        {isNew && (
          <p className="text-xs text-slate-500 bg-slate-100 rounded-lg px-3 py-2">
            No password here. Once they are on the roster, <span className="font-medium">Login →
            create login</span> sets one you can hand over — or they can just sign in with this
            email and whatever password they type the first time becomes theirs.
          </p>
        )}
        <Field label="Role">
          <Sel value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} disabled={!!isSelf}>
            {ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </Sel>
        </Field>
        <Field label="Department"><Input value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.active !== false} disabled={!!isSelf} onChange={(e) => setF({ ...f, active: e.target.checked })} className="rounded border-slate-300" />
          Active (inactive users can't sign in)
        </label>
        {isSelf && <p className="text-xs text-slate-400">You can't change your own role or deactivate yourself.</p>}
      </div>
    </Modal>
  );
}
