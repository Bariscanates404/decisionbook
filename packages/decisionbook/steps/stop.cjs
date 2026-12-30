// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one decision that may block completion: git sees every write; the start is kept under the person's home. A protected file no plan
// records blocks it; so does a plan held by a contract this machine could not get, until the last message names it; once per state of
// the work tree, the session's READY plan with work no close records (steps/close); at every end, a finding gate (steps/finding).
const { transcript: { mainTurns } } = require('@atlasbound/kit');
const { isDone } = require('../contracts/planstate.cjs');
const { pinsUnread, relayOwed } = require('../core/pins.cjs');
const { relayLines } = require('../core/text/contract.cjs');
const { stopVerdict, workVerdict, reviewFixVerdict } = require('../core/stop.cjs');
const { sessionWork } = require('../core/sessionwork.cjs');
const { reviewFixed } = require('../core/review.cjs');
const { verdictBy } = require('../contracts/verdicts.cjs');
const { hereKeep, keptStart, worksOn } = require('./here.cjs');
const { keepTurn, keepJudged } = require('./heard.cjs');
const { fileFor } = require('./homerows.cjs');
const { guardedPolicy, changedNow } = require('./changed.cjs');
const { branchWork, closeStanding, letGo } = require('./closing.cjs');
const { keepModel, transcriptPart } = require('./model.cjs');
const { proofOwed } = require('./check.cjs');
const { keepUsage } = require('./usage.cjs');
const { openPlan } = require('../core/web.cjs');
const { findingsHeld } = require('./finding.cjs');
const { screenTold } = require('./screen.cjs');

// once per session: a resumed or compacted session keeps the head it began on, and its time (the gate's startedAt)
async function keepStart(event, io) {
  const { config, off } = guardedPolicy(io);
  if (off) return { out: { code: off }, code: off };
  if (!io.home || !event.session_id) return { out: { code: 'start-unkept' }, code: 'start-unkept' };
  const again = Boolean(keptStart(io, event.session_id));
  if (!again) hereKeep(io, fileFor.start(event.session_id), { head: await io.git.head(), dirty: await changedNow(io, config) });
  keepModel(io, event.session_id, { model: event.model, transcript: event.transcript_path }); // the host's own word, where it hands one
  letGo(io);
  return { out: { code: 'start-kept' }, code: 'start-kept', n: { again: again ? 1 : 0 } };
}

async function stopCheck(event, io) {
  keepTurn(io, event.session_id); // first, before any git: the turn ended, so the plan as it is now was before the person
  return turnJudged(event, io);
}
/** The end of the session's last turn judged to its end, and kept as judged: by the turn's own check, or, where that never came to an
 * answer, by the person's next message (steps/recall heldUnsaid). */
async function turnJudged(event, io) {
  const said = await turnHeld(event, io);
  keepJudged(io, event.session_id);
  return said;
}
async function turnHeld(event, io) {
  const read = await turnRead(event, io);
  keepUsage(io, event, openPlan(read.work.web, read.work.branch)); // the tokens of this turn, as the open plan's
  const said = await unrecorded(event, io, read);
  if (said.out.verdict !== 'allow') return said;
  // a finding gate holds every end, a repeat too, protected paths or none (steps/finding)
  const found = await findingsHeld(event, io, { work: read.work });
  if (found || event.stop_hook_active === true) return found ?? said;
  const stuck = screenTold(io, event); // a screen run that ended blocked or uncertain: the person hears it, once (steps/screen)
  if (stuck) return stuck;
  const at = await closeStanding(io, event.session_id, read.work);
  const held = at.view ? await workHeld(io, at, said.n) : null;
  if (held) return held;
  if (!at.rides.length || at.tree === at.kept.told) return said;
  hereKeep(io, fileFor.close(at.id), { ...at.kept, told: at.tree });
  return workVerdict('stop-unclosed', at.id, [at.id], said.n);
}

// what holds the turn's end on the work of the plan `at` stands on, each said once: where its method asks and this session changed a
// file, its checks not green on this tree; then a review that asked for a fix (once for each fix it asked); none: null
async function workHeld(io, at, n) {
  const proof = n.moved ? await proofOwed(io, at.view) : null; // a session that changed nothing (moved) owes no plan's checks
  if (proof?.owed.length && proof.files && proof.tree !== at.kept.proofTold) {
    hereKeep(io, fileFor.close(at.id), { ...at.kept, proofTold: proof.tree });
    return workVerdict('stop-unproven', at.id, proof.named, n);
  }
  const fixed = reviewFixed(at.view);
  if (!fixed || fixed.fixes === at.kept.fixesTold) return null;
  hereKeep(io, fileFor.close(at.id), { ...at.kept, fixesTold: fixed.fixes });
  return reviewFixVerdict(at.id, fixed, n);
}

/** What a turn's end is judged on, asked of git at once: the plans, the guarded files changed now and the commits since the session's start
 * (`since`: null where no start is kept, or git holds that commit no more; `off`: why nothing guarded is asked for). */
async function turnRead(event, io) {
  const { config, off } = guardedPolicy(io);
  const kept = off ? null : keptStart(io, event.session_id);
  const [work, now, since] = await Promise.all([branchWork(io), off ? {} : changedNow(io, config),
    kept ? io.git.commits(kept.head) : null]);
  return { config, off, kept, work, now, since };
}
// what the session changed (core/sessionwork) against the plans that record it; no start kept, or one at a commit git holds no more
// (pruned): what it committed is not known, and n.kept says so
async function unrecorded(event, io, { config, off, kept, work, now, since }) {
  if (off) return { out: verdictBy('stop', off), code: off, n: {} }; // nothing counted: what changed is not known
  const commits = since ?? [];
  const mine = commits.length ? (await io.git.me()).mail : null; // whose a commit is, asked only where one was made
  const { changed, moved, theirs } = sessionWork({ dirty: kept?.dirty ?? {}, commits, mine, now, config });
  const { branch, web: { views } } = work;
  const relay = unrelayed(io, event, views.filter((v) => v.branch === branch)); // a repeat too: a hold that stands is no stop-clean
  return stopVerdict({ kept: since !== null, changed, moved, theirs, views, branch, shas: commits.map((c) => c.sha),
    again: event.stop_hook_active === true, relay });
}

/** The AI's last text in the host's transcript; none read there: undefined. */
const lastText = (io, path) => mainTurns(transcriptPart(io, path, 'tail')).flatMap((turn) => turn.texts).at(-1);
/** The failed readings of `views` the session works on (a code with a fix to pass on) that its last message does not relay: the host's
 * own message, else the transcript's, read only where one is owed -> { owed, from: where it was read and what it owed } */
function unrelayed(io, event, views) {
  const heard = typeof event.last_assistant_message === 'string';
  const failed = views.filter((v) => !isDone(v) && worksOn(io, event.session_id, v)).flatMap(pinsUnread)
    .filter((one) => relayLines([one]).length);
  if (!failed.length) return { owed: [], from: {} };
  const said = heard ? event.last_assistant_message : lastText(io, event.transcript_path);
  const owed = relayOwed(failed, String(said || ''));
  return { owed, from: { [heard ? 'input' : 'transcript']: 1, owed: owed.length } };
}

module.exports = { keepStart, stopCheck, turnJudged };
