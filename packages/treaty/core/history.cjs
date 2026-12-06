// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A record against its history, pure. The history is an ORDERED list: the transport gives the order (on git, the accepted branch's), and
// that order is the only "before" and "after" a rule knows. A record's own time is data for people and is never compared. reviewRecords()
// walks the list once and judges each record
// AT ITS PLACE, against the records that stand before it: so what stood yesterday stands tomorrow, whatever is appended. Nothing is ever
// deleted: a withdrawal and an expiry are one more record.
const { own, ascending, recordType, recordBody, refusalOn, referred, standingApprovers, statedEnd, speaksFor, liveDelegations } = require('../contracts/helpers.cjs');
const { acceptedRevisions, kindsBefore } = require('../contracts/reading.cjs');
const { standingAlone, trustOf, recordId } = require('../contracts/record.cjs');
const { STATE } = require('../contracts/codes.cjs');
const { revisionMeaning } = require('./payload.cjs');
const { proposalState } = require('./state.cjs');
const { seatsAtStart, membershipRefusal, seatsAfter } = require('./membership.cjs');
const { verificationRefusal } = require('./verification.cjs');
const { providerNow, renamesProvider, ownershipRefusal, providersAfter, delegationsAfterOwnership, delegationsAfterExpiry } = require('./ownership.cjs');

const ANSWERS = ['approval', 'rejection', 'abstention'];
const STATES_AN_END = ['proposal', 'approval', 'ownership'];
const NO_ENVELOPE = ['record', 'Record', 'Signed']; // a refusal on one of these: there is no signed part to take an id from

/** Who may say that an end is reached: the escalation role, any end; a proposer, a proposal's deadline (the seat with a clock is often a
 * service seat); an owner of the party an ownership record speaks for, the end of what that party lent or offered. */
function mayEnd({ author, policy }, ended) {
  if (policy.escalation.includes(author)) return true;
  if (recordType(ended) === 'proposal') return policy.proposers.includes(author);
  return recordType(ended) === 'ownership' && (own(policy.owners, recordBody(ended).party) || []).includes(author);
}

/** Who may accept: whoever speaks for the provider (an owner, or a delegate lent the acceptance); the escalation role too when the approval
 * rests on an override (the provider's owner may be the one overridden). */
const mayAccept = (signed, provider, exception, lent) => speaksFor(signed, provider, lent)
  || (exception && signed.policy.escalation.includes(signed.author));

// What each type stands on beyond its predecessors. A rule answers null or a refusal; `standing` holds the records that stand BEFORE this
// one, by id, and `history` is the history up to this place, with what the walk carried there (the membership, each contract's provider,
// the live delegations).
const STANDS_ON = {
  'contract-revision': (record, standing, history) => {
    // a term id keeps the kind the revisions this one descends from gave it (through its predecessors: a stranger's revision says nothing
    // about it)
    const kindOf = kindsBefore(history, record);
    if (recordBody(record).terms.some((term) => kindOf.has(term.id) && kindOf.get(term.id) !== term.kind)) return refusalOn('term-kind-reused', 'body.terms');
    if (renamesProvider(record, history)) return refusalOn('provider-not-transferred', 'body.provider');
    const anchored = record.signed.predecessors.some((id) => referred(record, id, 'contract-revision', standing));
    return recordBody(record).status === 'withdrawn' && !anchored ? refusalOn('withdrawal-unanchored', 'predecessors') : null;
  },
  proposal: (record, standing, history) => {
    const { revision, replaces, approvers } = recordBody(record);
    const after = referred(record, revision, 'contract-revision', standing);
    const before = replaces ? referred(record, replaces, 'contract-revision', standing) : null;
    if (!after) return refusalOn('reference-missing', 'body.revision');
    if (before === undefined) return refusalOn('reference-missing', 'body.replaces');
    // a proposal cannot write the provider owner out: its own list of approvers holds the ones every change needs. The provider is the one
    // this place has; a contract nothing was accepted of has none yet, and its first revision names the party whose owner must accept it
    const provider = providerNow(history, record.signed.contract) ?? recordBody(after).provider;
    return standingApprovers(record, before, after, provider).every((party) => approvers.includes(party)) ? null : refusalOn('proposal-understates', 'body.approvers');
  },
  answer: (record, standing) => (referred(record, recordBody(record).proposal, 'proposal', standing) ? null : refusalOn('reference-missing', 'body.proposal')),
  acceptance: (record, standing, history) => {
    const { proposal: proposalId, revision, approvals } = recordBody(record);
    const { contract } = record.signed;
    const proposal = referred(record, proposalId, 'proposal', standing);
    if (!proposal) return refusalOn('reference-missing', 'body.proposal');
    const { revision: proposed, replaces = null } = recordBody(proposal);
    // HERE, at this record's place: the proposal is approved, and it replaces the revision that is the accepted one (none, for a first)
    const state = proposalState(history, proposalId);
    const head = acceptedRevisions(history, contract).at(-1) ?? null;
    if (state.state !== STATE.approved || replaces !== head) return refusalOn('acceptance-unfounded', 'body.proposal');
    if (revisionMeaning(standing[proposed]).address !== revision) return refusalOn('acceptance-unfounded', 'body.revision');
    if (ascending(approvals).join() !== state.restsOn.join()) return refusalOn('acceptance-unfounded', 'body.approvals');
    const provider = providerNow(history, contract) ?? recordBody(standing[proposed]).provider;
    return mayAccept(record.signed, provider, state.exception, liveDelegations(history, contract)) ? null : refusalOn('role-missing', 'author');
  },
  expiry: (record, standing) => {
    const ended = STATES_AN_END.map((type) => referred(record, recordBody(record).ends, type, standing)).find(Boolean);
    if (!ended || statedEnd(ended) === null) return refusalOn('expiry-nothing-to-end', 'body.ends');
    return mayEnd(record.signed, ended) ? null : refusalOn('role-missing', 'author');
  },
  membership: (record, standing, history) => membershipRefusal(record, history.seats),
  ownership: (record, standing, history) => ownershipRefusal(record, history),
  verification: verificationRefusal,
};

