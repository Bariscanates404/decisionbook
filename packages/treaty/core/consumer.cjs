// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The consumer's side, pure. Onboarding: what a consumer assumes against what a revision promises, term by term. Pin: is what the consumer
// agreed to still what is accepted? What the history cannot answer is answered `unknown` with a code, never guessed.
const { canonical: { canonical } } = require('@atlasbound/kit');
const { PIN, STATE } = require('../contracts/codes.cjs');
const { own, recordBody, termsById, delta, reliedMoved, uniqueSorted } = require('../contracts/helpers.cjs');
const { ofType } = require('../contracts/reading.cjs');
const { pinOf } = require('../contracts/record.cjs');
const { revisionMeaning } = require('./payload.cjs');
const { proposalState } = require('./state.cjs');

/** disagreements(reliance, revision) -> [{ code, term, assumption, fields }]: the provider's term id, the consumer's assumption id, and the
 * NAMES of what differs (never the values). [] when the consumer assumes what the provider promises. */
function disagreements(reliance, revision) {
  const terms = termsById(revision);
  return recordBody(reliance).assumptions.flatMap((assumed) => {
    const term = terms.get(assumed.term);
    const row = (code, fields) => [{ code, term: assumed.term, assumption: assumed.id, fields }];
    if (!term) return row('relied-term-missing', []);
    if (term.kind !== assumed.kind) return row('relied-kind-differs', ['kind']);
    const saidAs = (says, field) => canonical(own(says, field) ?? null);
    const fields = uniqueSorted([...Object.keys(term.says), ...Object.keys(assumed.says)])
      .filter((field) => saidAs(term.says, field) !== saidAs(assumed.says, field));
    return fields.length ? row('relied-meaning-differs', fields) : [];
  });
}

/** The accepted line of a contract, oldest first: each accepted proposal (its id) with the revision it made the accepted one. Only an
 * acceptance record accepts:
 * review lets one stand only where its proposal replaces the revision accepted before it, so the line is one, in the order of the
 * acceptance records. */
const acceptedLine = (history, contract) => ofType(history, 'acceptance', contract).map(([, acceptance]) => {
  const { proposal } = recordBody(acceptance);
  return { proposal, revision: history.records[recordBody(history.records[proposal]).revision] };
});

/** The acceptances on a stretch of the line that rest on an override a record has ended, each with the parties whose approval is now
 * needed. */
const endedExceptions = (history, line) => line.map(({ proposal }) => proposalState(history, proposal))
  .filter(({ state }) => state === STATE.exceptionEnded).map(({ proposal, approvalNeeded }) => ({ proposal, approvalNeeded }));

/** pinState(history, pin) -> { state: current | drifted | withdrawn, changed }, { state: exception-ended, otherwise: current | drifted,
 * changed, exceptionEnded } or { state: unknown, code }. Of `pin` (shapes Pin) it reads the contract id, the ADDRESS of the revision
 * payload the consumer accepted (revisionMeaning) and the term ids it relies on. `changed` lists the relied terms that were changed or
 * removed since; drifted with nothing changed means the contract moved but nothing this consumer relies on did. exception-ended: an
 * acceptance on the line from the pinned revision to the accepted one rests on an override that a record has ended; `exceptionEnded`
 * names each such proposal with the parties whose approval is needed, `otherwise` where the pin stands apart from that. */
function pinState(history, pin) {
  const line = acceptedLine(history, pinOf(pin).contract);
  if (!line.length) return { state: PIN.unknown, code: 'history-missing' };
  const at = line.findIndex(({ revision }) => revisionMeaning(revision).address === pin.revision);
  if (at < 0) return { state: PIN.unknown, code: 'pin-not-in-history' };
  const pinned = line[at].revision;
  const head = line.at(-1).revision;
  if (recordBody(head).status === 'withdrawn') return { state: PIN.withdrawn, changed: [] };
  const moved = revisionMeaning(head).address !== pin.revision;
  const stands = { state: moved ? PIN.drifted : PIN.current, changed: reliedMoved(pin.terms, delta(pinned, head)) };
  const exceptionEnded = endedExceptions(history, line.slice(at));
  return exceptionEnded.length ? { state: PIN.exceptionEnded, otherwise: stands.state, changed: stands.changed, exceptionEnded } : stands;
}

module.exports = { disagreements, pinState };
