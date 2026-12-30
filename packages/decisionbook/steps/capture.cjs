// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The capture of a finding's evidence (core/capture): `bug shot <id>` says the steps, the HUD as the repository's switch sets it, and
// who captures a screen: the screen runner alone. At its start (SubagentStart) the product hands the runner THE one path its run saves
// its screenshot to, a name no file holds yet in the product's own store (which git ignores), and keeps it as the run's row of the
// session: a screenshot taken before the run cannot be there, and no transcript is needed to know where the file came from. A capture
// is read by that path and by bytes, never by a file's name: at the runner's stop (steps/screen judged its answer and its model first)
// a finding's capture is held by a failed HUD lint, by what its answer lacks against its record, and where no sound image is at that
// path, its answer names another file, or its record keeps no screenshot of those bytes; a run that was handed no path is refused
// and marks nothing. An accepted capture writes the evidence line whose sha256 is that file's again with `runner`: THE one writer of
// that field, so a screen bug's screenshot counts from this agent's own run alone (core/evidence).
const { errors: { fail }, paths: { resolveFrom, OWN_STORE }, text: { lines: { filled } }, hash: { sha256 } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { BUG } = require('../contracts/bug.cjs');
const { WORDS, shortDigest } = require('../contracts/codes.cjs');
const { shotSteps } = require('../core/capture.cjs');
const { evidenceUnsound } = require('../core/evidence.cjs');
const { findingOf, findingPut } = require('./bug.cjs');
const { refusedAgain } = require('./finding.cjs');
const { sessionRows, sessionAdd } = require('./here.cjs');
const { hudOn, HUD_SCRIPT } = require('./hud.cjs');
const store = require('./store.cjs');

const W = WORDS.bug.gate;
const SHOTS = `${OWN_STORE}shots/`; // where a run's one screenshot is saved: the product's own store, which git ignores
const ENDINGS = ['jpg', ...Object.keys(BUG.images)]; // the endings a screenshot's file may have; the path is said with the first

/** `bug shot <id>`: the steps that capture finding `id`'s evidence, in order, with where the HUD script is. */
async function bugShot({ rest: [id, ...more] }, io) {
  if (!id || more.length) throw fail('plan-args', WORDS.bug.usage.shot);
  const { plan, bug } = findingOf(io, id);
  const hud = hudOn(store.bookConfig(io));
  return { out: { bug: id, plan, hud, script: HUD_SCRIPT, steps: shotSteps(bug, { hud, script: HUD_SCRIPT }) }, code: 'bug-shot', n: { hud: Number(hud) } };
}

/** SubagentStart of the screen runner: the one path its run saves its screenshot to (a name no file holds yet, whatever its ending),
 * handed to it and kept as the run's row of the session. */
function runnerStarts(event, io) {
  const seed = `${event.session_id}|${event.agent_id}|${io.clock.now()}`;
  const shot = [0, 1, 2, 3].map((n) => `${SHOTS}${shortDigest(sha256(`${seed}|${n}`))}`)
    .find((stem) => !ENDINGS.some((ending) => io.fs.exists(`${stem}.${ending}`)));
  sessionAdd(io, event.session_id, { t: ROW.screen, started: event.agent_id ?? null, shot });
  return { out: { code: 'runner-started', shot, context: filled(W.runnerPath, { shot, ending: ENDINGS[0] }) }, code: 'runner-started' };
}

/** The screenshot the run of `event` took: the file at the one path it was handed at its start -> { path, bytes } (`bytes` null where
 * no file is there); a run that was handed none: null. */
function runShot(io, event) {
  const start = sessionRows(io, event.session_id)
    .findLast((row) => row.t === ROW.screen && row.shot && row.started === (event.agent_id ?? null));
  if (!start) return null;
  const path = ENDINGS.map((ending) => `${start.shot}.${ending}`).find((file) => io.fs.exists(file)) ?? `${start.shot}.${ENDINGS[0]}`;
  return { path, bytes: io.fs.readBytes(path) };
}
/** A run that could not be read here, kept as a row of the session for each path its agent was handed that holds a file (an agent
 * that runs again is handed a new path; the screenshot of its run before stays at the old one): what an end then says of such a file
 * is its true cause, never that no run took it. Kept whatever the run's answer says, once a path. */
function unreadKept(io, event) {
  const rows = sessionRows(io, event.session_id).filter((row) => row.t === ROW.screen);
  rows.filter((row) => row.shot && row.started === (event.agent_id ?? null))
    .map((row) => ENDINGS.map((ending) => `${row.shot}.${ending}`).find((file) => io.fs.exists(file)))
    .filter((file) => file && !rows.some((row) => row.unread === file))
    .forEach((file) => sessionAdd(io, event.session_id, { t: ROW.screen, unread: file }));
}
/** What an answer that names `shots` lacks of its run's own screenshot `shot` (runShot's), in words: no sound image at its path, or a
 * shot named at another path; [] where the one it names is that file. */
function shotLacks(io, shots, { path, bytes }) {
  const none = bytes === null ? filled(W.runnerNoFile, { path }) : evidenceUnsound(path, 'screen', bytes);
  return none ? [none] : shots.filter((file) => io.fs.keyAt(resolveFrom(io.root, file)) !== path)
    .map((file) => filled(W.shotElsewhere, { file, path }));
}

// the evidence lines of finding `one` that are the run's own screenshot `shot`: a screenshot's line whose sha256 is that file's
const ownLines = (one, shot) => (shot.bytes === null ? []
  : (one?.bug.evidence ?? []).filter((row) => row.kind === 'screen' && row.sha256 === sha256(shot.bytes)));

/** A finding's capture at the screen runner's stop, as its answer `read` holds it (`one`: the finding and its plan): held, refused
 * (`refused`: [code, [words]], said once) or accepted, the line of its run's own screenshot then marked as its own. */
function captureEnds(event, io, { read, traced, one }) {
  if (read.lint.length) return refusedAgain(io, event, ['hud-covers-mark', read.lint, [read.capture]], { subagent: true });
  const shot = read.shots.length ? runShot(io, event) : { path: null, bytes: null };
  if (shot === null) return { refused: ['finding-evidence-missing', [filled(W.runnerNoStart, { bug: read.capture })]], ...traced };
  const lines = ownLines(one, shot);
  const lacks = read.shots.length ? shotLacks(io, read.shots, shot) : [];
  const unkept = read.shots.length && !lacks.length && !lines.length;
  const said = [...read.problems, ...lacks, ...(unkept ? [filled(W.runnerUnkept, { bug: read.capture, path: shot.path })] : [])];
  if (said.length) return refusedAgain(io, event, ['finding-evidence-missing', said, [read.capture]], { subagent: true });
  lines.filter((row) => row.runner !== true)
    .forEach((row) => findingPut(io, one.plan, { ...Object.fromEntries(Object.entries(row).filter(([field]) => field !== 'at')), runner: true }));
  return { out: { code: 'runner-kept' }, code: 'runner-kept', ...traced };
}

module.exports = { bugShot, runnerStarts, runShot, unreadKept, shotLacks, captureEnds };
