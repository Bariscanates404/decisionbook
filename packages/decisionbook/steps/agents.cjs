// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE agents of a plan at the host: which module each one's start and stop belongs to, the finding gates before any of them.
const METHOD = require('../contracts/method.json');
const { findingsNamed } = require('../core/screen.cjs');
const { runnerStarts } = require('./capture.cjs');
const { branchWork } = require('./closing.cjs');
const { findingsHeld } = require('./finding.cjs');
const { huntEnds } = require('./hunt.cjs');
const { reviewStarts, reviewEnds, HUNT, STEP_OF } = require('./review.cjs');
const { runnerEnds, RUNNER } = require('./screen.cjs');

const HUNT_AGENT = METHOD.reviewSteps[HUNT];

/** SubagentStop of a review agent or the screen runner: the finding gates first where the agent works on findings (the hunt, its lens
 * worker, the runner on a finding's capture: steps/finding), then the runner's answer (steps/screen), the bug hunt's (steps/hunt), any
 * other's, kept by steps/review. */
async function agentEnds(event, io) {
  // the screen runner works on one capture: an untried finding its answer does not name is not its to prove, and a proof names none
  const only = event.agent_type === RUNNER ? findingsNamed(event.last_assistant_message) : [];
  const works = [HUNT_AGENT, METHOD.bugHunt.lens].includes(event.agent_type) || only.length > 0;
  const held = works ? await findingsHeld(event, io, { subagent: true, only, work: await branchWork(io) }) : null;
  if (held && held.code !== 'finding-asked') return held;
  if (event.agent_type === RUNNER) return runnerEnds(event, io);
  return STEP_OF[event.agent_type] === HUNT ? huntEnds(event, io) : reviewEnds(event, io);
}

/** SubagentStart of a review agent or the screen runner: the runner's start is kept (steps/capture), any other is handed its pack. */
const agentStarts = (event, io) => (event.agent_type === RUNNER ? runnerStarts(event, io) : reviewStarts(event, io));

module.exports = { agentStarts, agentEnds };
