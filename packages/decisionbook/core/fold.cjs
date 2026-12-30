// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. One plan's records, in file order -> its view; nothing generated is stored, every reader folds the log again, so a view is never
// stale. A write folds each record it holds onto the view it stands on (foldMore), one record at a time.
const { shapeOf, isPlanLink, plannedPath, refIs, refValue } = require('../contracts/shapes.cjs');
const { PLAN } = require('../contracts/planstate.cjs');
const { isDangerPath } = require('../contracts/rubric.cjs');
const { isTheirs } = require('../contracts/line.cjs');
const { sameWords } = require('../base/words.cjs');

const HEADER = ['title', 'why', 'success', 'goal', 'kind', 'level', 'tags'];
// the records that change what will be done, by kind; written after the person last saw the plan, the yes keeps their kinds, never their
// words
const CHANGES = ['amend', 'check', 'task', 'step'];
const planChange = (r) => (isPlanLink(r) && 'plans') || CHANGES.find((kind) => kind === (r.t === 'item' ? r.kind : r.t)) || null;

const relayed = ({ saidBy, confirmed }) => ({ ...(saidBy && { saidBy }), ...(confirmed && { confirmed }) }); // whose words, and the reply
// a decision's lists, empty where it holds none: what it replaces, what the person's answer keeps, the files it governs, its effect
const decisionLists = (r) => Object.fromEntries(['supersedes', 'keeps', 'files', 'effect'].map((field) => [field, r[field] ?? []]));
const APPLY = {
  amend: (v, r) => Object.assign(v,
    Object.fromEntries(Object.entries(r).filter(([key, value]) => HEADER.includes(key) && value !== undefined))),
  research: (v, r) => v.research.push(
    { tool: r.tool, asked: r.asked, answer: r.answer, source: r.source ?? null, settles: r.settles ?? null }),
  pointer: (v, r) => v.pointers.push({ tool: r.tool, asked: r.asked, answer: r.answer, source: r.source ?? null }),
  Probe: (v, r) => APPLY.research(v, { ...r, asked: r.command, answer: r.observed }), // a run asked the machine; what it saw is its answer
  Look: (v, r) => v.looks.push({ source: r.source, state: r.state, asked: r.asked ?? null, answer: r.answer ?? null, ref: r.ref ?? null,
    observed: r.observed ?? null, settles: r.settles ?? null, at: r.at ?? null }),
  skip: (v, r) => v.skips.push({ source: r.source, by: r.by, said: r.said, at: r.at ?? null }), // the work goes on without that source
  Step: (v, r) => {
    v.steps = [...v.steps.filter((s) => s.order !== r.order),
      { order: r.order, file: r.file, change: r.change, verify: r.verify, after: r.after ?? null, at: r.at ?? null }]
      .sort((a, b) => a.order - b.order);
  },
  Gap: (v, r) => {
    v.gaps = [...v.gaps.filter((g) => g.gap !== r.gap),
      { gap: r.gap, status: r.status, text: r.text, source: r.source ?? null, run: r.run ?? null, q: r.q ?? null, at: r.at ?? null }];
  },
  // written again under its q, a question takes the place of the one before it; one parked with someone else (`to`) never blocks;
  // `supersedes`: the standing decisions it asks the person to replace (their answer places each, core/whose); again in the same words,
  // naming the same ones, it is the question asked then and the person's answer stands; naming others, only words typed after answer it
  question: (v, r, line) => {
    const was = v.questions.find((q) => q.q === r.q && q.text === r.text && `${q.supersedes}` === `${r.supersedes ?? []}`);
    v.questions = [...v.questions.filter((q) => q.q !== r.q),
      { q: r.q, text: r.text, decides: r.decides ?? null, whyNotCode: r.whyNotCode ?? null, blocking: r.blocking !== false && !r.to,
        proposal: r.proposal ?? null, to: r.to ?? null, source: r.source ?? null, at: (was || r).at ?? null,
        supersedes: r.supersedes ?? [], line }];
  },
  decision: (v, r, line) => v.decisions.push(
    { plan: v.id, key: r.key, value: r.value, why: r.why, by: r.by, source: r.source ?? null, answers: r.answers ?? null, at: r.at
    ?? null, said: r.said ?? null, ...relayed(r), scope: r.scope ?? null, ...decisionLists(r), proposed: r.proposed === true,
    head: r.head ?? null, revises: r.revises ?? null, ...(r.stated && { stated: true }), line }),
  // one that names no question, sent again in the same words, takes its place: with the line that shows it, or the question that asks it
  assumption: (v, r) => {
    v.assumptions = [...v.assumptions.filter((a) => a.text !== r.text || a.q),
      { text: r.text, why: r.why, q: r.q ?? null, at: r.at ?? null }];
  },
  // a yes holds for the plan it saw: `after` counts the planned paths there were then (core/ready); `amended`: what changed the plan after
  // the person saw it
  confirm: (v, r) => { // the person's yes: a line stated before it is theirs from now on (contracts/line locksKey)
    v.confirm = { by: r.by, said: r.said, at: r.at ?? null, after: v.links.filter((l) => l.rel === 'plans').length,
      ...(r.request && { request: r.request, open: r.open ?? [] }) }; // typed with the request, before the plan: when, what it left open
    if (r.request) v.confirms.push(r.request);
    v.decisions.forEach((d) => delete d.stated);
    v.amended = [...(r.amended ?? [])];
  },
  // an end-to-end oracle's own fields (contracts/method e2e: where it comes from, the code it rests on, the user it needs, why it is
  // blocked) only where it names them
  check: (v, r) => v.checks.push({ id: r.id, text: r.text, how: r.how ?? null, command: r.command ?? null,
    ...Object.fromEntries(['from', 'rests', 'user', 'blocked'].filter((key) => typeof r[key] === 'string').map((key) => [key, r[key]])) }),
  item: (v, r) => v.items.push({ kind: r.kind, text: r.text, covers: r.covers ?? [], file: r.file ?? null, at: r.at ?? null }),
  // by: the person's yes to the gate's ask added it (steps/gate)
  link: (v, r) => v.links.push({ rel: r.rel, to: r.to, why: r.why ?? null, source: r.source ?? null, by: r.by ?? null,
    said: r.said ?? null }),
  waiver: (v, r) => {
    v.waiver = { reason: r.reason, by: r.by, at: r.at ?? null };
  },
  note: (v, r) => v.notes.push({ text: r.text, by: r.by ?? null, at: r.at ?? null }),
  shape: (v, r) => v.shapes.push({ text: r.text, why: r.why, source: r.source ?? null }),
  review: (v, r) => v.reviews.push({ step: r.step, place: r.place, by: r.by, verdict: r.verdict, family: r.family ?? null,
    effort: r.effort ?? null, tree: r.tree ?? null, skill: r.skill ?? null, important: r.important ?? 0, minor: r.minor ?? 0,
    at: r.at ?? null, ...(r.hunt && { hunt: r.hunt }) }),
  // an older plan's note that a later session went on with it: history, the gate reads nothing of it (READY is the freeze)
  resume: (v, r) => v.resumes.push({ why: r.why, at: r.at ?? null }),
  // the person set it aside for other work: kept as history, it is no one's open plan (a later READY of it brings it back)
  aside: (v, r) => {
    v.aside = { by: r.by, said: r.said, at: r.at ?? null };
    v.stage = PLAN.aside;
  },
  // the person put a question off: it stays open as it was, and readers say so until a person's answer ends it
  later: (v, r) => v.later.push({ q: r.answers, by: r.by, said: r.said, start: r.start ?? null, at: r.at ?? null }),
  unlink: (v, r) => {
    v.links = v.links.filter((l) => !(l.rel === r.rel && l.to === r.to));
    v.unlinked.push(`${r.rel} ${r.to}`);
  }, // never written again
  ready: (v, r) => {
    v.ready = r;
    v.closed = null; // READY after a close (set aside, then taken up again): the work is open, that close is history
    v.branch = v.openedOn;
    v.builtAt ??= r.at; // when it was first built: a READY stored again later never moves it (core/lost)
    v.stage = PLAN.ready;
  },
  closed: (v, r, line) => {
    v.closed = { ...r, line }; // its line: git blame of it names the commit that carries the record (steps/close)
    v.closedAt ??= r.at; // when it was first closed: a close stored again later never moves it (core/measure)
    v.branch = r.branch ?? v.openedOn; // the one its work was on, said by its close (one an earlier version wrote says none)
    v.stage = PLAN.closed;
  },
};

