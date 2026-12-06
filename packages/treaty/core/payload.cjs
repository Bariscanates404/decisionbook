// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a contract revision MEANS, and its address. The payload holds the contract id, the terms and the references to binding decisions,
// and nothing else:
// a name, a repository, a path, an owner, a status, a time, a signature or a verification run can change without changing what was agreed.
// Terms are a set (by id) and decision references are a set: both are written sorted, so the order they were typed in is not content.
const { hash: { address } } = require('@atlasbound/kit');
const { termMeaning, ascending } = require('../contracts/helpers.cjs');

/** revisionMeaning(revision) -> { payload, address }: the semantic payload of a contract-revision record and its `sha256:` address. */
function revisionMeaning(revision) {
  const { contract, body: { terms, decisions } } = revision.signed;
  const byId = [...terms].sort((a, b) => Number(a.id > b.id) - Number(a.id < b.id));
  const payload = { contract, decisions: ascending(decisions), terms: byId.map(termMeaning) };
  return { payload, address: address(payload) };
}

module.exports = { revisionMeaning };
