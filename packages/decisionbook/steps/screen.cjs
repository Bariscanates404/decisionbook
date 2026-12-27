// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE screen runner's stop (core/screen): SubagentStop of the placed agent decisionbook-screen-runner, the one agent that drives a
// screen, one capture per launch. An answer of another form, or one that says pass beside an error, is refused. So is a run whose own
// transcript does not read here where it would keep something: the product cannot tell which model ran, so it keeps no proof and no
// mark, and the person decides ('runner-unread'). So is a run on a model that is neither the runner's own nor the one its plan's
// method names for it (done.screenModel: a run on that one is traced). Each is said once: the same again ends the run with nothing
// kept. A finding's capture is steps/capture's, after the finding gates held it (steps/hunt agentEnds). A plan's browser proof: THE
// one keeper of the proof row a close reads (no browser call of a session keeps one): kept green for the branch's READY plan on the
// tree as it is now only where a sound image is at the one path this run was handed at its start, and its answer names that file; a
// proof that did not pass is kept red. A run that ended blocked or uncertain keeps no proof, and its end is kept as a row of the
// session: the turn's end says it once, so the person hears what the runner could not do and decides (nothing runs again on a
// stronger model by itself).
const { text: { lines: { filled } }, transcript: { agentTurns }, person: { typedFor } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { WORDS } = require('../contracts/codes.cjs');
const { verdictBy } = require('../contracts/verdicts.cjs');
const { runnerRead, runRead, MODEL } = require('../core/screen.cjs');
const { BROWSER } = require('../core/check.cjs');
const { findingsOf } = require('./bug.cjs');
const { captureEnds, runShot, unreadKept, shotLacks } = require('./capture.cjs');
const { openPlansHere } = require('./finding.cjs');
const { sessionRows, sessionAdd } = require('./here.cjs');
const { transcriptPart } = require('./model.cjs');
const { proofTree, keepRun } = require('./tree.cjs');
const store = require('./store.cjs');

const RUNNER = 'decisionbook-screen-runner';
const W = WORDS.bug.gate;

// the runner's own run, from its transcript's first MiB and its last: the model it ran on
const runnerRun = (io, event) => runRead(['head', 'tail'].flatMap((end) => agentTurns(transcriptPart(io, event.agent_transcript_path, end))));
// the plan a capture is of, as its view: a proof's is the branch's READY one, a finding's its own
function capturedPlan(io, read, found) {
  if (read.proof) return store.branchReady(io);
  const plan = found.find(({ bug }) => bug.id === read.capture)?.plan;
  return store.readWeb(io).views.find((v) => v.id === plan);
}
// why a run on `run`'s family counts for no capture of plan `view` (a run that would keep something: `keeps`), as a refusal [code,
// [words]]; null where it counts: its transcript does not read here, or its model is neither the runner's own nor the method's
function runRefused(run, view, { read, keeps }) {
  if (!run.judged) return keeps ? ['runner-unread', [filled(read.proof ? W.unreadProof : W.unreadFinding, { bug: read.capture })]] : null;
  const named = view?.method?.method?.done.screenModel; // the family the plan's own method names for the runner
  if ([MODEL, named].includes(run.family)) return null;
  return ['runner-model', [filled(W.runnerModel, { family: run.family, models: named ? filled(W.runnerOnNamed, { model: MODEL, named }) : MODEL })]];
}

// why a proof has no screenshot of its run, in words; null where a sound image is at the one path the run was handed and its answer
// names that file alone
function proofUnsound(io, event, { shots }) {
  const shot = runShot(io, event);
  if (shot === null) return W.proofNoStart;
  return shots.length === 1 ? shotLacks(io, shots, shot)[0] ?? null : filled(W.proofOne, { n: shots.length, path: shot.path });
}

// a plan's browser proof, as the runner's answer `read` and its run `run` hold it: the row a close reads, for the branch's READY plan
async function proofEnds(event, io, { view, read, traced }) {
  if (!view) return { out: { code: 'proof-no-plan' }, code: 'proof-no-plan', ...traced };
  if (read.end !== 'done') return { out: { code: 'runner-blocked', plan: view.id }, code: 'runner-blocked', ...traced };
  const why = read.pass ? proofUnsound(io, event, read) : null;
  if (why) return { refused: ['proof-unsound', [why]], ...traced };
  keepRun(io, view.id, { command: BROWSER, green: read.pass }, await proofTree(io, view));
  const code = read.pass ? 'browser-shot' : 'proof-failed';
  return { out: { code, plan: view.id }, code, ...traced };
}

// the runner's answer and its own run judged: what its stop answers, or `refused`: [code, [words]] of its own answer or run
async function runJudged(event, io) {
  const { found } = findingsOf(io, await openPlansHere(io));
  const tried = Object.fromEntries(found.map(({ bug }) => [bug.id, bug.verified?.result]));
  const read = runnerRead(event.last_assistant_message, tried, (store.bookConfig(io).hud ?? 'on') === 'on', typedFor(io));
  const n = { shots: read.shots.length };
  if (read.form.length) return { refused: ['runner-answer', read.form], n };
  const run = runnerRun(io, event);
  if (!run.judged) unreadKept(io, event); // so an end says of its screenshot the true cause, never that no run took it
  const view = await capturedPlan(io, read, found);
  const refused = runRefused(run, view, { read, keeps: read.proof ? read.end === 'done' : read.shots.length > 0 });
  if (refused) return { refused, n };
  const traced = { n, codes: run.judged && run.family !== MODEL ? { 'runner-method-model': 1 } : {} };
  if (read.end !== 'done') sessionAdd(io, event.session_id, { t: ROW.screen, request: read.capture, end: read.end });
  const one = found.find(({ bug }) => bug.id === read.capture);
  return read.proof ? proofEnds(event, io, { view, read, traced }) : captureEnds(event, io, { read, traced, one });
}

/** SubagentStop of the screen runner: its answer and its own run judged, a finding's against the records of the plans here. A refusal
 * of its own answer or run is said once at its stop; held again at the stop after it, the run ends and nothing is kept. */
async function runnerEnds(event, io) {
  const { refused, ...ended } = await runJudged(event, io);
  if (!refused) return ended;
  const [code, said] = refused;
  return { ...ended, code, out: event.stop_hook_active === true ? { code } : verdictBy('stop', code, { reason: said.join('\n') }) };
}

/** A turn's end after a screen run that ended blocked or uncertain: held once, with the sentence to tell the person; none: null. */
function screenTold(io, event) {
  const rows = sessionRows(io, event.session_id).filter((row) => row.t === ROW.screen && (row.end || row.told)); // no start row
  const untold = rows.slice(rows.findLastIndex((row) => row.told === true) + 1);
  if (!untold.length) return null;
  sessionAdd(io, event.session_id, { t: ROW.screen, told: true });
  const said = [...new Set(untold.map((row) => filled(W.blockedTell[row.end], { request: row.request })))];
  const out = verdictBy('stop', 'stop-screen-blocked', { reason: [...said, W.blockedNext].join('\n') });
  return { out, code: out.code, n: { runs: said.length } };
}

module.exports = { runnerEnds, screenTold, RUNNER };
