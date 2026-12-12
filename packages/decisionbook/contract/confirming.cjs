// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The person's side of a bound test in the package's own world: their confirmation, signed with this device's key.
const treaty = require('@atlasbound/treaty');
const { verbs } = require('@atlasbound/decisionbook');

const typedSecret = async () => 'correct horse battery staple'; // what the person types at the cli's hidden question, every time

/** The person's confirmation in their own terminal (`contract confirm`, by: person): this device's key made and trusted as their seat
 * once, the trust list committed as it is (a key the work adds signs nothing), then every binding answered yes (`answer`: false, no). */
async function personConfirms(io, whose, term, { all = false, answer = true } = {}) {
  const { out } = await verbs.contractKey(io, { rest: [], flags: { seat: 'amy' }, secret: typedSecret });
  await verbs.contractTrust(io, { rest: [], flags: { seat: 'amy', key: out.publicKey } });
  const [committed, before] = [io.fs.readText(treaty.LAYOUT.trust), io.git.fileAt];
  io.git.fileAt = async (commit, path) => (path === treaty.LAYOUT.trust ? { bytes: committed } : before(commit, path));
  return verbs.contractConfirm(io, { rest: [whose, term], flags: { all }, ask: async () => answer, secret: typedSecret });
}

/** The state `contract check` gives the first term of the first card. */
const termStateOf = async (io) => (await verbs.contractCheck(io, { rest: [] })).out.cards[0].terms[0].state;

module.exports = { typedSecret, personConfirms, termStateOf };
