// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contract tests' world: a provider module's contract file as signed records made here (keys in memory only), the pin a consumer
// module commits on one version of it, and a book world whose git holds chosen commits and whose host hands chosen files.
const kit = require('@atlasbound/kit');
const treaty = require('@atlasbound/treaty');
const { bookWorld } = require('./world.cjs');

const HOST = 'git.platewise.invalid';
const AT = '2026-11-02T06:00:00Z';
const commitOf = (digit) => String(digit).repeat(40);
const TERMS = {
  minor: { id: 'tm-minor-units', kind: 'value', says: { unit: 'EUR', scale: 2, rounding: 'half-even' }, text: 'a price is an integer of minor units' },
  writer: { id: 'tm-writer', kind: 'writers', says: { writer: 'provider' }, text: 'only pricing writes a price' },
  retry: { id: 'tm-retry', kind: 'update', says: { omitted: 'keeps' }, text: 'a webhook is sent again up to 5 times and a repeat keeps what the first wrote' },
};

/** A module's contract card with one event term, unless `change` says otherwise. */
const contractCardOf = (change = {}) => ({ card: treaty.SCHEMA.card, module: 'payments', contract: 'payment-completed', level: 3, side: 'provides',
  with: 'warehouse, notifications', scope: ['src/payments/**'], terms: [{ id: 'event.payment-completed', kind: 'event',
    says: { name: 'payment.completed', publisher: 'payments', fields: [{ name: 'orderId', type: 'string', required: true }] },
    text: 'Warehouse reserves stock from this event.' }], ...change });

/** A provider module's contract file: each `revise(terms)` appends a revision, its proposal, the owner's approval and the acceptance,
 * and answers the file as it then is: { bytes, digest, revision, terms }. `trust`: the anchor a consumer types for it. */
function providerOf(module = 'pricing', contract = 'ct-price', seat = 'emma') {
  const keys = kit.sign.keyPair();
  const policy = { proposers: [seat], owners: { [module]: [seat] }, escalation: [], lightAdditions: false };
  const trust = { seats: { [seat]: { kind: 'person', keys: [keys.publicKey] } }, administrators: [], policies: [kit.hash.address(policy)] };
  const sealed = (type, body, before) => treaty.seal({ schema: treaty.SCHEMA.record, type, organisation: 'platewise', contract, author: seat,
    time: AT, predecessors: before.map(treaty.recordId), policy, body }, keys);
  const records = [];
  let head = null;
  function revise(terms, status = 'active') {
    const revision = sealed('contract-revision', { name: contract, provider: module, repository: null, path: null, status, terms, decisions: [] }, head ? [head] : []);
    const asked = sealed('proposal', { revision: treaty.recordId(revision), replaces: head ? treaty.recordId(head) : null, deadline: AT, affected: [module],
      approvers: [module] }, head ? [revision, head] : [revision]);
    const yes = sealed('approval', { proposal: treaty.recordId(asked), party: module, override: null }, [asked]);
    records.push(revision, asked, yes, sealed('acceptance', { proposal: treaty.recordId(asked), revision: treaty.revisionMeaning(revision).address,
      approvals: [treaty.recordId(yes)] }, [asked, yes]));
    head = revision;
    const bytes = Buffer.from(records.map((record) => `${kit.canonical.canonical(record)}\n`).join(''), 'utf8');
    return { bytes, digest: `sha256:${kit.hash.sha256(bytes)}`, revision: treaty.revisionMeaning(revision).address, terms };
  }
  return { module, contract, trust, revise, path: `${treaty.LAYOUT.provided}/${module}/${contract}.jsonl` };
}

/** The pin of module `consumer` on `version` of `provider`'s file at `commit`: on the host, or (`here`) in the consumer's own repository. */
const pinnedAt = (provider, version, { commit = commitOf(1), here = false, consumer = 'booking', paths = [`apps/${consumer}/**`],
  terms = version.terms.map((term) => term.id), path = provider.path } = {}) => ({ schema: treaty.SCHEMA.pin, consumer: { module: consumer, paths },
  provider: { repository: here ? null : 'platewise/platewise-core', module: provider.module }, contract: provider.contract,
  source: { host: here ? null : HOST, owner: here ? null : 'platewise', repo: here ? null : 'platewise-core', commit, path, digest: version.digest },
  revision: version.revision, terms, accepted: { by: 'Amy', at: AT } });

/** The copy DecisionBook Team hands a consumer's machine of `version` of `provider`'s file at `commit` on the host: its bytes and the
 * signers and policies its provider's anchor names (`signers`: other ones). */
const relayedOf = (provider, version, { commit = commitOf(1), signers = null } = {}) => ({ contract: provider.contract,
  source: { host: HOST, owner: 'platewise', repo: 'platewise-core', commit, path: provider.path, digest: version.digest }, revision: version.revision,
  signers: signers ?? Object.entries(provider.trust.seats).map(([seat, { kind, keys: [key] }]) => ({ seat, kind, key })),
  policies: provider.trust.policies, file: version.bytes.toString('base64') });

/** A book world with `pins` ({ name: pin }) and the trust anchor committed, `objects` ({ commit: { path: bytes } }) in the clone's git and
 * `hosted` ({ 'commit:path': the host port's answer }); `asked` lists what the host port was asked. */
function pinnedWorld({ pins = {}, trust = null, objects = {}, hosted = {}, files = {}, ...rest } = {}) {
  const asked = [];
  const io = bookWorld({ ...rest, files: { ...files, ...(trust ? { [treaty.LAYOUT.trust]: JSON.stringify(trust) } : {}),
    ...Object.fromEntries(Object.entries(pins).map(([name, pin]) => [`${treaty.LAYOUT.pins}/${name}.json`, typeof pin === 'string' ? pin : JSON.stringify(pin)])) } });
  io.git.fileAt = async (commit, path) => {
    if (!Object.hasOwn(objects, commit)) return { missing: 'commit' };
    return Object.hasOwn(objects[commit], path) ? { bytes: objects[commit][path] } : { missing: 'file' };
  };
  io.tracker.file = async (source) => {
    asked.push(`${source.host} ${source.owner}/${source.repo} ${source.commit}:${source.path}`);
    return hosted[`${source.commit}:${source.path}`] ?? { unread: 'unreachable' };
  };
  return Object.assign(io, { asked });
}

module.exports = { HOST, TERMS, commitOf, providerOf, pinnedAt, relayedOf, pinnedWorld, contractCardOf };
