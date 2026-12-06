// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Who provides a contract, and who may answer for a party, pure. Neither is taken from what a writer put into a revision: both are what the
// records BEFORE a place say, carried there by the walk of the history.
//   - A contract has a provider from its first acceptance on: the party the accepted first revision names. From then on the role moves ONLY
// by a transfer (the
//     provider's owner or the escalation role hands it over) that the receiving party's owner takes with a receipt: two records. A change
// holds for the records
//     after it. An offer is open until the provider changes or a record ends it, so it is taken at most once.
//   - A revision names the provider its place has. So no proposer renames it, and the party whose owner must approve the next change is
// never a writer's word.
//   - A delegation lends a party's voice to one seat, for the record types its scope names, from its place until an expiry record names it.
const { refusalOn, recordType, recordBody, referred, providerLine, liveDelegations } = require('../contracts/helpers.cjs');
const { placeInOrder, hasEnded } = require('../contracts/reading.cjs');

/** The provider of a contract where the history ends; undefined before its first acceptance. */
const providerNow = (history, contract) => providerLine(history, contract).at(-1)?.party;

/** The provider of a contract where the standing record `id` stands: the last change before that place; undefined when there is none. */
function providerWhere(history, contract, id) {
  const place = placeInOrder(history, id);
  return providerLine(history, contract).filter((change) => placeInOrder(history, change.since) < place).at(-1)?.party;
}

/** Does a revision name another provider than its place has? The contract's, once it has one; before that, the one the revisions it
 * replaces name. */
function renamesProvider(revision, history) {
  const { provider } = recordBody(revision);
  const has = providerNow(history, revision.signed.contract);
  if (has) return provider !== has;
  const replaced = revision.signed.predecessors.map((id) => referred(revision, id, 'contract-revision', history.records)).filter(Boolean);
  return replaced.some((before) => recordBody(before).provider !== provider);
}

/** Is the standing transfer `offer` (an id) still on offer here? No provider change stands after it, and no expiry record names it. (A
 * transfer stands only in a contract that has a provider, so the line is never empty here.) */
function stillOffered(history, contract, offer) {
  const lastChange = providerLine(history, contract).at(-1).since;
  return placeInOrder(history, offer) > placeInOrder(history, lastChange) && !hasEnded(history, offer);
}

/** Is `id` a transfer of the record's own contract that stands before it? */
function namesTransfer(record, id, history) {
  const named = referred(record, id, 'ownership', history.records);
  return Boolean(named) && recordBody(named).kind === 'transfer';
}

// An ownership record at its place, by kind: null, or why it does not follow from the records before it.
const FOLLOWS = {
  transfer: (record, history) => {
    const { party, from, to } = recordBody(record);
    if (party !== providerNow(history, record.signed.contract)) return refusalOn('transfer-unfounded', 'body.party');
    if (from !== party) return refusalOn('transfer-unfounded', 'body.from');
    return to === party ? refusalOn('transfer-unfounded', 'body.to') : null;
  },
  receipt: (record, history) => {
    const offers = record.signed.predecessors.filter((id) => namesTransfer(record, id, history));
    if (offers.length !== 1) return refusalOn('transfer-unfounded', 'predecessors');
    const { party, from, to } = recordBody(record);
    const offered = recordBody(history.records[offers[0]]);
    if (party !== offered.to || to !== offered.to || from !== offered.from) return refusalOn('transfer-unfounded', 'body.party');
    return stillOffered(history, record.signed.contract, offers[0]) ? null : refusalOn('transfer-unfounded', 'predecessors');
  },
  delegation: () => null, // who may lend is a role (contracts/record); a delegation needs nothing of the records before it
};

/** ownershipRefusal(record, history) -> null, or why an ownership record does not follow from the records before it. */
const ownershipRefusal = (record, history) => FOLLOWS[recordBody(record).kind](record, history);

/** The party a record that stands makes the provider of its contract, or null. A receipt: the party it speaks for. An acceptance: the party
 * the accepted revision names, when it is the contract's FIRST acceptance. An offer alone, a later acceptance and a delegation make nobody
 * the provider. */
function madeProvider(history, record) {
  const body = recordBody(record);
  if (recordType(record) === 'ownership') return body.kind === 'receipt' ? body.to : null;
  if (providerLine(history, record.signed.contract).length) return null;
  return recordBody(history.records[recordBody(history.records[body.proposal]).revision]).provider;
}

/** The provider lines after an acceptance or an ownership record that stands (`id` is its id): its contract's line grows by the provider it
 * made, if any. */
function providersAfter(history, record, id) {
  const { contract } = record.signed;
  const party = madeProvider(history, record);
  return party ? { ...history.providers, [contract]: [...providerLine(history, contract), { party, since: id }] } : history.providers;
}

/** The live delegations after an ownership record that stands: a delegation is live from its own place on. */
function delegationsAfterOwnership(history, record, id) {
  const { kind, party, to, scope } = recordBody(record);
  const { contract } = record.signed;
  return kind === 'delegation' ? { ...history.delegations, [contract]: [...liveDelegations(history, contract), { record: id, party, to, scope }] } : history.delegations;
}

/** The live delegations after an expiry record that stands: the one it names, if it names one, is live no more. */
function delegationsAfterExpiry(history, record) {
  const { contract } = record.signed;
  const lent = liveDelegations(history, contract);
  const left = lent.filter((row) => row.record !== recordBody(record).ends);
  return left.length === lent.length ? history.delegations : { ...history.delegations, [contract]: left };
}

module.exports = { providerNow, providerWhere, renamesProvider, ownershipRefusal, providersAfter, delegationsAfterOwnership,
  delegationsAfterExpiry };
