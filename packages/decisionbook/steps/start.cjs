// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
const { bound } = require('../contracts/shapes.cjs');
const { PLAN, isBuilding, isUnsealed } = require('../contracts/planstate.cjs');
const { guardOf } = require('./host.cjs');
const { WORDS, SHOWN: { read: shown } } = require('../contracts/codes.cjs');
const { contextEnds } = require('./here.cjs');
const { openFor } = require('./open.cjs');
const { withAuthors, parkedWaiting } = require('./teammate.cjs');
const { bytes } = require('../core/text/budget.cjs');
const { protectLine } = require('../core/text/protect.cjs');
const { says: { start: { bytes: START_BYTES } } } = require('../contracts/bounds.json');
const { startText, startSaid, changedLine, unreadableLine } = require('../core/text/start.cjs');
const { carriedLines } = require('./carry.cjs');
const { sourcesAtStart } = require('./grounding.cjs');
const { policyChange, guardCount } = require('../core/policy.cjs');
const { staleFlow } = require('../core/flow.cjs');
const { withTouched, openItems } = require('./touch.cjs');
const store = require('./store.cjs');
const { branchWork, closesTold } = require('./closing.cjs');
const trust = require('./trust.cjs');

const policyUnread = (io, { unreadable } = store.readPolicy(io)) => (unreadable ? [unreadableLine(unreadable)] : []);
/** The code a start is traced by: the state of the plan it hands on, an unsealed one as the work under way it is. */
const codeOf = (view) => (view ? `session-${isUnsealed(view) ? PLAN.ready : view.state}` : 'session-none');
/** What a session on this branch receives: the branch's open plan, a READY one as the frozen intake it builds from. `task`: the person's
 * message where one is read (steps/open openFor: a draft an earlier session left is said whole once a message is on it); `room`: the
 * bytes it may take (none: no bound); `idle`: what a branch with no plan is told. */
async function branchSaid(io, { task, room, idle = [WORDS.none] } = {}) {
  const work = await branchWork(io);
  const { branch, web } = work;
  const items = await openItems(io, web);
  const { open, whose } = await openFor(io, { web, items, branch }, task);
  // of the intake a session builds from, whose each settled line is
  const view = open && isBuilding(open) ? { ...open, decisions: await withAuthors(io, await withTouched(io, open.decisions)) } : open;
  const code = codeOf(view);
  const first = [...policyUnread(io), ...await closesTold(work)]; // said before the plan under way
  const text = startText(view, branch, { max: room && room - bytes(first), whose, items, parked: await parkedWaiting(io, web.views), idle,
    carried: carriedLines(io, view) }); // what the plan's method carries across /clear, in its own room (steps/carry)
  const out = { branch, id: view ? view.id : null, code, text: [...first, ...(text ? [text] : [])].join('\n'), refused: web.refused,
    ...(whose !== 'mine' && { whose }) };
  return { out, code, n: staleFlow(web.views, io.clock.now()) };
}
/** The `resume` verb: what a start says, unbounded. */
const resume = (_args, io) => branchSaid(io);

// the files of a declared guarded folder that hold a protection (its `holds` key; `none`: no protection), each named by its file
function guardedRows(io, guard = guardOf(io)) {
  const names = guard && io.fs.list(guard.dir);
  if (!names) return []; // no such folder here
  return names.filter((name) => name.endsWith('.json')).flatMap((name) => {
    const held = bound.jsonOrNull(store.textAt(io, `${guard.dir}/${name}`) ?? '')?.[guard.holds];
    return held && held !== 'none' ? [`${guard.what} ${name.slice(0, -'.json'.length)} (${guard.holds} ${shown.held(String(held))})`] : [];
  });
}

function policyNow(io, { config }) {
  const now = config ? { protect: config.protect, danger: config.danger, guarded: guardedRows(io) } : null;
  const change = policyChange(trust.policySeen(io), now);
  trust.see(io, now);
  return change ? [changedLine(change)] : [];
}

// an unreadable policy is told to the person with why, and nothing more is read (every write asks)
async function session(event, io) {
  contextEnds(io, event); // a compaction or clear ends the context that held the pack
  const policy = store.readPolicy(io);
  const changed = policyNow(io, policy);
  if (policy.unreadable) {
    const context = [...changed, unreadableLine(policy.unreadable)].join('\n');
    return { out: { verdict: 'allow', code: 'policy-unreadable', context }, code: 'policy-unreadable', n: { changed: changed.length } };
  }
  const { config } = policy;
  const guarded = guardCount(config);
  const sources = sourcesAtStart(io, config, event.session_id);
  const room = START_BYTES - bytes([...changed, ...sources.map(({ text }) => text), '']); // each of these lines with its newline
  const none = { out: { code: 'session-none', text: '' }, n: {} };
  // nothing guarded: no plan is asked for, what waits is still said
  const { out: said, n: stale } = store.keepsPlan(io) ? await branchSaid(io, { room, ...(!guarded && { idle: [] }) }) : none;
  const code = guarded ? said.code : 'session-unprotected';
  const told = said.text ? [startSaid(said.text, said.whose)] : []; // with nothing guarded and no plan: only what waits, if anything
  const say = [...(guarded ? [] : [{ key: 'decisionbook.protect', text: protectLine(config) }]), ...told, ...sources];
  const out = { verdict: 'allow', code, ...(changed.length ? { context: changed.join('\n') } : {}), say };
  return { out, code, n: { changed: changed.length, ...stale }, codes: draftShown(said, told.length) };
}
// said as the work in progress
const draftShown = ({ code, whose }, told) => (told && code === 'session-draft' && !whose ? { 'draft-shown': 1 } : {});


module.exports = { branchSaid, resume, session };
