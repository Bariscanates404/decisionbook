// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Which branch an open plan is the work of NOW (core/place) and the lines its work and its close are read from: what git is asked for each.
// Read from git when a branch moved, never stored in the record.
const { hash: { sha256 } } = require('@atlasbound/kit');
const { planFile, isBookFile } = require('../contracts/shapes.cjs');
const { isOpenFiled } = require('../contracts/planstate.cjs');
const { files: { branches: KEPT } } = require('../contracts/home.json');
const { sinceHead, carriesOf } = require('../core/close.cjs');
const { LOCAL, tipsOf, tipsBeside, isLocal, branchByFacts } = require('../core/place.cjs');
const { hereValue, hereKeep } = require('./here.cjs');
const { teammateOf } = require('./teammate.cjs');
const { readOnce } = require('./heard.cjs');

/** The local branch, neither HEAD's nor the one the plan was opened on, that holds a newer record of it and its work; none: null. */
async function carrierOf({ io, view, here, refs, from, since, isWork }) {
  const others = refs.filter(({ ref }) => ref.startsWith(LOCAL) && ![here, view.openedOn].some((branch) => ref === `${LOCAL}${branch}`));
  if (!others.length) return null; // with no other branch here git is asked nothing
  const not = ['HEAD', ...from];
  const [newest] = await since({ tips: others.map((other) => other.sha), not, touching: [planFile(view.id)] });
  const holding = newest ? await io.git.holding(newest.sha) : [];
  const carrier = others.find(({ ref }) => holding.includes(ref));
  return carrier && (await since({ tips: [carrier.sha], not })).some(isWork) ? carrier.ref.slice(LOCAL.length) : null;
}
/** Whether the branch a plan was opened on holds work of it: a commit with its record, or this clone's own on its files. */
async function isFirstHolding({ io, view, from, since, isWork, holdsRecord }) {
  if (from.every((sha) => sha === sinceHead(view))) return false;
  const commits = await since({ tips: from });
  const { mail } = await io.git.me();
  return commits.some((c) => isWork(c) && (holdsRecord(c) || !mail || c.mail === mail));
}
/** Whether HEAD's line took the work of a branch that is gone here, whose remote copy still stands: this person's one commit on it changes
 * every file that work changed (a squash). */
async function isTaken({ io, view, refs, from, since, own, isWork }) {
  if (isLocal(refs, view.openedOn)) return false;
  const work = (await since({ tips: from })).filter(isWork).flatMap((c) => c.files).filter((file) => !isBookFile(file));
  const { mail } = await io.git.me();
  return work.length > 0 && (await own()).some((c) => c.mail === mail && work.every((file) => c.files.includes(file)));
}
// what core/place asks, each from git
const FACTS = {
  // a branch the plan followed to (`was`) is its branch still where a rebase wrote the commit it began at again
  isAfter: async ({ io, view, here, was }) => here !== null && (was === here || !sinceHead(view) || io.git.under(sinceHead(view))),
  carrier: carrierOf,
  isFirstHolding,
  isTaken,
  isOnLine: async ({ own, isWork }) => (await own()).some(isWork),
  isRecordOnLine: async ({ own, holdsRecord }) => (await own()).some(holdsRecord),
  isMergedIn: async ({ since, own, isWork }) => (await since({})).filter(isWork).length > (await own()).filter(isWork).length,
  isShared: async ({ io, view, here, own, isWork }) => {
    const shared = (await io.git.shared(sinceHead(view), here)) ?? [];
    return (await own()).filter(isWork).some((c) => shared.some(({ sha }) => sha === c.sha));
  },
  isRecordKept: async ({ io, view }) => Boolean(await io.git.author(planFile(view.id))),
};
/** The branch `view` is the work of now (`refs`: every branch, `was`: the one it was last told to be the work of): the rule's answer, each
 * fact it takes asked of git when it asks. */
async function branchNow({ io, view, here, refs, was = null }) {
  const from = tipsOf(refs, view.openedOn);
  // the commits since the plan's head on the line `how` names (kit's git port); `own`: HEAD's own, less what its first branch holds
  const since = async (how) => (await io.git.commits(sinceHead(view), how)) ?? [];
  const at = { io, view, here, refs, was, from, since, own: readOnce(() => since({ firstParent: true, not: from })), ...carriesOf(view) };
  const facts = { here, openedOn: view.openedOn, hasFirst: from.length > 0, hasStart: Boolean(sinceHead(view)) };
  for (;;) { // ends: each turn knows one fact more, and the rule asks none twice
    const { branch, ask } = branchByFacts(facts);
    if (!ask) return branch;
    facts[ask] = await FACTS[ask](at);
  }
}

