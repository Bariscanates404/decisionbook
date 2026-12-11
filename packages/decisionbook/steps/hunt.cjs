// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE bug hunt's stop gate at the host: SubagentStop of its agent judges the answer (core/hunt) against the lenses the base and the
// work's seams make mandatory (steps/seam). A first stop whose answer does not hold is refused with what to fix, so the agent verifies
// its findings now, inside its run; the stop after that keeps what reads (a row with no verified run counts as no finding) and the
// product's own verdict, with the hunt's ledger part on the review record and its numbers traced. Its plan writes end-to-end tests:
// the answer is held to its oracles and house rules too (core/e2e), and a finding that stands issued asks no fix of it. G1:
// every FINDING names its bug record (core/unrecorded), at every stop, three times; then the answer is kept and its close refuses.
// Every other review agent's stop is steps/review's.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { stepServed } = require('../core/review.cjs');
const { huntRead } = require('../core/hunt.cjs');
const { proofTree, keepRun } = require('./tree.cjs');
const { seamsNow } = require('./seam.cjs');
const { firedSeams } = require('../core/seam.cjs');
const { e2eOf } = require('../core/e2e.cjs');
const { readResearch } = require('../core/ready.cjs');
const { reviewStarts, reviewEnds, agentEnded, agentRun, runNumbers, skillCodes, none, HUNT, STEP_OF } = require('./review.cjs');
const store = require('./store.cjs');
const { findingsUnkept } = require('../core/unrecorded.cjs');
const { findingsOf } = require('./bug.cjs');
const { findingsHeld, refusedAgain } = require('./finding.cjs');
const { runnerEnds, RUNNER } = require('./screen.cjs');
const { runnerStarts } = require('./capture.cjs');
const { findingsNamed } = require('../core/screen.cjs');

const HUNT_AGENT = Object.keys(STEP_OF).find((agent) => STEP_OF[agent] === HUNT);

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

/** SubagentStop of a review agent or the screen runner: the finding gates first where the agent works on findings (the hunt, its lens
 * worker, the runner on a finding's capture: steps/finding), then the runner's answer (steps/capture), the bug hunt's here, any other's
 * kept by steps/review. */
async function agentEnds(event, io) {
  // the screen runner works on one capture: an untried finding its answer does not name is not its to prove, and a proof names none
  const only = event.agent_type === RUNNER ? findingsNamed(event.last_assistant_message) : [];
  const works = [HUNT_AGENT, METHOD.bugHunt.lens].includes(event.agent_type) || only.length > 0;
  const held = works ? await findingsHeld(event, io, { subagent: true, only }) : null;
  if (held && held.code !== 'finding-asked') return held;
  if (event.agent_type === RUNNER) return runnerEnds(event, io);
  return STEP_OF[event.agent_type] === HUNT ? huntEnds(event, io) : reviewEnds(event, io);
}

/** SubagentStart of a review agent or the screen runner: the runner's start is kept (steps/capture), any other is handed its pack. */
const agentStarts = (event, io) => (event.agent_type === RUNNER ? runnerStarts(event, io) : reviewStarts(event, io));

module.exports = { agentStarts, agentEnds };
