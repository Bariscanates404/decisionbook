// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A close no commit holds yet, and how a session is brought to it: until a commit holds the record the plan is work in progress (edits
// pass, the next close takes its place). A turn ending on work no close records is held once per state of the tree, each message told the
// commit that waits; what a turn was told stays in the person's home, as their sentences do for the days bounds.json names.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { isClosed, isUnsealed, isMadeReady } = require('../contracts/planstate.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { buildingPlan } = require('../core/web.cjs');
const { commitWaits, onlyCommitLeft } = require('../core/text/state.cjs');
const { onlyCommitFrees } = require('../core/rubric.cjs');
const { shippedMore } = require('../core/close.cjs');
const { ages: { saidDays: KEPT_DAYS } } = require('../contracts/bounds.json');
const { fileFor } = require('./homerows.cjs');
const { worksOn, hereValue, hereKeep, hereRows, hereRemove, sessionNames } = require('./here.cjs');
const { daysBetween } = require('../base/time.cjs');
const { teammateOf, withWhose } = require('./teammate.cjs');
const { placesNow } = require('./branchof.cjs');
const { readOnce } = require('./heard.cjs');
const store = require('./store.cjs');
const { workNow } = require('./tree.cjs');

/** A close as this machine keeps it: the tree it closed on, which a turn's end was `told` of with it. */
const keepClosed = (io, id, tree) => hereKeep(io, fileFor.close(id), { told: tree });

/** Which of the closed plans of `web` wait for the commit of their record: git's status names the file, blames the record's line on none,
 * and the work it closed is under HEAD: that record goes where the tree goes. Git is asked only where a plan here is closed. -> [id] */
async function closesWaiting(io, { branch, web }) {
  const closed = web.views.filter(isClosed);
  const changed = closed.length ? (await io.git.statusZ()).map((row) => row.key) : [];
  const isUnkept = async (v) => !(await store.blameHeld(io, planFile(v.id)))[v.closed.line - 1]?.sha;
  const waits = await Promise.all(closed.map(async (v) => changed.includes(planFile(v.id)) && await isUnkept(v)
    && (v.branch === branch || await io.git.under(v.closed.head))));
  return closed.filter((_, i) => waits[i]).map((v) => v.id);
}

/** THE plans as they stand for HEAD's branch, each open one on the branch that carries its work (steps/branchof); `config`: the policy
 * where the caller read it. -> { branch, branches, web, waiting: the closed ones that wait for the commit of their record, asked of git
 * once, read: the same plans with those told apart (contracts/planstate unsealed) } */
async function placedWork(io, { config = null, keeps } = {}) {
  const plans = store.plansOf(io);
  const { branch, branches } = await placesNow(io, plans.views, { keeps });
  const web = await withWhose(io, store.readWeb(io, { config, plans, branches }));
  const waiting = readOnce(() => closesWaiting(io, { branch, web }));
  const read = readOnce(async () => {
    const ids = await waiting();
    const moved = { ...branches, ...Object.fromEntries(ids.map((id) => [id, branch])) }; // a record no commit holds is where the tree is
    return ids.length ? withWhose(io, store.readWeb(io, { config, plans, branches: moved, waiting: ids })) : web;
  });
  return { branch, branches, web, waiting, read };
}
/** The plans as the work on HEAD's branch stands under them (placedWork), its unsealed ones named: asked only where the branch holds no
 * READY plan, for one leaves none unsealed. The gate, the checks, a turn's end, a session's start, a prompt, `new` and the pack read the
 * work here. -> { branch, web, waiting } */
async function branchWork(io, { config = null, keeps } = {}) {
  const { branch, web, waiting, read } = await placedWork(io, { config, keeps });
  return { branch, waiting, web: buildingPlan(web, branch) ? web : await read() };
}
/** Plan `id` as its close judges it: among the plans here, on the branch it is the work of now, with its method and what holds it. `waits`:
 * it is closed and no commit holds that yet; `gives`: and that close gives way to this one: the plan is unsealed, or, beside a READY plan
 * the work goes on under, more of its own was committed since (core/close shippedMore). -> { view, waits, gives } */