/** The branch each of `views` is the work of now, where it is another than the one it was opened on. Kept in the person's home until a
 * branch or a plan moves (`keeps`: false for a reading that writes nothing); whose a plan is, is asked each time: a teammate's stays
 * where they opened it. -> { [id]: branch } */
async function branchesOf(io, here, views, keeps) {
  if (!views.length) return {};
  const refs = await io.git.branches();
  const plans = views.map((v) => [v.id, v.openedOn, sinceHead(v), v.links.map(({ rel, to }) => [rel, to])]);
  const key = sha256(JSON.stringify([here, refs, plans]));
  const kept = hereValue(io, KEPT);
  const placed = async (v) => [v.id, await branchNow({ io, view: v, here, refs, was: kept?.moved[v.id] })];
  const moved = kept?.key === key ? kept.moved
    : Object.fromEntries((await Promise.all(views.map(placed))).filter(([, branch], i) => branch !== views[i].openedOn));
  const ids = Object.keys(moved);
  if (keeps && ids.length && kept?.key !== key) hereKeep(io, KEPT, { key, moved }); // none moved: nothing was asked worth keeping
  const theirs = await Promise.all(ids.map((id) => moved[id] === here && teammateOf(io, id)));
  return Object.fromEntries(ids.filter((_, i) => !theirs[i]).map((id) => [id, moved[id]]));
}
/** HEAD's branch, and where each open plan of `views` that left its first branch is worked on now (branchesOf). -> { branch, branches } */
async function placesNow(io, views, { keeps = true } = {}) {
  const branch = await io.git.branch();
  return { branch, branches: await branchesOf(io, branch, views.filter(isOpenFiled), keeps) };
}

/** HEAD's line since a plan's head as its work is read from it: where the plan left its first branch, less what that one holds; null where
 * git holds that head no more. */
async function workLine(io, view) {
  const from = view.branch === view.openedOn ? [] : tipsOf(await io.git.branches(), view.openedOn);
  return io.git.commits(sinceHead(view), { firstParent: true, not: from });
}
/** HEAD's line of plan `view` (workLine), and those of its commits another branch holds too (`shared`: their shas): what a close, a card
 * and a pull request alike tell whose a commit is by (core/close creditedOf). On a `branch` it was not worked on (its own is gone) none is
 * the plan's for being on that line. -> { line: null where git holds the plan's head no more, shared } */
async function sharedLine(io, view, branch) {
  const [line, shared] = await Promise.all([workLine(io, view), io.git.shared(sinceHead(view), branch)]);
  const onLine = (line ?? []).map((c) => c.sha);
  return { line, shared: view.branch === branch ? onLine.filter((sha) => (shared ?? []).some((one) => one.sha === sha)) : onLine };
}
/** The commits a close of `view` on `branch` judges (core/close creditedOf), asked of git whatever became of the commit it began at. That
 * one under HEAD: what HEAD holds since. Written again by a rebase: the same, `before` the copies of what stood under it. Not in this
 * clone (`isLost`): HEAD's line less what every other branch holds, else the commits with the plan's record, none told for certain. */
async function closeLine(io, view, branch) {
  const start = sinceHead(view);
  const { mail } = await io.git.me();
  const { line, shared } = await sharedLine(io, view, branch);
  if (line === null) {
    const others = tipsBeside(await io.git.branches(), branch);
    const left = await io.git.commits(null, others.length ? { firstParent: true, not: others } : { touching: [planFile(view.id)] });
    return { line: left, shared: left.map((c) => c.sha), mail, isLost: true };
  }
  const isUnder = !start || await io.git.under(start);
  const [all, before] = await Promise.all([io.git.commits(start),
    isUnder ? [] : io.git.commits(null, { tips: [start], not: ['HEAD'] })]);
  const onLine = new Set(line.map((c) => c.sha));
  const merged = isUnder ? all.filter((c) => !onLine.has(c.sha)) : []; // rebased: what is not on its line now is the branch's it went onto
  return { line, merged, shared, before, mail };
}
/** Whether a plan is closed on HEAD's line though it was worked on elsewhere: that branch is gone here, and HEAD holds work of it. */
async function closesAfterGone(io, view) {
  if (isLocal(await io.git.branches(), view.openedOn)) return false;
  const { isWork, holdsRecord } = carriesOf(view);
  const held = (await io.git.commits(sinceHead(view))) ?? await io.git.commits(null, { touching: [planFile(view.id)] });
  return held.some((c) => isWork(c) || holdsRecord(c));
}

module.exports = { placesNow, workLine, sharedLine, closeLine, closesAfterGone };
