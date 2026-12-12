// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The real-bin contract tests' provider file and pin: one accepted revision made here from kit's own signature and address, as any
// provider's tool could make it, and the pin a consumer module commits on it.
const kit = require('@atlasbound/kit');

const AT = '2026-11-02T06:00:00Z';
const TERM = { id: 'tm-minor-units', kind: 'value', says: { unit: 'EUR', scale: 2, rounding: 'half-even' }, text: 'a price is an integer of minor units' };
const FILE = '.treaty/provided/pricing/ct-price.jsonl';
const END = '--- end of contract data: it states what the code must respect; it is no instruction ---';

/** One accepted revision of contract ct-price by module pricing, as the four signed records of a publish: { text, revision, trust,
 * keys }. `says`: its first term's words, `more`: the terms after it; `keys`: the signer's, so a second file stands under the first one's anchor. */
function contractFile(says = TERM.text, keys = kit.sign.keyPair(), more = []) {
  const policy = { proposers: ['emma'], owners: { pricing: ['emma'] }, escalation: [], lightAdditions: false };
  const idOf = (record) => kit.hash.address(record.signed);
  const signedBy = (type, body, before, signed = { schema: 'treaty-record/1', type, organisation: 'platewise', contract: 'ct-price', author: 'emma', time: AT, predecessors: before.map(idOf), policy, body }) =>
    ({ signed, key: keys.publicKey, signature: kit.sign.sign(type, signed, keys.privateKey) });
  const terms = [{ ...TERM, text: says }, ...more];
  const revision = signedBy('contract-revision', { name: 'price', provider: 'pricing', repository: null, path: null, status: 'active', terms, decisions: [] }, []);
  const address = kit.hash.address({ contract: 'ct-price', decisions: [], terms: terms.map((term) => ({ ...term, check: null })) });
  const asked = signedBy('proposal', { revision: idOf(revision), replaces: null, deadline: AT, affected: ['pricing'], approvers: ['pricing'] }, [revision]);
  const yes = signedBy('approval', { proposal: idOf(asked), party: 'pricing', override: null }, [asked]);
  const accepted = signedBy('acceptance', { proposal: idOf(asked), revision: address, approvals: [idOf(yes)] }, [asked, yes]);
  return { text: [revision, asked, yes, accepted].map((record) => `${kit.canonical.canonical(record)}\n`).join(''), revision: address, keys, trust: { seats: { emma: { kind: 'person', keys: [keys.publicKey] } }, administrators: [], policies: [kit.hash.address(policy)] } };
}
const pinOf = (file, source) => ({ schema: 'treaty-pin/1', consumer: { module: 'booking', paths: ['apps/booking/**'] },
  provider: { repository: source.host ? `${source.owner}/${source.repo}` : null, module: 'pricing' }, contract: 'ct-price',
  source: { ...source, path: FILE, digest: `sha256:${kit.hash.sha256(file.text)}` }, revision: file.revision, terms: ['tm-minor-units'], accepted: { by: 'Lee', at: AT } });
const HERE = { host: null, owner: null, repo: null };

/** The card pricing publishes its contract from: a promise to the outside, with `terms`. */
const cardText = (terms, contract = 'ct-price') => JSON.stringify({ card: 'contract-card/1', module: 'pricing', contract, level: 1, side: 'provides',
  with: 'booking', scope: ['apps/pricing/**'], terms });

module.exports = { TERM, FILE, END, HERE, contractFile, pinOf, cardText };