// What a record that stands changes for the records AFTER it. The walk carries it forward, so no record is ever judged against what came
// after it.
const CARRIES_ON = {
  membership: (history, record) => ({ seats: seatsAfter(history.seats, record) }),
  acceptance: (history, record, id) => ({ providers: providersAfter(history, record, id) }),
  ownership: (history, record,
    id) => ({ providers: providersAfter(history, record, id), delegations: delegationsAfterOwnership(history, record, id) }),
  expiry: (history, record) => ({ delegations: delegationsAfterExpiry(history, record) }),
};

/** A record at its place: null, or why it does not stand on the records before it. */
function atItsPlace(record, history) {
  if (!record.signed.predecessors.every((id) => own(history.records, id))) return refusalOn('predecessor-missing', 'predecessors');
  const rule = own(STANDS_ON, ANSWERS.includes(recordType(record)) ? 'answer' : recordType(record));
  return rule ? rule(record, history.records, history) : null;
}

/** reviewRecords(records, trust) -> the history: { order: [id], records: { id: record }, refused: [{ index, record, code, field }], seats,
 * providers, delegations }.
 * `records` is the accepted history IN ITS ORDER. `order` lists the ids of the ones that stand, in that order, and `records` holds them by
 * id; `refused` names each other one by its id (null when it has no envelope to take an id from) and its place in the input. A record given
 * twice is one record, at its first place.
 * What the walk carried to the end, each a fact about NOW: `seats` { id: { kind, keys, retired } }, the keys that speak for each seat and
 * the ones that did once; `providers` { contract: [{ party, since }] }, each contract's line of providers with the record that made each;
 * `delegations` { contract: [{ record, party, to, scope }] }, the delegations that are live. */
function reviewRecords(records, trust) {
  trustOf(trust);
  const history = { order: [], records: {}, refused: [], seats: seatsAtStart(trust), providers: {}, delegations: {} };
  records.forEach((record, index) => {
    const alone = standingAlone(record, trust, history);
    const id = alone && NO_ENVELOPE.includes(alone.field.split('.')[0]) ? null : recordId(record);
    if (id && own(history.records, id)) return;
    const bad = alone || atItsPlace(record, history);
    if (bad) history.refused.push({ index, record: id, ...bad });
    else {
      history.order.push(id);
      history.records[id] = record;
      Object.assign(history, own(CARRIES_ON, recordType(record))?.(history, record, id));
    }
  });
  return history;
}

module.exports = { reviewRecords };
