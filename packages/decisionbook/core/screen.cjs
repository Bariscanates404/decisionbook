// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The screen runner's answer and its own run, judged at its stop (steps/screen). The answer is ONE small JSON object: `capture`
// (a finding's id, or `proof` for a plan's browser proof), `pass`, `checks`, `console_errors`, `http_errors`, `shots` (paths),
// `script_path`, `notes`, `end` (done, or blocked or uncertain: it could not do the steps, or the screen needs a judgment it cannot
// make); a finding's too: `hud`, `verify`. It never says pass where it lists an error or a failed check. A finding's shots are each
// stated with the HUD's rule ('hud-covers-mark': a lint that did not pass, or none said where the repository's HUD is on), its
// `verify` the result its record holds; one that could not be captured or was not reproduced owes no file. The run's own transcript
// is read for one thing, its model family (the runner's own is MODEL): where its screenshot came from is no reading of a transcript
// (steps/capture: the one path the run was handed).
const { text: { lines: { filled } }, person: { shortCall } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { mentions } = require('../base/words.cjs');
const { familyOf } = require('./method.cjs');
const { runnerSaid, saidList, formProblems } = require('./screen.helpers.cjs');

const W = WORDS.bug.gate;
const HUD_OK = 'hud:on lint:ok'; // the one `hud` of a HUD shot whose lint passed; any other that says hud:on is a failed lint
const NO_FILE = ['not-run', 'not-reproduced']; // a try that leaves no file: blocked with why, or dropped
const PROOF = 'proof'; // the `capture` of a plan's browser proof; any other names a finding
const MODEL = 'haiku'; // the family the screen runner runs on: its agent file names it, its own transcript shows it
const STUCK = ['blocked', 'uncertain']; // an `end` that is no done: it could not do the steps, or cannot make the judgment

/** The finding a runner's answer captures, by id: [id]; a proof, or an answer of another form: none. */
function findingsNamed(message) {
  const said = runnerSaid(message);
  return formProblems(said).length || said.capture === PROOF ? [] : [said.capture];
}

// why a finding's screenshot does not hold the HUD's rule, in words (`on`: the repository's switch): on, an answer that states no
// passed lint (none stated, or hud:off); off, a HUD shot whose lint did not pass; `types`: kit person typedFor
function lintOf({ capture: bug, hud }, shots, on, types) {
  const drawn = mentions(String(hud), 'hud:on');
  if (!shots.length || hud === HUD_OK || (!on && !drawn)) return [];
  return [filled(drawn ? W.runnerLint : W.runnerHud, { bug, file: shots[0], lint: hud, hud: hud ?? W.runnerHudNone,
    typed: types('decisionbook hud off') })];
}
// what a finding's capture `said` lacks against its record (`tried`: the result it holds)
function findingLacks({ capture: bug, verify: result }, shots, tried = W.runnerUntried) {
  const told = typeof result === 'string';
  return [...(shots.length || NO_FILE.includes(result) ? [] : [W.runnerNone]),
    ...(told ? [] : [filled(W.runnerVerify, { bug })]),
    ...(told && tried !== result ? [filled(W.runnerResult, { bug, said: result, result: tried })] : [])];
}

/** The runner's answer `message` judged (`tried`: finding id -> the result its record holds, none where it was not tried; `hud`: the
 * repository's HUD switch is on). -> { form: [words] (no answer of the one form: nothing else is read), capture, proof, pass (never
 * where it ended blocked or uncertain), end, shots: [path], lint: [words] (a shot to take again), problems }. Which file a shot is,
 * and whose, is no reading of the answer: steps/capture reads the path the run was handed. */
function runnerRead(message, tried = {}, hud = true, types = shortCall) {
  const said = runnerSaid(message);
  const form = formProblems(said);
  if (form.length) return { form, shots: [], lint: [], problems: [] };
  const shots = saidList(said, 'shots').map(String);
  const end = STUCK.find((word) => word === said.end) ?? 'done';
  const proof = said.capture === PROOF;
  return { form, capture: said.capture, proof, pass: said.pass && end === 'done', end, shots,
    lint: proof ? [] : lintOf(said, shots, hud, types), problems: proof ? [] : findingLacks(said, shots, tried[said.capture]) };
}

/** How a runner's own run reads (`turns`: its transcript's rows): { read (a row was read), family (its model's; a model no row names,
 * or none known: unread), judged (its family is known) }. */
function runRead(turns) {
  const family = familyOf(turns.findLast((turn) => turn.model)?.model);
  return { read: turns.length > 0, family, judged: family !== 'unread' };
}

/** Why a run on `run`'s family counts for no capture of plan `view` (a run that would keep something: `keeps`), as a refusal [code,
 * [words]]: its transcript does not read here, or its model is neither the runner's own nor the method's; null where it counts. */
function runRefused(run, view, { read, keeps }) {
  if (!run.judged) return keeps ? ['runner-unread', [filled(read.proof ? W.unreadProof : W.unreadFinding, { bug: read.capture })]] : null;
  const named = view?.method?.method?.done.screenModel; // the family the plan's own method names for the runner
  if ([MODEL, named].includes(run.family)) return null;
  return ['runner-model', [filled(W.runnerModel, { family: run.family, models: named ? filled(W.runnerOnNamed, { model: MODEL, named }) : MODEL })]];
}

/** Whether a browser tool's call leaves a screenshot: its own name says so, or the action it was asked. */
const leavesShot = ({ tool_name: name, tool_input: input }) => [name, input?.action].some((word) => String(word ?? '').toLowerCase()
  .includes('screenshot'));

module.exports = { runnerRead, runRead, runRefused, findingsNamed, leavesShot, MODEL };
