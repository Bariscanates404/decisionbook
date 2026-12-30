// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What one write (steps/batch) brings and answers beside the records it was sent: the links the product adds itself before the one
// write (the earlier plans it builds on, the promises that ride in the plan, the issue its work starts from), and after it the state
// the plan is left in, the trace's counts and the reply. All of it is told from the write's standing (steps/held).
const { isPlanLink, isLook, refOf, refValue } = require('../contracts/shapes.cjs');
const { builtOnOf } = require('../core/web.cjs');
const { isOpenState } = require('../contracts/planstate.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { personSigned, hasWords } = require('../contracts/line.cjs');
const { FORKS } = require('../contracts/rubric.cjs');
const { WORDS, STEP } = require('../contracts/codes.cjs');
const { sessionReads, sessionRead, sessionAdd, sessionRows, startedFrom } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { hold, heldPlan, heldWeb, filedWeb, writtenReading } = require('./held.cjs');
const { goesOn } = require('./open.cjs');
const { unusedSources } = require('./looks.cjs');
const { planPromises } = require('./promise.cjs');
const { planRubric, stateLadder } = require('./ready.cjs');
const { phase } = require('./phase.cjs');
const { parkedWaiting } = require('./teammate.cjs');
const trust = require('./trust.cjs');
const store = require('./store.cjs');
const { areasAsked, areasNamed } = require('../core/riskarea.cjs');
const { promptsIn } = require('../core/prompts.cjs');
const { rowSaid } = require('../core/text/ready.cjs');
const { foundIn } = require('../core/typed.cjs');

const QUOTES = ['confirm', 'aside', 'later', 'decision']; // the records that hold words of the person
/** The rows a plan missed before a write, as said (null: a new plan): the reply says only what the write changed. */
const unmetBefore = (io, write) => (write.fresh ? null
  : Object.fromEntries(filedWeb(io, write).views.find((view) => view.id === write.id).unmet.map((row) => [row.id, rowSaid(row)])));

/** Links to the earlier plans this session read and these records use, as the files held them before the write; no session or home:
 * reads unknown (n), never a 0. */
function builtOn(io, write, values) {
  if (!io.session || !io.home) return { linked: [], n: { readsUnkept: 1 } };
  const links = builtOnOf(filedWeb(io, write), heldPlan(io, write).view, values, sessionReads(io, io.session));
  links.forEach((link) => hold(io, write, link));
  return { linked: links.map((l) => ({ id: refValue(l.to), why: l.why })), n: { linked: links.length } };
}

/** A new plan is linked to the issue its work starts from (steps/here startedFrom), unless the batch links one itself: the product's
 * own link, with where the issue was named. -> [the link held] | [] */
function issueLink(io, write, values) {
  const from = write.fresh && !values.some((value) => value?.rel === 'for') ? startedFrom(io, heldPlan(io, write).view.branch) : null;
  const link = from && { t: 'link', rel: 'for', to: refOf('issue', `#${from.issue}`), source: WORDS.startedFrom[from.from] };
  if (link) hold(io, write, link);
  return link ? [link] : [];
}

/** Step 3: the links the write brings, each held after the records sent: the plans it builds on, the promise that rides in the plan
 * (a promise decided in this same call is read from the write), the issue; and whether a later session goes on with a draft here. */
async function linksBrought(io, write, values) {
  const { linked, n: linkedN } = builtOn(io, write, values);
  const promises = values.some(isPlanLink) ? await planPromises(io, heldPlan(io, write).view, heldWeb(io, write)) : [];
  promises.forEach((link) => hold(io, write, link));
  return { linked, linkedN, promises, issues: issueLink(io, write, values), wentOn: goesOn(io, write.filed) };
}

/** The question about other people's open plans, begun where a write names files (`plansBeside`, package.json `needs`: an add-on that holds
 * such plans): what the add-on reads of this clone first is read while the write is judged, so nobody waits for it after. -> a promise of
 * the function that asks, or null where no add-on answers. */
const besideBegun = (io, values) => (values.some(isPlanLink) && typeof io.plansBeside === 'function' ? io.plansBeside() : null);
/** What the add-on says of the open plans on the files this write is the first to name: its own lines, shown as they are. Asked once the
 * plan is written: a notice, which holds nothing back. */
async function toldBeside(io, write, begun) {
  const ask = await begun;
  const before = write.filed ? scopeOf(write.filed.view) : [];
  const files = scopeOf(heldPlan(io, write).view).filter((file) => !before.includes(file));
  if (!ask || !files.length) return [];
  const idsOf = (isOpen) => filedWeb(io, write).views.filter((view) => isOpenState(view.state) === isOpen).map((view) => view.id);
  return ask({ plan: write.id, files, open: idsOf(true), ended: idsOf(false) });
}

/** Step 4: the state the write left (steps/ready stateLadder). A complete draft becomes READY; a READY plan is frozen, and stored
 * again only where core/rubric readyAgain says so; a parked, closed or replaced plan is only told, never made READY again. */
async function stateAfter(io, write, before) {
  const left = await stateLadder(io, await planRubric(io, write.id, writtenReading(io, write)), { before, asked: false });
  sessionRead(io, io.session, [write.id], 'write'); // this session works on the plan now (steps/here worksOn)
  if (write.fresh) phase(io, {}, write.id, 'created');
  if (left.out.ready === true) phase(io, {}, write.id, 'ready');
  return left;
}

/** A human's decision as the reply says it: whose, its words, where they are, what it replaces or keeps. -> [row] | [] */
const theirsOf = ({ t, key, by, said, saidBy, source, supersedes: replaces, keeps, stated }) => (t === 'decision' && hasWords({ by, said, saidBy })
  ? [{ key, by, said, ...(saidBy && { saidBy, source }), ...(replaces?.length && { replaces }), ...(keeps?.length && { keeps }),
    ...(stated && { stated }) }] : []);

/** The questions this write parked that Team sends from here by itself, and those it cannot send, with why (steps/teammate parkedWaiting).
 * -> { goes: [q], unsent: [{ q, why }] } */
async function goingOf(io, write, held) {
  const parked = held.filter(({ record }) => record.t === 'question' && record.to).map(({ record }) => record.q);
  const rows = parked.length ? (await parkedWaiting(io, [heldPlan(io, write).view])).filter(({ q }) => parked.includes(q)) : [];
  return { goes: rows.filter(({ goes }) => goes).map(({ q }) => q),
    unsent: rows.filter(({ unsent }) => unsent).map(({ q, unsent }) => ({ q, why: unsent })) };
}

/** What the person's words in this write did to the repository's risk areas: those their answer added to its list, and those they are asked
 * about once, where they raised this work. -> { added: [name], asked: [name] } */
function areasTold(io, write, records) {
  const added = store.writeRiskAreas(io, areasNamed(records));
  const { decisions } = heldWeb(io, write);
  return { added, asked: areasAsked(heldPlan(io, write).view, records, { risk: store.readPolicy(io).config?.risk ?? null, decisions }) };
}
/** The messages of the person whose words this write took, each kept by when it was typed: none of them is a task of the next plan
 * (core/prompts promptsBehind). */
function keepQuoted(io, write, held) {
  const heard = io.session ? promptsIn(sessionRows(io, io.session)) : [];
  const taken = held.filter(({ t, record }) => QUOTES.includes(t) && record.said)
    .map(({ record }) => record.request ?? foundIn(heard, record.said)?.at);
  [...new Set(taken.filter(Boolean))].forEach((of) => sessionAdd(io, io.session, { t: ROW.quoted, id: write.id, of }));
}
/** After the write: the pointers traced, a confirm kept, and step 4's answer. */
async function writtenState(io, write, { before, beside: begun, held, missed, linked, linkedN, promises, issues, wentOn }) {
  const pointers = held.filter(({ record }) => record.t === 'pointer').map(({ record }) => record.tool);
  pointers.forEach((tool) => io.trace.record({ run: io.run, step: STEP.pointer, ok: true, n: {}, codes: { 'research-pointer': 1 },
    ref: { plan: write.id, tool } }));
  if (held.some((record) => record.t === 'confirm')) trust.keepConfirm(io, heldPlan(io, write).view);
  keepQuoted(io, write, held);
  const risk = areasTold(io, write, held.map(({ record }) => record)); // the state below is judged with the areas that joined
  // the plan is stored, so the add-on is asked while the state is read, and not after it
  const [left, beside] = await Promise.all([stateAfter(io, write, before), toldBeside(io, write, begun)]);
  const { n: stateN, codes: stateCodes = {} } = left; // READY's own codes too
  // the row that asks for their yes says why the approval in their request is none (`missed`: steps/opening approvalLeft)
  const asked = (row) => (missed && row.id === 'confirm' ? { ...row, missed } : row);
  const state = { ...left.out, ...(left.out.unmet && { unmet: left.out.unmet.map(asked) }) };
  const existing = [...new Map(held.flatMap((record) => record.existing).map((d) => [d.ref, d])).values()];
  const types = [...new Set(held.map((record) => record.t))].join(', ');
  const theirs = held.flatMap(({ record }) => theirsOf(record));
  const recorded = { id: write.id, code: 'plan-recorded', t: types, records: held.length, theirs,
    unused: unusedSources(io, held.map(({ record }) => record)), ...await goingOf(io, write, held) };
  const out = { ...recorded, existing, linked, promises, issues, state, pointers, beside, risk };
  const bound = held.filter(({ record }) => record.t === 'decision' && record.answers && personSigned(record)).length;
  const n = { records: held.length, existing: existing.length, ...linkedN, ...stateN, ...(promises.length && { promises: promises.length }),
    ...(bound ? { bound } : {}), ...(issues.length ? { issues: issues.length } : {}), ...(beside.length ? { beside: beside.length } : {}) };
  // the trace says each step by its code: an answer recorded as the person's, READY, a later session going on, aside, no fork, a
  // question asked
  const count = (holds) => held.filter(({ record }) => holds(record)).length;
  const steps = { 'answer-bound': bound, 'plan-ready': Number(state.ready === true && held.length > 0),
    'plan-continued': Number(wentOn), 'plan-set-aside': count((r) => r.t === 'aside'),
    'no-fork-stated': count((r) => r.t === 'item' && r.kind === FORKS.NONE), 'question-asked': count((r) => r.t === 'question'), 'source-looked': count(isLook),
    'source-unused': recorded.unused.length, 'source-left-out': count((r) => r.t === 'skip') };
  return { out, code: 'plan-recorded', n,
    codes: { ...stateCodes, ...Object.fromEntries(Object.entries(steps).filter(([, count]) => count)) } };
}

module.exports = { unmetBefore, besideBegun, linksBrought, writtenState };
