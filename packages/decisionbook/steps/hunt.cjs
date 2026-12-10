// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE bug hunt's stop gate at the host: SubagentStop of its agent judges the answer (core/hunt) against the lenses the base and the
// work's seams make mandatory (steps/seam). A first stop whose answer does not hold is refused with what to fix, so the agent verifies
// its findings now, inside its run; the stop after that keeps what reads (a row with no verified run counts as no finding) and the
// product's own verdict, with the hunt's ledger part on the review record and its numbers traced. Every other review agent's stop is
// steps/review's.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { stepServed } = require('../core/review.cjs');
const { huntRead } = require('../core/hunt.cjs');
const { proofTree, keepRun } = require('./tree.cjs');
const { seamsNow } = require('./seam.cjs');
const { firedSeams } = require('../core/seam.cjs');
const { reviewEnds, agentEnded, agentRun, runNumbers, skillCodes, none, HUNT, STEP_OF } = require('./review.cjs');
const store = require('./store.cjs');

async function huntEnds(event, io) {
  const { view, turns } = await agentEnded(event, io);
  const proof = view ? await proofTree(io, view) : {};
  const { tree } = proof;
  const served = view && stepServed(view, tree, HUNT);
  if (!served) return none;
  const seams = await seamsNow(io, view);
  const read = huntRead(event.last_assistant_message, { mandatory: [...seams.base, ...seams.mandatory, ...METHOD.bugHunt.stages] });
  const short = read.problems.length + read.more;
  if (short && event.stop_hook_active !== true) {
    const reason = [filled(WORDS.huntStopProblems, { n: short }), ...read.problems].join('\n');
    return { out: { code: 'hunt-unsound', plan: view.id, verdict: 'deny', reason }, code: 'hunt-unsound', n: { problems: short } };
  }
  const [step, place] = served;
  const run = agentRun(turns, step.skill);
  const said = { verdict: read.verdict, important: read.hunt.findings.filter((one) => one.sev === 'IMPORTANT').length,
    minor: read.hunt.findings.filter((one) => one.sev === 'MINOR').length };
  store.put(io, view.id, { t: 'review', step: step.step, place, by: 'agent', ...said, ...run, tree, hunt: read.hunt });
  keepRun(io, view.id, { command: `review ${HUNT}`, green: read.verdict === 'pass' }, proof);
  const code = `review-${read.verdict}`;
  const n = { passed: Number(read.verdict === 'pass'), important: said.important, minor: said.minor,
    ...runNumbers(view, served, turns, io.clock.now()), ...read.n, seams: firedSeams(seams).length };
  return { out: { code, plan: view.id }, code, n, codes: { [`step-${HUNT}`]: 1, ...(short && { 'hunt-kept-unsound': 1 }),
    ...Object.fromEntries(firedSeams(seams).map((one) => [`seam-${one.seam}`, 1])), ...read.codes, ...skillCodes(run) } };
}

/** SubagentStop of a review agent: the bug hunt's is judged here, any other's kept by steps/review. */
const agentEnds = (event, io) => (STEP_OF[event.agent_type] === HUNT ? huntEnds(event, io) : reviewEnds(event, io));

module.exports = { agentEnds };
