// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A turn's end is blocked, never twice in a row (stop_hook_active), by a protected file the session changed that no plan records,
// a failed reading its last message did not relay (steps/stop unrelayed; still owed at a repeat: stop-repeat, never stop-clean), and
// the session's work no close records (once per tree). Its row says where that message was read and what it owed (`from`).
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { isBuiltFiled } = require('../contracts/planstate.cjs');
const { globCovers } = require('../base/glob.cjs');
const { verdictBy, ladder, firstHeld } = require('../contracts/verdicts.cjs');
const { scopeOf } = require('./fold.cjs');
const { stopReason } = require('./text/gate.cjs');
const { relayLines } = require('./text/contract.cjs');

// a READY plan records its planned paths as they stand now: the frozen plan takes in what is written under it
const recordedBy = (view) => [...(view.ready ? scopeOf(view) : []), ...(view.closed ? view.closed.files : [])];

// The rungs of a turn's end, the first that holds its code: nothing unrecorded and nothing owed; a repeat, which never blocks twice;
// a protected file no plan records; else a failed reading the last message did not relay.
const ENDS = ladder('stop', [
  { code: 'stop-clean', holds: (at) => !at.unrecorded.length && !at.owed.length },
  { code: 'stop-repeat', holds: (at) => at.again },
  { code: 'stop-unrecorded', holds: (at) => at.unrecorded.length > 0 },
  { code: 'stop-unrelayed', holds: () => true },
]);

/** `shas`: the commits since the session began: a plan closed on one of them records its files wherever that was (its branch
 * merged since). */
function stopVerdict({ kept, changed, moved, theirs, views, branch, shas, again, relay: { owed: unrelayed, from } }) {
  const isHere = (v) => v.branch === branch || Boolean(v.closed?.own.some(({ sha }) => shas.includes(sha)));
  const globs = views.filter((v) => isHere(v) && isBuiltFiled(v)).flatMap(recordedBy);
  const unrecorded = moved.filter((file) => !globs.some((glob) => globCovers(glob, file)));
  const owed = unrecorded.length ? [] : unrelayed;
  const counted = { kept: kept ? 1 : 0, changed: changed.length, moved: moved.length, unrecorded: unrecorded.length };
  const n = { ...counted, ...(theirs && { theirs }), ...from }; // theirs: the commits left out as a teammate's, where there were any
  const out = verdictBy('stop', firstHeld(ENDS, { unrecorded, owed, again }).code);
  if (out.verdict === 'allow') return { out, code: out.code, n };
  const reason = [stopReason(out.code, [...unrecorded, ...owed.map((one) => one.pin)]), ...relayLines(owed)].join(' ');
  return { out: { ...out, files: unrecorded, reason }, code: out.code, n };
}

/** The block of a turn ending on work of plan `id`: `stop-unclosed`, no close records it (finished, close and hand its commit; else say
 * what is left); `stop-unproven`, its method asks proof, and `named` are the commands not yet green on this tree. */
const workVerdict = (code, id, named, n) => ({ out: verdictBy('stop', code, { plan: id, reason: stopReason(code, named) }), code, n });

/** The block of a turn ending on work of plan `id` whose review step at `place` asked for a fix (`fixed`: its step, fixes and rounds):
 * fix its IMPORTANT findings and run the review again; its rounds spent, stop and ask the person. Either way it hands the sentence to
 * tell the person, so what the chat says of the review is what its record holds. */
function reviewFixVerdict(id, { place, step, fixes, rounds }, n) {
  const code = fixes < rounds ? 'stop-review-fix' : 'stop-review-person';
  // the sentence to tell the person, as the record holds it: an AI's own summary of a review is no record
  const tell = filled(fixes < rounds ? WORDS.reviewTellFix : WORDS.reviewTellPerson, { step, fixes, rounds });
  const out = verdictBy('stop', code, { plan: id, reason: `${stopReason(code, [`${id} review ${place} (${fixes} of ${rounds} rounds)`])} ${tell}` });
  return { out, code, n };
}

module.exports = { stopVerdict, workVerdict, reviewFixVerdict };