// `lines`: each record's line in its file (steps/store), where a reader names one
function foldPlan(records, refused = [], lines = records.map((r, i) => i + 1)) {
  const [head] = records;
  const openedOn = head.branch ?? null; // as its record says; `branch`: where it is worked on now (steps/branchof)
  const view = { id: head.id, branch: openedOn, openedOn, head: head.head ?? null,
    by: head.by ?? null, at: head.at ?? null, title: null, why: null, success: null, goal: null, kind: null,
    level: null, tags: [], research: [], pointers: [], looks: [], skips: [], questions: [], decisions: [], assumptions: [], confirm: null,
    confirms: [], amended: [],
    checks: [], items: [],
    // what was read here, and the sources to look in: a plan read alone has none (steps/store)
    receipts: { read: [], there: [], pins: [], asked: [], sources: { cards: [] } },
      steps: [], gaps: [], links: [], unlinked: [], notes: [], later: [],
    resumes: [], shapes: [], reviews: [], waiver: null, ready: null, closed: null, aside: null, stage: PLAN.draft, refused };
  APPLY.amend(view, head); // the plan record sets the fields an amend may change later
  records.slice(1).forEach((rec, i) => foldMore(view, rec, lines[i + 1]));
  return view;
}
/** One more record of the plan folded onto its `view`, in place: the step foldPlan takes for each record after the plan record. */
function foldMore(view, rec, line) {
  const apply = APPLY[shapeOf(rec)];
  if (apply) apply(view, rec, line);
  if (view.confirm && planChange(rec)) view.amended.push(planChange(rec)); // a change after the yes itself
}

