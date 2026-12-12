// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// ONE record judged by itself: it has a canonical form, its envelope and body have their shapes, its signature holds for a key that is its
// author's where the record stands, and its author holds the role its type needs under the policy it carries (or, for membership, by the
// trust anchor). Each validator answers null or { code, field }: the NAME of the field, never what it held. The order is fixed, so one
// record always gets the same first refusal.
const { createValidate, canonical: { canonical, canonicalText, strictRead }, hash: { address }, sign: { sign, verify }, errors: { fail },
  source: { FORMS } } = require('@atlasbound/kit');
const { ENUMS, SHAPES, REFUSE, WRITERS } = require('./shapes.cjs');
const { termOwes } = require('./terms.cjs');
const { isCode } = require('./codes.cjs');
const { own, orWhy, refusalOn, namedTwice, speaksFor, liveDelegations } = require('./helpers.cjs');

const V = createValidate({ shapes: SHAPES, enums: ENUMS, refuse: REFUSE, isCode });

/** Kit's coded refusal as ours, on `field`; anything that is not a coded refusal is a fault and is thrown on (helpers orWhy). */
function coded(field, fn) {
  const { why } = orWhy(() => ({ made: fn() }));
  return why ? refusalOn(why, field) : null;
}

/** Every key of `value` that `shape` does not name, as `<Shape>.<key>` (no plain name: as the shape alone); a `?` key may be absent. */
const unnamedKeys = (shape, value) => V.strays(shape, value).map((stray) => [stray.slice(0, stray.indexOf('.')), stray.slice(stray.indexOf('.') + 1)])
  .filter(([named, key]) => !Object.hasOwn(SHAPES[named], key)).map(([named, key]) => (FORMS.name.test(key) ? `${named}.${key}` : named));

/** The first place `value` is not `shape`, by the validator's own `Shape.field` name. `exact`: a key the shape does not name is such a
 * place too, said as the shape alone: a key is what the record held, and no refusal holds a word of that. */
function misshapen(shape, value, code, exact = false) {
  const [why] = V.problems(shape, value);
  if (why) return refusalOn(code, why.split(' is not ')[0]);
  return exact && unnamedKeys(shape, value).length ? refusalOn(code, shape) : null;
}

/** What says something in a body: a revision's terms, a reliance's assumptions. */
const sayersOf = ({ type, body }) => ({ 'contract-revision': body.terms, reliance: body.assumptions }[type] || []);

function shapeRefusal(record) {
  const envelope = coded('record', () => canonical(record)) || misshapen('Record', record, 'record-envelope-malformed');
  if (envelope) return envelope;
  const { type, body } = record.signed;
  const bodyRefusal = misshapen(type, body, 'record-body-malformed');
  if (bodyRefusal) return bodyRefusal;
  const sayers = sayersOf(record.signed);
  const termRefusal = sayers.map((sayer) => misshapen(`${sayer.kind}-term`, sayer.says, 'term-malformed', true)).find(Boolean)
    ?? (body.terms ?? []).map(termOwes).filter(Boolean).map((field) => refusalOn('term-malformed', field))[0]; // a revision's terms
  if (termRefusal) return termRefusal;
  return namedTwice(sayers.map((sayer) => sayer.id)) || namedTwice(body.decisions || []) ? refusalOn('term-id-repeated', 'body') : null;
}

// what a type asks of its own body beyond its shape
const RULES = {
  approval: (body) => (((body.party ?? null) === null) === ((body.override ?? null) === null) ? refusalOn('approval-ambiguous', 'body.party') : null),
  ownership: (body) => (body.kind === 'delegation' && !body.expires ? refusalOn('delegation-open-ended', 'body.expires') : null),
};
const ruleRefusal = ({ signed: { type, body } }) => (RULES[type] ? RULES[type](body) : null);

/** The key is the author seat's where the record stands: held there, and not retired by a membership record before it. A key the seat held
 * once is said so. */
