// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// How many commits touched a decision's files since it was decided, one git read per head; unmeasurable stays absent, never 0. And THE
// open items of the repository's plans, read once per verb and said by every reader in one text (core/text/open).
const { anyOverlap } = require('../base/glob.cjs');
const { conflictsIn } = require('../contracts/line.cjs');
const { lostAfterBuilt } = require('../core/lost.cjs');
const { unreadHere } = require('./store.cjs');
const { trustHere } = require('./trustlist.cjs');
const { teammateOf, markTeammates } = require('./teammate.cjs');

async function markTouched(io, decisions) {
  const measured = decisions.filter((d) => d.head && d.files.length);
  const heads = [...new Set(measured.map((d) => d.head))];
  const since = new Map(await Promise.all(heads.map(async (head) => [head, await io.git.commits(head)])));
  measured.filter((d) => since.get(d.head)).forEach((d) => {
    d.touched = since.get(d.head).filter((c) => anyOverlap(c.files, d.files)).length;
  });
  return decisions;
}

/** -> { unread, trust, lost }: the plan files not read whole (steps/store unreadHere), why the trust list does not read ([]: it does), each
 * built plan whose decision lost a conflict after its edit (core/lost; closed: its shipped files; READY: a commit since; unknown to git:
 * shown). */
async function openItems(io, web) {
  const lost = lostAfterBuilt(web);
  const edited = await Promise.all(lost.map(async (l) => (l.closedFiles ? l.closedFiles.length > 0
    : (await io.git.commits(l.head))?.some((c) => anyOverlap(c.files, l.files)) ?? true)));
  await markTeammates(io, conflictsIn(web.decisions).flatMap((conflict) => conflict.lines)); // a conflict names whose each line is
  const theirs = await Promise.all(lost.map((l) => teammateOf(io, l.plan))); // a teammate's plan's item is theirs to clear
  return { unread: await unreadHere(io, web), trust: [trustHere(io).failed?.next].filter(Boolean),
    lost: lost.map((l, i) => ({ ...l, author: theirs[i] })).filter((_, i) => edited[i]) };
}

module.exports = { markTouched, openItems };