// what the person's yes covers: the paths planned when they said it, and each one their later yes to the gate's ask added (`by`, the
// product's); a path the AI linked after it is outside until then
function seenLinks(view) {
  const links = view.links.filter((l) => l.rel === 'plans');
  return view.confirm ? [...links.slice(0, view.confirm.after), ...links.slice(view.confirm.after).filter((l) => l.by)] : links;
}
/** The files and globs a decision record names as its place: those it governs (`files`) and those its answer lands in (a `file:` of its
 * `effect`); none: it names no place, so it is its whole plan's. */
const decisionPlace = ({ files = [], effect = [] }) => [...new Set([...files, ...effect.filter((ref) => refIs('file', ref)).map(refValue)])];
const scopeOf = (view) => view.links.filter((l) => l.rel === 'plans').map(plannedPath); // the plan's files and globs
// the plan as the person's yes covers it, `more` links added: what a level or a scope is read over once the plan is frozen
const seenView = (view, more = []) => ({ ...view, links: [...view.links.filter((l) => l.rel !== 'plans'), ...seenLinks(view), ...more] });
/** The danger paths a plan took in after the person's yes (its `plans` links past the count the yes saw): a frozen plan's yes covers
 * every other file it grows by. */
const dangerSince = (view, danger) => scopeOf(view).slice(view.confirm.after).filter((file) => isDangerPath(danger, file));

/** Each decision, and on a person's whose value is not its question's proposal in other words (sameWords), that proposal (`proposedThen`,
 * no field kept): whether they took it is their AI's reading, so both are shown and the proposal is never said refused. */
const withProposed = (view, decisions) => decisions.map((d) => {
  const q = isTheirs(d) && view.questions.find((one) => one.q === d.answers);
  return q && q.proposal && !sameWords(q.proposal, d.value) ? { ...d, proposedThen: q.proposal } : d;
});

module.exports = { foldPlan, foldMore, decisionPlace, scopeOf, seenView, dangerSince, planChange, withProposed };
