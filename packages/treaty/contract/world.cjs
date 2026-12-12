// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The world every treaty contract test stands in: seven seats with real Ed25519 keys (in memory only, never written), one policy, the trust anchor that vouches for
// it and names who administers membership, and one maker per record type. Ids are opaque on purpose; the names behind them are only this file's.
const { sign: { keyPair }, hash } = require('@atlasbound/kit');
const treaty = require('@atlasbound/treaty');

const ORG = 'org-5d1c';
const CONTRACT = 'ct-8a41';
const PARTY = { provider: 'pt-2e90', shop: 'pt-6b17', depot: 'pt-c3f8' };
// Times are what people read in a record. No rule compares one: a test that passes with these three swapped is the point.
const T0 = '2026-11-11T09:00:00Z';
const DEADLINE = '2026-11-18T09:00:00Z';
const AFTER = '2026-11-19T09:00:00Z';
const SEATS = ['ada', 'ben', 'cem', 'eve', 'bot', 'mal', 'ida']; // provider owner, shop owner, depot owner, escalation owner, a service seat, a seat with no role, the membership administrator

const TERMS = {
  price: { id: 'tm-price', kind: 'value', says: { unit: 'EUR', scale: 2, rounding: 'half-even' }, text: 'an offer price is an integer of minor units', check: null },
  writer: { id: 'tm-writer', kind: 'writers', says: { writer: 'consumer' }, text: 'a partner writes its own offer, never the main catalogue', check: null },
  omitted: { id: 'tm-omit', kind: 'update', says: { omitted: 'keeps' }, text: 'a field that is not sent keeps its value', check: { name: 'omitted-keeps', runsAt: 'provider' } },
};
const termWith = (term, change) => ({ ...term, ...change });
/** A consumer module's pin on a revision (the record, or its address) of the contract, relying on `terms`: its file on a host, unless `change` says otherwise. */
const pinOn = (revision, terms, change = {}) => ({ schema: treaty.SCHEMA.pin, consumer: { module: 'booking', paths: ['apps/booking/**'] },
  provider: { repository: 'shop/core', module: 'offers' }, contract: CONTRACT,
  source: { host: 'git.shop.invalid', owner: 'shop', repo: 'core', commit: 'c0ffee'.padEnd(40, '0'), path: `${treaty.LAYOUT.provided}/offers/${CONTRACT}.jsonl`, digest: `sha256:${'0'.repeat(64)}` },
  revision: typeof revision === 'string' ? revision : treaty.revisionMeaning(revision).address, terms, accepted: { by: 'Ben Okoro', at: T0 }, ...change });

