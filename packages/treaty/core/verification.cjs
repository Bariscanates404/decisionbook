// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the checks said, pure, from result metadata only. A verification record names the check that ran, the term it is for, the contract
// revision it ran against (by address, with that revision as a predecessor), the side that ran it, and pass or fail: never output, never a
// command.
// A result speaks for the ONE revision it ran against. For a consumer's pin a relied term is verified or failed only by the last result on
// the pinned revision, while that revision is the accepted one. When the pin or the provider's revision moved since, the result is stale:
// it is shown, never carried over.
const { CHECKED, PIN } = require('../contracts/codes.cjs');
const { refusalOn, recordBody, referred, termsById } = require('../contracts/helpers.cjs');
const { ofType } = require('../contracts/reading.cjs');
const { revisionMeaning } = require('./payload.cjs');
const { pinState } = require('./consumer.cjs');

/** The revision a verification ran against: the one among its predecessors, of its own contract, that has the address it names; undefined
 * when none has. */
function ranAgainst(record, standing) {
  const revisions = record.signed.predecessors.map((id) => referred(record, id, 'contract-revision', standing)).filter(Boolean);
  return revisions.find((revision) => revisionMeaning(revision).address === recordBody(record).revision);
}

/** verificationRefusal(record, standing) -> null, or why a verification record is no result of a check the contract names. */
function verificationRefusal(record, standing) {
  const { term: termId, check, consumer = null } = recordBody(record);
  const revision = ranAgainst(record, standing);
  if (!revision) return refusalOn('verification-unfounded', 'body.revision');
  const term = termsById(revision).get(termId);
  if (!term) return refusalOn('verification-unfounded', 'body.term');
  if (term.check?.name !== check.name || term.check.runsAt !== check.runsAt) return refusalOn('verification-unfounded', 'body.check');
  // a consumer-side run says whose side ran; a provider-side run is nobody's side
  return (check.runsAt === 'consumer') === (consumer !== null) ? null : refusalOn('verification-unfounded', 'body.consumer');
}

/** One relied term of a pin, read from the results that count for it (in the history's order): the state and the result it rests on, with
 * the revisions that result named. `current` is whether the pinned revision is the accepted one. */
function termChecked(term, results, pin, current) {
  const onPin = results.filter((result) => result.revision === pin.revision);
  const last = (onPin.length ? onPin : results).at(-1);
  if (!last) return { term, state: CHECKED.neverRun, result: null, revision: null, providerRevision: null, consumerRevision: null };
  const passed = last.verdict === 'pass' ? CHECKED.verified : CHECKED.failed;
  const { id, revision, providerRevision, consumerRevision = null } = last;
  return { term, state: current && onPin.length ? passed : CHECKED.stale, result: id, revision, providerRevision, consumerRevision };
}

/** verificationState(history, pin, consumer) -> { pin: pinState()'s state, terms: [{ term, state, result, revision, providerRevision,
 * consumerRevision }] }: one row per relied term of the pin, in the pin's order. `state` is verified | failed (the last result on the
 * pinned revision, while the pin is current), never-run (no result for the term at all), or stale (there are results, but the pin or the
 * provider's revision moved since: the row shows the last one). `consumer` is the party whose pin it is: a check that runs at the consumer
 * counts only when that consumer's side ran it. */
function verificationState(history, pin, consumer) {
  const pinned = pinState(history, pin);
  // an ended exception on its line does not move the pin off the accepted revision
  const current = [pinned.state, pinned.otherwise].includes(PIN.current);
  const results = ofType(history, 'verification', pin.contract).map(([id, record]) => ({ id, ...recordBody(record) }));
  const mine = results.filter((result) => (result.consumer ?? null) === null || result.consumer === consumer);
  return { pin: pinned.state,
    terms: pin.terms.map((term) => termChecked(term, mine.filter((result) => result.term === term), pin, current)) };
}

module.exports = { verificationRefusal, verificationState };
