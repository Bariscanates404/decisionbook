// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE known failures of an end-to-end plan's work at its close (core/knownred): the lines its work added to its test files since the
// plan's head (a file git does not track: every line), the house's mark as its research read it, and each finding named as its records
// and the disk hold it now. A plan of another method keeps none.
const { repo: { fileRole }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { TOPIC, knownUnsettled } = require('../core/knownred.cjs');
const { isE2e, houseOf } = require('../core/e2e.helpers.cjs');
const { readResearch } = require('../core/ready.cjs');
const { changedRows, wholeRows } = require('../core/changedrows.cjs');
const { sinceHead } = require('../core/close.cjs');
const { findingProven } = require('./bug.cjs');
const { proofTree } = require('./tree.cjs');

const W = WORDS.bug.gate;

// the lines plan `view`'s work added to its test files, as the tree holds them now
async function testLinesAdded(io, view) {
  const tests = (await proofTree(io, view)).names.filter((file) => fileRole(file).role === 'test' && io.fs.exists(file));
  const tracked = await io.git.tracked(tests);
  const now = Object.fromEntries(tests.map((file) => [file, io.fs.readText(file).split('\n')]));
  // a diff's row counts where the file holds its text on its line now: an added line, never a removed one
  return [...changedRows(await io.git.changedLines(sinceHead(view), tracked)).filter((row) => now[row.file]?.[row.line - 1] === row.text),
    ...tests.filter((file) => !tracked.includes(file)).flatMap((file) => wholeRows(file, now[file].join('\n')))];
}

// why finding `id` does not stand issued among `found` (plan `view`'s, each { plan, bug }); it does: null
const unissued = (io, found) => (id) => {
  const one = found.find(({ bug }) => bug.id === id);
  if (!one) return W.knownNotOurs;
  const { state } = one.bug.outcome;
  if (state !== 'issued' || one.bug.verified?.result !== 'reproduced') return filled(W.knownState, { state });
  const { problems } = findingProven(io, one.plan, one.bug);
  return problems.length ? filled(W.knownEvidence, { why: problems.join('; ') }) : null;
};

/** What keeps the known failures of plan `view`'s tests from counting at its close (`found`: its findings), in words; [] when each
 * test kept red is marked the house's way for a finding that stands issued, or the plan writes no end-to-end tests. */
async function knownHeld(io, view, found) {
  if (!isE2e(view)) return [];
  return knownUnsettled(await testLinesAdded(io, view), houseOf(readResearch(view))[TOPIC] ?? null, unissued(io, found));
}

module.exports = { knownHeld };