async function closingPlan(io, id) {
  store.readPlan(io, id); // a plan not here is refused by its one reader
  const { branch, waiting, read } = await placedWork(io);
  const web = await read();
  const view = web.views.find((v) => v.id === id);
  const waits = (await waiting()).includes(id);
  const beside = waits && !isUnsealed(view) && buildingPlan(web, branch);
  const since = beside && view.closed.head ? await io.git.commits(view.closed.head, { firstParent: true }) : null;
  return { view, waits, gives: isUnsealed(view) || Boolean(beside && shippedMore(view, since ?? [], beside)) };
}
/** The plans whose close still asks something of the work on HEAD's branch, each read whole: the one it is built under first, each older
 * one that parked, each closed one no commit holds yet. */
async function openWork(io) {
  const { branch, waiting, read } = await placedWork(io);
  const web = await read();
  const waits = await waiting();
  const building = buildingPlan(web, branch);
  return web.views.filter((v) => v.branch === branch && (isMadeReady(v) || waits.includes(v.id)))
    .sort((a, b) => (b === building) - (a === building));
}
/** What the closed plan `id` still waits for: the one commit of its record, said; none: null. */
const closeWaits = async (id, { waiting }) => ((await waiting()).includes(id) ? commitWaits(id) : null);
/** THE plan the work on HEAD's branch is built under; none: undefined. */
const planBuilt = async (io) => (({ web, branch }) => buildingPlan(web, branch))(await branchWork(io));

/** The plan a session's turn works under: the branch's READY plan it works on (one closed with no commit holding the record is that
 * still), never a teammate's. null: none, or nothing is kept here. */
async function planUnder(io, session, { web, branch }) {
  if (!io.home || !session || !store.keepsPlan(io)) return null;
  const view = buildingPlan(web, branch);
  return view && worksOn(io, session, view) && !(await teammateOf(io, view.id)) ? view : null;
}

/** Each plan of the branch closed with its record in no commit, with that one commit, as a session's start says it (branchWork's; one
 * nothing else frees: why). -> [text] */
const closesTold = async ({ waiting, web }) => (await waiting()).map((id) => web.views.find((v) => v.id === id))
  .map((v) => (isUnsealed(v) && onlyCommitFrees(v) ? onlyCommitLeft(v.id) : commitWaits(v.id)));
/** What every message of the person is told of a plan's close (their ask: a context, said each time, never held as said before): the
 * record's commit while the close `fits`; else, with work in the tree (`rides`) or a close git moved past, to commit, then close.
 * -> the text | null */
function closeTold(view, { fits, rides }) {
  if (fits) return commitWaits(view.id);
  return isUnsealed(view) || rides.length ? filled(WORDS.closeDue, { id: view.id }) : null;
}

const NO_PLAN = { rides: [], told: null };
/** Where a session's plan stands on its close (`work`: branchWork's). `rides`, `tree`: its work in the tree not committed now; `kept`:
 * what this machine keeps of its close; `told`: what a message is told (closeTold). A close no commit holds fits while HEAD is the one it
 * closed on and no work is left uncommitted. */
async function closeStanding(io, session, work) {
  const view = await planUnder(io, session, work);
  if (!view) return NO_PLAN;
  const { rides, tree } = await workNow(io, view);
  const kept = hereValue(io, fileFor.close(view.id)) ?? {};
  const fits = isUnsealed(view) && !rides.length && view.closed.head === await io.git.head();
  return { id: view.id, view, rides, tree, kept, told: closeTold(view, { fits, rides }) };
}

/** The person's sentences let go: every session untouched past the days its sentences are kept (bounds.json `ages`); a close lets none go,
 * for the next plan may be of the same message. */
const letGo = (io) => sessionNames(io).forEach((name) => {
  const rows = hereRows(io, name);
  if (!rows.length || daysBetween(rows.at(-1).at, io.clock.now()) > KEPT_DAYS) hereRemove(io, name);
});

module.exports = { keepClosed, placedWork, closingPlan, openWork, closeWaits, branchWork, planBuilt, closesTold, closeStanding, letGo };
