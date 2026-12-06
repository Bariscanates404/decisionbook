// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A turn's end is blocked, never twice in a row (stop_hook_active), by a protected file the session changed that no plan records,
// a failed reading its last message did not relay (steps/store unrelayed; still owed at a repeat: stop-repeat, never stop-clean), and
// the session's work no close records (once per tree). Its row says where that message was read and what it owed (`from`).
const { globCovers } = require('../base/glob.cjs');
const { scopeOf } = require('./fold.cjs');
const { stopReason } = require('./text/gate.cjs');
const { relayLines } = require('./text/contract.cjs');

// a READY plan records its planned paths as they stand now: the frozen plan takes in what is written under it
const recordedBy = (view) => [...(view.ready ? scopeOf(view) : []), ...(view.closed ? view.closed.files : [])];

function stopVerdict({ kept, changed, moved, views, branch, again, relay: { owed: unrelayed, from } }) {
  const globs = views.filter((v) => v.branch === branch && (v.stage === 'ready' || v.stage === 'closed')).flatMap(recordedBy);
  const unrecorded = moved.filter((file) => !globs.some((glob) => globCovers(glob, file)));
  const owed = unrecorded.length ? [] : unrelayed;
  const n = { kept: kept ? 1 : 0, changed: changed.length, moved: moved.length, unrecorded: unrecorded.length, ...from };
  const code = (![...unrecorded, ...owed].length && 'stop-clean') || (again && 'stop-repeat') || (unrecorded.length ? 'stop-unrecorded' : 'stop-unrelayed');
  if (['stop-clean', 'stop-repeat'].includes(code)) return { out: { verdict: 'allow', code }, code, n };
  return { out: { verdict: 'deny', code, files: unrecorded, reason: [stopReason(code, [...unrecorded, ...owed.map((one) => one.pin)]), ...relayLines(owed)].join(' ') }, code, n };
}

/** The block of a turn ending on work of plan `id` no close records: finished, close and hand its commit; else say what is left. */
const unclosedVerdict = (id, n = {}) => ({ out: { verdict: 'deny', code: 'stop-unclosed', plan: id, reason: stopReason('stop-unclosed', [id]) }, code: 'stop-unclosed', n });

module.exports = { stopVerdict, unclosedVerdict };