function treatyWorld({ lightAdditions = false } = {}) {
  const keys = Object.fromEntries(SEATS.map((seat) => [seat, keyPair()]));
  const policy = { proposers: ['ada', 'ben', 'bot'], owners: { [PARTY.provider]: ['ada'], [PARTY.shop]: ['ben'], [PARTY.depot]: ['cem'] }, escalation: ['eve'], lightAdditions };
  const seats = Object.fromEntries(SEATS.map((seat) => [seat, { kind: seat === 'bot' ? 'service' : 'person', keys: [keys[seat].publicKey] }]));
  const trust = { seats, administrators: ['ida'], policies: [hash.address(policy)] };
  const id = treaty.recordId;
  const ids = (records) => records.filter(Boolean).map(id);

  /** Any record: `signer` is whose key signs it (the author's unless a test says otherwise), `pair` a key pair that is no seat's first one. */
  const record = (type, author, body, { predecessors = [], time = T0, contract = CONTRACT, policy: carried = policy, signer = author, pair = keys[signer] } = {}) =>
    treaty.seal({ schema: treaty.SCHEMA.record, type, organisation: ORG, contract, author, time, predecessors, policy: carried, body }, pair);
  /** "Seat `seat` gains | retires the key of `pair`", said by the membership administrator unless a test says otherwise. */
  const membership = (change, seat, pair, { author = 'ida', kind = 'person', ...rest } = {}) => record('membership', author, { change, seat, kind, key: pair.publicKey }, rest);
  const revision = (terms, { author = 'ada', replaces = null, status = 'active', level = 3, decisions = [], name = 'offers', provider = PARTY.provider, ...rest } = {}) =>
    record('contract-revision', author, { name, provider, repository: null, path: null, status, level, terms, decisions }, { predecessors: ids([replaces]), ...rest });
  const ownership = (kind, author, body, rest) => record('ownership', author, { kind, scope: [], expires: null, authorisedBy: author, ...body }, rest);
  /** "The provider role of this contract goes from `party` to `to`", said by an owner of `party` (ada, of the provider) unless a test says otherwise. */
  const transfer = (to, { party = PARTY.provider, author = 'ada', expires = null, ...rest } = {}) => ownership('transfer', author, { party, from: party, to, expires }, rest);
  /** "We take it": the receipt of transfer `of`, said for the party it goes to. */
  const receipt = (of, author, { party = of.signed.body.to, ...rest } = {}) => ownership('receipt', author, { party, from: of.signed.body.from, to: of.signed.body.to }, { predecessors: [id(of)], ...rest });
  /** "Seat `to` may write these record types for `party` until a record ends it", said by the seat that lends unless a test says otherwise. */
  const delegation = (party, from, to, scope, { author = from, expires = AFTER, ...rest } = {}) => ownership('delegation', author, { party, from, to, scope, expires }, rest);
  const proposal = (proposed, { replaces = null, author = 'ada', approvers = [PARTY.provider], affected = [], deadline = DEADLINE, ...rest } = {}) =>
    record('proposal', author, { revision: id(proposed), replaces: replaces ? id(replaces) : null, deadline, affected, approvers }, { predecessors: ids([proposed, replaces]), ...rest });
  const answer = (type, extra) => (to, party, author, rest = {}) => record(type, author, { proposal: id(to), party, ...extra }, { predecessors: [id(to)], ...rest });
  const override = (to, covers, { expires = AFTER, why = 'the release window', author = 'eve', ...rest } = {}) =>
    record('approval', author, { proposal: id(to), party: null, override: { why, covers, expires } }, { predecessors: [id(to)], ...rest });
  /** "The end `of` states is reached", said by `author`: the escalation owner unless a test says otherwise. */
  const expiry = (of, author = 'eve', rest = {}) => record('expiry', author, { ends: id(of) }, { predecessors: [id(of)], ...rest });
  /** "Proposal `of` is accepted": the address of the revision it proposes and the approvals it rests on, said by the provider's owner unless a test says otherwise. */
  const acceptance = (of, proposed, approvals, author = 'ada', rest = {}) =>
    record('acceptance', author, { proposal: id(of), revision: treaty.revisionMeaning(proposed).address, approvals: ids(approvals) }, { predecessors: ids([of, ...approvals]), ...rest });
  const reliance = (consumer, author, assumptions, rest = {}) => record('reliance', author, { consumer, assumptions }, rest);
  /** "The check `term` names ran against revision `of`: pass | fail", said by the service seat. `consumer` is the party whose side ran a consumer-side check. */
  const verification = (of, term, verdict, { author = 'bot', consumer = null, check = term.check, ...rest } = {}) => record('verification', author,
    { check, term: term.id, revision: treaty.revisionMeaning(of).address, consumer, providerRevision: 'a1b2c3d', consumerRevision: consumer ? 'e4f5a6b' : null, verdict }, { predecessors: [id(of)], ...rest });
  /** An assumption that agrees with `term` unless `change` says otherwise. */
  const relies = (assumptionId, term, change = {}) => ({ id: assumptionId, term: term.id, kind: term.kind, says: term.says, ...change });

  /** The first revision, accepted: its proposal, the provider owner's approval, and the acceptance that rests on it. */
  function accepted(terms = [TERMS.price, TERMS.writer, TERMS.omitted]) {
    const first = revision(terms);
    const asked = proposal(first);
    const yes = answer('approval', { override: null })(asked, PARTY.provider, 'ada');
    return { first, asked, records: [first, asked, yes, acceptance(asked, first, [yes])] };
  }
  /** `of` approved by the provider's owner and accepted: the three records, in order. */
  const acceptedBy = (of, proposed) => {
    const yes = answer('approval', { override: null })(of, PARTY.provider, 'ada');
    return [yes, acceptance(of, proposed, [yes])];
  };
  const review = (records, anchor = trust) => treaty.reviewRecords(records, anchor);
  /** The refusals of one record as `code field`, in the order review gives them. */
  const refusalsOf = (history, one) => history.refused.filter((row) => row.record === id(one)).map((row) => `${row.code} ${row.field}`);

  return { keys, policy, trust, id, record, membership, transfer, receipt, delegation, revision, proposal, override, expiry, acceptance, acceptedBy, reliance, relies, verification, accepted, review, refusalsOf,
    approval: answer('approval', { override: null }), rejection: answer('rejection', { why: 'the unit differs from ours' }), abstention: answer('abstention', { why: 'no view' }) };
}

module.exports = { treatyWorld, treaty, ORG, CONTRACT, PARTY, TERMS, T0, DEADLINE, AFTER, termWith, pinOn };
