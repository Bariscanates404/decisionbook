// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What one write (steps/batch) brings and answers beside the records it was sent: the links the product adds itself before the one
// write (the earlier plans it builds on, the promises that ride in the plan, the issue its work starts from), and after it the state
// the plan is left in, the trace's counts and the reply. All of it is told from the write's standing (steps/held).
const { person: { isAiName } } = require('@atlasbound/kit');
const { isPlanLink, isLook, refOf, refValue } = require('../contracts/shapes.cjs');
const { builtOnOf, isOpenState } = require('../core/web.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { personSigned } = require('../contracts/line.cjs');
const { FORKS } = require('../contracts/rubric.cjs');
const { WORDS, STEP } = require('../contracts/codes.cjs');
const { sessionReads, sessionRead, startedFrom } = require('./here.cjs');
const { hold, heldPlan, heldWeb, filedWeb, writtenReading } = require('./held.cjs');
const { goesOn } = require('./open.cjs');
const { unusedSources } = require('./looks.cjs');
const { planPromises } = require('./promise.cjs');
const { planRubric, stateLadder } = require('./ready.cjs');
const { phase } = require('./phase.cjs');
const trust = require('./trust.cjs');

/** The rows a plan missed before a write, as said (null: a new plan): the reply says only what the write changed. */
const unmetBefore = (io, write) => (write.fresh ? null
  : Object.fromEntries(filedWeb(io, write).views.find((view) => view.id === write.id).unmet.map((row) => [row.id, JSON.stringify(row)])));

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
  const ended = filedWeb(io, write).views.filter((view) => !isOpenState(view.state)).map((view) => view.id);
  return ask({ plan: write.id, files, ended });
}

/** Step 4: the state the write left (steps/ready stateLadder). A complete draft becomes READY; a READY plan is frozen, and stored
 * again only on a yes given again (core/ready); a parked, closed or replaced plan is only told, never made READY again. */
async function stateAfter(io, write, before) {
  const left = await stateLadder(io, await planRubric(io, write.id, writtenReading(io, write)), { before, asked: false });
  sessionRead(io, io.session, [write.id], 'write'); // this session works on the plan now (steps/here worksOn)
  if (write.fresh) phase(io, {}, write.id, 'created');
  if (left.out.ready === true) phase(io, {}, write.id, 'ready');
  return left;
}

/** A human's decision as the reply says it: whose, its words, where they are, what it replaces or keeps. -> [row] | [] */
const isHumans = (r) => r.t === 'decision' && typeof r.said === 'string' && Boolean(r.saidBy || !isAiName(r.by));
const theirsOf = ({ key, by, said, saidBy, source, supersedes: replaces, keeps, stated, ...r }) => (isHumans({ ...r, by, said, saidBy })
  ? [{ key, by, said, ...(saidBy && { saidBy, source }), ...(replaces?.length && { replaces }), ...(keeps?.length && { keeps }),
    ...(stated && { stated }) }] : []);

/** After the write: the pointers traced, a confirm kept, and step 4's answer. */
async function writtenState(io, write, { before, beside: begun, held, linked, linkedN, promises, issues, wentOn }) {
  const pointers = held.filter(({ record }) => record.t === 'pointer').map(({ record }) => record.tool);
  pointers.forEach((tool) => io.trace.record({ run: io.run, step: STEP.pointer, ok: true, n: {}, codes: { 'research-pointer': 1 },
    ref: { plan: write.id, tool } }));
  if (held.some((record) => record.t === 'confirm')) trust.keepConfirm(io, heldPlan(io, write).view);
  // the plan is stored, so the add-on is asked while the state is read, and not after it
  const [left, beside] = await Promise.all([stateAfter(io, write, before), toldBeside(io, write, begun)]);
  const { out: state, n: stateN, codes: stateCodes = {} } = left; // READY's own codes too
  const existing = [...new Map(held.flatMap((record) => record.existing).map((d) => [d.ref, d])).values()];
  const types = [...new Set(held.map((record) => record.t))].join(', ');
  const theirs = held.flatMap(({ record }) => theirsOf(record));
  const recorded = { id: write.id, code: 'plan-recorded', t: types, records: held.length, theirs,
    unused: unusedSources(io, held.map(({ record }) => record)) };
  const out = { ...recorded, existing, linked, promises, issues, state, pointers, beside };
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
