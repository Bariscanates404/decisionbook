// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Who a proposal summons, pure: the change it makes term by term, the consumers that rely on a term it changes or removes, and the
// approvers that asks for.
// A term it only adds is relied on by nobody, so under the light policy an addition summons nobody. What each consumer relies on now is its
// reliance records that no later one OF THE SAME CONSUMER names as predecessor: nobody replaces another's reliance (contracts/reading keeps
// them).
const { errors: { fail } } = require('@atlasbound/kit');
const { own, recordType, recordBody, delta, uniqueSorted, standingApprovers } = require('../contracts/helpers.cjs');
const { relianceHeads } = require('../contracts/reading.cjs');
const { providerWhere } = require('./ownership.cjs');

/** summons(history, proposalId) -> { delta: { added, changed, removed }, affected, approvers }: term ids; the consumers relying on what
 * moves; the parties that must approve, the provider first (the one the contract has where the proposal stands). The consumers are read
 * from the history as it stands now: what a proposer writes into a proposal, and what `unconsulted` is measured against. */
function summons(history, proposalId) {
  const proposal = own(history.records, proposalId);
  if (!proposal || recordType(proposal) !== 'proposal') throw fail('proposal-not-in-history');
  const { revision, replaces } = recordBody(proposal);
  const after = own(history.records, revision);
  const before = replaces ? own(history.records, replaces) : null;
  const change = delta(before, after);
  const moved = new Set([...change.changed, ...change.removed]);
  const relying = relianceHeads(history, proposal.signed.contract)
    .filter((reliance) => reliance.assumptions.some((assumed) => moved.has(assumed.term)));
  const affected = uniqueSorted(relying.map((reliance) => reliance.consumer));
  // the provider of the proposal's own place
  const provider = providerWhere(history, proposal.signed.contract, proposalId) ?? recordBody(after).provider;
  const always = standingApprovers(proposal, before, after, provider);
  return { delta: change, affected, approvers: [...always, ...affected.filter((party) => !always.includes(party))] };
}

module.exports = { summons };
