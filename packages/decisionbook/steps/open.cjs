// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The branch's open plan across sessions (core/web openPlan), for the writing verbs: no silent re-plan and no silent drop. A `new`
// beside a plan an earlier session left open is refused; setting that plan aside is the person's, in their own words (core/heard
// ownRefused); a later session's first write to the draft is counted as going on with it.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { open: shown } } = require('../contracts/codes.cjs');
const { isDraft, isDraftFiled, isBuilding, isUnsealed } = require('../contracts/planstate.cjs');
const { openPlan } = require('../core/web.cjs');
const { onDraft, plansAgain } = require('../core/openplan.cjs');
const { actorOf, startedAt, worksOn } = require('./here.cjs');
const { isBefore } = require('../base/time.cjs');
const { teammateOf } = require('./teammate.cjs');
const store = require('./store.cjs');
const { branchWork } = require('./closing.cjs');
const { openItems } = require('./touch.cjs');
const { unreadOurs } = require('../core/text/open.cjs');

/** The plan an earlier session left open on `branch`, as an AI session whose start is known meets it (openFor); null: none (one closed is
 * done), or a session that cannot tell when it began, or a person at their terminal: they plan as before. -> { open, whose } | null */
async function leftOpen(io, branch) {
  const since = startedAt(io, io.session);
  if (!since || actorOf(io).who === 'terminal' || !store.keepsPlan(io)) return null;
  const { web } = await branchWork(io);
  const met = await openFor(io, { web, items: await openItems(io, web), branch });
  return met.open && !isUnsealed(met.open) && isBefore((met.open.ready || met.open).at, since) ? met : null;
}

/** A `new` (`planned`: its paths; `records`: what it brings) naming none but the files of a plan an earlier session left open, or none, is
 * refused (ADR I-28), and any beside an unread plan file that can be this work's (`draftSound`: the draft is not what is wrong). It opens
 * beside a plan already closed, a READY plan of a teammate or of another task than this session's (the gate's own reading, steps/here
 * worksOn), and where a decision or a question of it names one of the open plan's: a change of mind on record. */
async function newBesideOpen(io, branch, planned, records) {
  const [torn] = unreadOurs(await store.unreadHere(io, store.plansOf(io)));
  if (torn) throw Object.assign(fail(torn.code, torn.why), { draftSound: true });
  const { open, whose } = (await leftOpen(io, branch)) ?? {};
  if (!open || !plansAgain(open, { planned, records, whose })) return;
  if (isBuilding(open) && (!worksOn(io, io.session, open) || await teammateOf(io, open.id))) return;
  const which = filled(WORDS.planOpen, { id: open.id, state: open.state, title: shown.title(open.title) });
  throw fail('plan-open', `${which}: ${shortOf('plan-open')}`);
}

/** The branch's open plan as a session here meets it, and whose it is: core/gate's, less a plan whose decision lost a conflict after it
 * edited (`items.lost`: it covers no edit; restoring its files is new work) and each teammate's draft (steps/teammate), so own work comes
 * first (`mine`); else a teammate's draft (`teammate`); an earlier session's draft is `earlier` until a message (`task`) is on it. */
async function openFor(io, { web, items, branch }, task = null) {
  const working = web.views.filter((v) => !items.lost.some((l) => l.plan === v.id));
  const drafts = working.filter((v) => v.branch === branch && isDraft(v));
  const theirs = await Promise.all(drafts.map((v) => teammateOf(io, v.id)));
  const views = working.filter((v) => !theirs[drafts.indexOf(v)]);
  const open = openPlan({ views }, branch);
  if (open) return { open, whose: leftEarlier(io, open, task) ? 'earlier' : 'mine' };
  return { open: openPlan({ views: working }, branch) || null, whose: views.length < working.length ? 'teammate' : 'mine' };
}

// a draft an earlier session here left, with no message of this one on it yet
const leftEarlier = (io, open, task) => isDraft(open) && !(task && onDraft(open, task))
  && goesOn(io, { view: open, rows: store.planRows(io, open.id).rows });
/** Whether a write is a later session's first on the draft an earlier one left (`filed`: the plan as its file holds it; none: a new):
 * every record the file holds is from before this session began. No start known: it cannot tell, so no. */
function goesOn(io, filed) {
  const since = filed && startedAt(io, io.session);
  return Boolean(since) && isDraftFiled(filed.view) && filed.rows.every((row) => isBefore(row.at, since));
}

module.exports = { newBesideOpen, openFor, goesOn };
