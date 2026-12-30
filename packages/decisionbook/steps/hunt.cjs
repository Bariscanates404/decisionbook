// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE bug hunt's stop gate at the host: SubagentStop of its agent judges the answer (core/hunt) against the lenses the base and the
// work's seams make mandatory (steps/seam). A first stop whose answer does not hold is refused with what to fix, so the agent verifies
// its findings now, inside its run; the stop after that keeps what reads (a row with no verified run counts as no finding) and the
// product's own verdict, with the hunt's ledger part on the review record and its numbers traced. Its plan writes end-to-end tests:
// the answer is held to its oracles and house rules too (core/e2e), and a finding that stands issued asks no fix of it. G1:
// every FINDING names its bug record (core/findinggates), at every stop, three times; then the answer is kept and its close refuses.
// Which agent's stop comes here: steps/agents.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { stepServed } = require('../core/review.cjs');
const { huntRead } = require('../core/hunt.cjs');
const { proofTree } = require('./tree.cjs');
const { seamsNow } = require('./seam.cjs');
const { firedSeams } = require('../core/seam.cjs');
const { e2eOf } = require('../core/e2e.cjs');
const { readResearch } = require('../core/ready.cjs');
const { agentEnded, keepReview, none, HUNT } = require('./review.cjs');
const { findingsUnkept } = require('../core/findinggates.cjs');
const { findingsOf } = require('./bug.cjs');
const { refusedAgain } = require('./finding.cjs');

async function huntEnds(event, io) {
  const { view, turns } = await agentEnded(event, io);
  const proof = view ? await proofTree(io, view) : {};
  const { tree } = proof;
  const served = view && stepServed(view, tree, HUNT);
  if (!served) return none;
  const seams = await seamsNow(io, view);
  const bugs = findingsOf(io, [view.id]).found.map(({ bug }) => bug);
  const read = huntRead(event.last_assistant_message, { mandatory: [...seams.base, ...seams.mandatory, ...METHOD.bugHunt.stages],
    e2e: e2eOf(view, readResearch(view)), issued: bugs.filter((bug) => bug.outcome.state === 'issued').map((bug) => bug.id) });
  const short = read.problems.length + read.more;
  if (short && event.stop_hook_active !== true) {
    const reason = [filled(WORDS.huntStopProblems, { n: short }), ...read.problems].join('\n');
    return { out: { code: 'hunt-unsound', plan: view.id, verdict: 'deny', reason }, code: 'hunt-unsound', n: { problems: short } };
  }
  const known = new Set(bugs.map((bug) => bug.id));
  const unkept = findingsUnkept(read.hunt.findings, known, view.id); // each finding is its plan's bug record, at every stop
  const held = unkept.length ? refusedAgain(io, event, ['finding-unrecorded', unkept], { subagent: true, kept: true }) : null;
  if (held) return held;
  const said = { verdict: read.verdict, important: read.hunt.findings.filter((one) => one.sev === 'IMPORTANT').length,
    minor: read.hunt.findings.filter((one) => one.sev === 'MINOR').length };
  const kept = keepReview(io, { view, served, proof, turns, said, more: { hunt: read.hunt } });
  const fired = firedSeams(seams);
  return { ...kept, n: { ...kept.n, ...read.n, seams: fired.length }, codes: { ...kept.codes, ...(short && { 'hunt-kept-unsound': 1 }),
    ...Object.fromEntries(fired.map((one) => [`seam-${one.seam}`, 1])), ...read.codes } };
}

module.exports = { huntEnds };