function signatureRefusal({ signed, key, signature }, seats) {
  const seat = own(seats, signed.author);
  if (!seat?.keys.includes(key)) return refusalOn(seat?.retired.includes(key) ? 'key-retired' : 'signer-unknown', 'key');
  return coded('signature', () => verify(signed.type, signed, { signature, publicKey: key }));
}

/** Does the author hold what the type needs (shapes WRITERS)? An administrator is a seat the anchor names. Every other role is read from
 * the policy the record carries: an owner speaks for the party the body names, and so does its delegate (`lent`: the delegations live
 * where the record stands); an approval that is an override is the escalation role's and nobody else's; the escalation role may also hand
 * ownership over or lend it, never take it for a party (a receipt). */
function holdsRole(signed, administrators, lent) {
  const { type, author, policy, body } = signed;
  const need = WRITERS[type];
  if (need.role === 'administrator') return administrators.includes(author);
  const escalation = policy.escalation.includes(author);
  if (type === 'approval' && body.override) return escalation;
  if (type === 'ownership' && escalation && body.kind !== 'receipt') return true;
  if (need.role === 'placed') return true;
  return need.role === 'proposer' ? policy.proposers.includes(author) : speaksFor(signed, body[need.of], lent);
}

/** The policy is one the anchor vouches for, the author holds the role, and where the type asks for a person the seat is one. */
function roleRefusal({ signed }, trust, place) {
  if (!trust.policies.includes(address(signed.policy))) return refusalOn('policy-unvouched', 'policy');
  if (!holdsRole(signed, trust.administrators, liveDelegations(place, signed.contract))) return refusalOn('role-missing', 'author');
  return WRITERS[signed.type].person && own(place.seats, signed.author).kind !== 'person' ? refusalOn('person-needed', 'author') : null;
}

/** standingAlone(record, trust, place) -> null, or the first refusal of a record judged without the records before it. What it takes from
 * its place is what the walk carried there: `place.seats`, the membership (core/membership), and `place.delegations`, the delegations that
 * are live (core/ownership). */
const standingAlone = (record, trust, place) => shapeRefusal(record) || ruleRefusal(record) || signatureRefusal(record, place.seats)
  || roleRefusal(record, trust, place);

/** The trust anchor as given when it has its shape, else a coded refusal (trust-malformed). */
const trustOf = (trust) => V.shape('Trust', trust);
/** A consumer's pin as given when it is its schema: its shape, exactly its keys, and a provider either on a host (its repository, the
 * host, the owner and the repository of the file all named) or in the consumer's own repository (none named); else a coded refusal
 * naming the field. */
function pinOf(pin) {
  const [stray] = V.strays('Pin', V.shape('Pin', pin));
  const placed = [pin.provider.repository, pin.source.host, pin.source.owner, pin.source.repo].filter((part) => (part ?? null) !== null);
  if (stray || ![0, 4].includes(placed.length)) throw fail(REFUSE.Pin, stray ?? 'Source.host');
  return pin;
}
/** pinKey(pin) -> the address of what the pin says, without who accepted it and when: a reading counts for one key. */
const pinKey = (pin) => address(Object.fromEntries(Object.entries(pin).filter(([key]) => key !== 'accepted')));

/** recordId(record) -> the address of its signed part: the name other records call it by. The signature is outside it, so a re-signed
 * record is the same record. */
const recordId = (record) => address(record.signed);

/** seal(signed, { publicKey, privateKey }) -> the record: the signed part, the signer's public key and its signature. The same inputs give
 * the same record. */
const seal = (signed, { publicKey, privateKey }) => ({ signed, key: publicKey, signature: sign(signed.type, signed, privateKey) });

/** recordFromText(text) -> the record that canonical text holds, shaped; or a coded refusal. Text that is not its own canonical JSON is
 * refused whatever it means. */
function recordFromText(text) {
  if (canonicalText(text) !== text) throw fail('record-not-canonical');
  const record = strictRead(text);
  const bad = shapeRefusal(record) || ruleRefusal(record);
  if (bad) throw fail(bad.code, bad.field);
  return record;
}

module.exports = { standingAlone, trustOf, pinOf, pinKey, recordId, seal, recordFromText, misshapen, unnamedKeys };
