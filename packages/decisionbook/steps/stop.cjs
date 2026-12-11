// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one decision that may block completion: git sees every write. A protected file no plan records blocks it; so does a plan of the
// session held by a contract this machine could not get, until the last message to the person names it; so does, once per state of the
// work tree, the session's READY plan with work no close records (steps/close); so does, at every end, a finding gate (steps/finding).
// The start is kept under the person's home.
const { paths: { repoRel }, host: { mainTurns } } = require('@atlasbound/kit');
const { reads: { transcriptBytes: TRANSCRIPT_BYTES } } = require('../contracts/bounds.json');
const { orRefused } = require('../base/refusal.cjs');
const { isGuarded } = require('../core/gate.cjs');
const { pinsUnread, relayOwed } = require('../core/pins.cjs');
const { relayLines } = require('../core/text/contract.cjs');
const { stopVerdict, unclosedVerdict, unprovenVerdict, reviewFixVerdict } = require('../core/stop.cjs');
const { reviewFixed } = require('../core/review.cjs');
const { verdictBy } = require('../contracts/verdicts.cjs');
const { hereKeep, keptStart, worksOn } = require('./here.cjs');
const { keepTurn } = require('./heard.cjs');
const { fileFor } = require('./here.helpers.cjs');
const { guardedPolicy, changedNow } = require('./changed.cjs');
const { closeStanding, letGo } = require('./closing.cjs');
const store = require('./store.cjs');
const { keepModel } = require('./model.cjs');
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
  letGo(io, null);
  return { out: { code: 'start-kept' }, code: 'start-kept', n: { again: again ? 1 : 0 } };
}

async function stopCheck(event, io) {
  keepTurn(io, event.session_id); // first, before any git: the turn ended, so the plan as it is now was before the person
  keepUsage(io, event, openPlan(store.readWeb(io), await io.git.branch())); // the tokens of this turn, as the open plan's
  const said = await unrecorded(event, io);
  if (said.out.verdict !== 'allow') return said;
  const found = await findingsHeld(event, io); // a finding gate holds every end, a repeat too, protected paths or none (steps/finding)
  if (found || event.stop_hook_active === true) return found ?? said;
  const stuck = screenTold(io, event); // a screen run that ended blocked or uncertain: the person hears it, once (steps/screen)
  if (stuck) return stuck;
  const at = await closeStanding(io, event.session_id);
  const held = at.view ? await workHeld(io, at, said.n) : null;
  if (held) return held;
  if (!at.rides.length || at.tree === at.kept.told) return said;
  hereKeep(io, fileFor.close(at.id), { ...at.kept, told: at.tree });
  return unclosedVerdict(at.id, said.n);
}

// what holds the turn's end on the work of the plan `at` stands on, each said once: where its method asks, its checks not green on this
// tree; then a review that asked for a fix (once for each fix it asked); none: null
async function workHeld(io, at, n) {
  const proof = await proofOwed(io, at.view);
  if (proof.owed.length && proof.files && proof.tree !== at.kept.proofTold) {
    hereKeep(io, fileFor.close(at.id), { ...at.kept, proofTold: proof.tree });
    return unprovenVerdict(at.id, proof.named, n);
  }
  const fixed = reviewFixed(at.view);
  if (!fixed || fixed.fixes === at.kept.fixesTold) return null;
  hereKeep(io, fileFor.close(at.id), { ...at.kept, fixesTold: fixed.fixes });
  return reviewFixVerdict(at.id, fixed, n);
}

// files changed at the start that git's status still names with the same bytes are not this session's; no start kept: n.kept says so
async function unrecorded(event, io) {
  const { config, off } = guardedPolicy(io);
  if (off) return { out: verdictBy('stop', off), code: off };
  const kept = keptStart(io, event.session_id);
  const dirty = (kept && kept.dirty) || {};
  const since = (kept && (await io.git.commits(kept.head))) || []; // null: a lost start
  const committed = since.flatMap((c) => c.files).filter((key) => isGuarded(config, key));
  const now = await changedNow(io, config);
  const changed = [...new Set([...committed, ...Object.keys(now)])];
  const moved = changed.filter((key) => !(Object.hasOwn(dirty, key) && Object.hasOwn(now, key) && dirty[key] === now[key]));
  const [views, branch] = moved.length || io.home ? [store.readWeb(io, { config }).views, await io.git.branch()] : [[], null];
  const relay = unrelayed(io, event, views.filter((v) => v.branch === branch)); // a repeat too: a hold that stands is no stop-clean
  return stopVerdict({ kept: Boolean(kept), changed, moved, views, branch, again: event.stop_hook_active === true, relay });
}

/** The AI's last text in the host's transcript at `rel`: under the person's home only, its last MiB; none there: undefined. */
function lastText(io, rel) {
  const tail = rel ? orRefused(() => io.home.readText(rel, { maxBytes: TRANSCRIPT_BYTES, tail: true, noLink: true }), () => '') : '';
  return mainTurns(tail).flatMap((turn) => turn.texts).at(-1);
}
/** The failed readings of `views` the session works on (a code with a fix to pass on) that its last message does not relay: the host's
 * own message, else the transcript's, read only where one is owed -> { owed, from: where it was read and what it owed } */
function unrelayed(io, event, views) {
  const heard = typeof event.last_assistant_message === 'string';
  const failed = views.filter((v) => v.stage !== 'closed' && worksOn(io, event.session_id, v)).flatMap(pinsUnread)
    .filter((one) => relayLines([one]).length);
  if (!failed.length) return { owed: [], from: {} };
  const said = heard ? event.last_assistant_message : lastText(io, repoRel(io.env?.userHome(), String(event.transcript_path), true));
  const owed = relayOwed(failed, String(said || ''));
  return { owed, from: { [heard ? 'input' : 'transcript']: 1, owed: owed.length } };
}

module.exports = { keepStart, stopCheck };
