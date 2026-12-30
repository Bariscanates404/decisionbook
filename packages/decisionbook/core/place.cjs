// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE rule of which branch an open plan is the work of NOW, over facts git is asked for one at a time (steps/branchof): a plan
// follows its work. Opened on one branch, it is the plan of HEAD's branch where that one starts at or after the commit it began on and the
// branch it was opened on holds none of its work; once another branch carries its work and its record, it is that one's alone.
// what git's list of branches (`refs`: { ref, sha } each) says of one
const LOCAL = 'refs/heads/';
const REMOTE = 'refs/remotes/';
/** The commits at the tips of `branch` among `refs`: its own here; not here, its remote copies; none where it is gone (null: HEAD was
 * detached). */
function tipsOf(refs, branch) {
  const own = refs.filter(({ ref }) => ref === `${LOCAL}${branch}`);
  const tips = own.length ? own : refs.filter(({ ref }) => ref.startsWith(REMOTE) && ref.endsWith(`/${branch}`));
  return tips.map((tip) => tip.sha);
}

/** The tips of every branch but `branch` and its remote copies. */
const tipsBeside = (refs, branch) => refs.filter(({ ref }) => ref !== `${LOCAL}${branch}` && !ref.endsWith('/HEAD')
  && !(ref.startsWith(REMOTE) && ref.endsWith(`/${branch}`))).map((tip) => tip.sha);

/** Whether `branch` is one of this clone still. */
const isLocal = (refs, branch) => refs.some(({ ref }) => ref === `${LOCAL}${branch}`);

const HERE = 'here'; // HEAD's branch
const FIRST = 'openedOn'; // the one it was opened on
const CARRIER = 'carrier'; // the one that carries it

// Each case's rows, the first that holds decides; a fact not known yet is asked for. isAfter: HEAD's branch starts at or after the plan's
// commit; carrier: another local branch with a newer record of it and its work; isFirstHolding: its first branch holds work of it;
// isOnLine: HEAD's own line does (isRecordOnLine: its record too; isTaken: as the squash of a branch gone here; isShared: another branch
// holds a commit of it too); isMergedIn: HEAD holds more of it than its own line does; isRecordKept: a commit holds its record.
const CASES = {
  home: [[{ carrier: false }, HERE], [{ isFirstHolding: true }, HERE], [{}, CARRIER]],
  left: [[{ isAfter: false }, FIRST], [{ isOnLine: true, isRecordOnLine: true }, HERE], [{ isOnLine: true, isTaken: true }, HERE],
    [{ isFirstHolding: true }, FIRST], [{ isOnLine: true }, HERE], [{ carrier: true }, CARRIER], [{}, HERE]],
  // its first branch is gone: work a merge brought in, or another branch holds too, is no line of HEAD's own
  gone: [[{ isAfter: false }, FIRST], [{ isMergedIn: true }, FIRST], [{ isOnLine: true, isShared: true }, FIRST],
    [{ isOnLine: true }, HERE], [{ carrier: true }, CARRIER], [{ isRecordKept: true }, FIRST], [{}, HERE]],
  // and its record names no commit it began on: every commit ever made of its files would read as its work
  startless: [[{ isAfter: false }, FIRST], [{ isRecordKept: true }, FIRST], [{}, HERE]],
};
function caseOf({ here, openedOn, hasFirst, hasStart }) {
  if (openedOn === here) return 'home';
  if (hasFirst) return 'left';
  return hasStart ? 'gone' : 'startless';
}
/** Where the plan of `facts` ({ here, openedOn, hasFirst: whether its first branch has a tip here, hasStart: whether its record names the
 * commit it began on, and each fact asked so far }) is worked on. -> { branch } | { ask: the name of the fact it takes next } */
function branchByFacts(facts) {
  for (const [when, place] of CASES[caseOf(facts)]) {
    const next = Object.entries(when).find(([name, wanted]) => !(name in facts) || Boolean(facts[name]) !== wanted);
    if (!next) return { branch: facts[place] };
    if (!(next[0] in facts)) return { ask: next[0] };
  }
  return { branch: facts.openedOn };
}

module.exports = { LOCAL, tipsOf, tipsBeside, isLocal, branchByFacts };
