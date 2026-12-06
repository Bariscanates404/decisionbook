// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The state of a proposal, a pure function of the history (the records that stand, in their order): pending, approved, rejected, expired,
// superseded, accepted, exception-ended. No clock and no time is read: a deadline and an override's `expires` are what people were told;
// each is reached when an `expiry` record says so.
//   - Acceptance is final: from its `acceptance` record on a proposal is accepted. A later no is returned as dissent after acceptance and
// changes nothing.
//   - An acceptance that rests on an override is exception-ended once a record ends that override, until the parties it covered have
// approved: the accepted
//     line is not undone, and the answer names whose approval is needed.
//   - Silence never approves: every party the proposal names must have said yes, or be covered by a live override.
//   - An answer binds to ONE proposal by its id (the address of its signed part): a changed proposal has another id, and no answer of the
// old one counts.
//   - Dissent beats assent: a needed party that said no has said no, whatever else it said and wherever in the history.
//   - An override is an approval by the escalation role: it covers the parties it names until a record ends it, and is reported as an
// exception.
//   - Competing proposals (the same `replaces`) all stay visible and may all be approved; the one a person accepts supersedes the others,
// for good.
const { errors: { fail } } = require('@atlasbound/kit');
const { STATE } = require('../contracts/codes.cjs');
const { own, ascending, recordType, recordBody } = require('../contracts/helpers.cjs');
const { placeInOrder, answersTo, acceptanceOf, rivalsOf, hasEnded } = require('../contracts/reading.cjs');
const { summons } = require('./summons.cjs');

/** Everything said to one proposal, in the history's order: approvals, rejections and abstentions as { record, party, author }, overrides
 * as
 * { record, by, why, covers, expires, ended }: `expires` is the end people were told, `ended` is whether a record has ended it. */
function everythingSaidTo(history, proposalId) {
  const row = ([id, record]) => ({ record: id, party: recordBody(record).party, author: record.signed.author });
  const approvals = answersTo(history, proposalId, 'approval');
  const overrides = approvals.filter(([, record]) => recordBody(record).override);
  return {
    approvals: approvals.filter(([, record]) => !recordBody(record).override).map(row),
    rejections: answersTo(history, proposalId, 'rejection').map(row),
    abstentions: answersTo(history, proposalId, 'abstention').map(row),
    exceptions: overrides.map(
      ([id, record]) => ({ record: id, by: record.signed.author, ...recordBody(record).override, ended: hasEnded(history, id) })),
  };
}

/** One proposal read by itself, its competitors aside: the parties it needs, what each said, and its verdict: approved, rejected or
 * waiting. */
function readAlone(history, proposalId) {
  const said = everythingSaidTo(history, proposalId);
  const needs = recordBody(history.records[proposalId]).approvers;
  const covered = new Set(said.exceptions.filter((exception) => !exception.ended).flatMap((exception) => exception.covers));
  const by = (rows, party) => rows.some((row) => row.party === party);
  const approved = needs.filter((party) => by(said.approvals, party) && !by(said.rejections, party));
  const dissenting = needs.filter((party) => by(said.rejections, party) && !covered.has(party));
  const waitingOn = needs.filter((party) => !approved.includes(party) && !by(said.rejections, party) && !covered.has(party));
  const verdict = dissenting.length ? STATE.rejected : waitingOn.length ? STATE.pending : STATE.approved;
  // what an approval rests on: every yes of a needed party and every live override, by record id
  const restsOn = ascending(
    [...said.approvals.filter((row) => needs.includes(row.party)), ...said.exceptions.filter((exception) => !exception.ended)].map(
    (row) => row.record));
  return { verdict, needs, approved, waitingOn, restsOn, ...said, exception: verdict === STATE.approved && approved.length < needs.length };
}

/** What an acceptance record made final: its id, the approvals it rests on as IT named them, whether one of them is an override, every no
 * placed after it, and `approvalNeeded`: once a record has ended an override it rests on, the needed parties that override covered who
 * have not approved since (a no keeps a party on the list) and whom no live override covers. Their approval is what the exception stood in
 * for. */
function madeFinal(history, [id, acceptance], mine) {
  const restsOn = ascending(recordBody(acceptance).approvals);
  const after = (row) => placeInOrder(history, row.record) > placeInOrder(history, id);
  const rested = mine.exceptions.filter((exception) => restsOn.includes(exception.record));
  const uncovered = rested.filter((exception) => exception.ended).flatMap((exception) => exception.covers);
  const stillCovered = mine.exceptions.filter((exception) => !exception.ended).flatMap((exception) => exception.covers);
  const approvalNeeded = mine.needs.filter((party) => uncovered.includes(party) && !mine.approved.includes(party)
    && !stillCovered.includes(party));
  return { acceptance: id, restsOn, exception: rested.length > 0, dissentAfter: mine.rejections.filter(after), approvalNeeded };
}

const NOT_ACCEPTED = Object.freeze({ acceptance: null, dissentAfter: [], approvalNeeded: [] });

/** The one word for a proposal. An acceptance is final, for the proposal and against its competitors: nothing said after it is read before
 * it. What a record can still do to it is end the override it rests on: then it is neither kept as if nothing happened nor undone, it is
 * exception-ended until the approval that override stood in for is there. Without an acceptance: superseded by an accepted rival, else what
 * the proposal says by itself (`alone`). */
function stateWord({ acceptance, approvalNeeded }, acceptedRivals, alone) {
  if (acceptance) return approvalNeeded.length ? STATE.exceptionEnded : STATE.accepted;
  return acceptedRivals.length ? STATE.superseded : alone;
}

/** proposalState(history, proposalId) -> { proposal, state, needs, approved, waitingOn, restsOn, approvals, rejections, abstentions,
 * exceptions, exception, acceptance, dissentAfter, approvalNeeded, competing, supersededBy, unconsulted, escalate }. `history` is
 * reviewRecords()'s answer. Throws proposal-not-in-history. */
function proposalState(history, proposalId) {
  const proposal = own(history.records, proposalId);
  if (!proposal || recordType(proposal) !== 'proposal') throw fail('proposal-not-in-history');
  const { approvers } = recordBody(proposal);
  const competing = rivalsOf(history, proposalId);
  const { verdict, ...mine } = readAlone(history, proposalId);
  const accepted = acceptanceOf(history, proposalId);
  const acceptedRivals = competing.filter((id) => acceptanceOf(history, id));
  // silence at a deadline that a record says is reached is an expiry that goes to the escalation role, never an approval
  const waits = hasEnded(history, proposalId) ? STATE.expired : STATE.pending;
  const final = accepted ? madeFinal(history, accepted, mine) : NOT_ACCEPTED;
  const state = stateWord(final, acceptedRivals, verdict === STATE.pending ? waits : verdict);
  return {
    proposal: proposalId, state, ...mine, ...final, competing,
    supersededBy: acceptedRivals,
    // rely on what moves, and the proposal did not name them
    unconsulted: summons(history, proposalId).approvers.filter((party) => !approvers.includes(party)),
    escalate: state === STATE.expired ? { role: 'escalation', seats: proposal.signed.policy.escalation } : null,
  };
}

module.exports = { proposalState };
