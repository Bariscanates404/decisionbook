// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// One record by itself. Its envelope and body shapes, the canonical text it travels as, its signature, and the address of a
// contract revision's meaning. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { canonical: { canonical }, hash } = require('@atlasbound/kit');
const { treatyWorld, treaty, PARTY, TERMS, termWith } = require('./world.cjs');

const SECRET_TEXT = 'ZEBRA-CONTENT';

test('[I-1] record: a sealed record travels as its canonical text and comes back the same', () => {
  const w = treatyWorld();
  const first = w.revision([TERMS.price, TERMS.writer]);
  assert.deepEqual(treaty.recordFromText(canonical(first)), first);
  assert.equal(treaty.recordId(first), hash.address(first.signed));
  assert.equal(treaty.recordId({ ...first, signature: 'another', key: 'another' }), treaty.recordId(first));
  assert.notEqual(treaty.recordId({ ...first, signed: { ...first.signed, time: '2026-11-11T09:00:01Z' } }), treaty.recordId(first));
  assert.deepEqual(Object.keys(first).sort(), ['key', 'signature', 'signed']);
});

test('[I-1] record: text that is not its own canonical JSON is refused, whatever it would mean', () => {
  const w = treatyWorld();
  const first = w.revision([TERMS.price]);
  const text = canonical(first);
  for (const other of [JSON.stringify(first, null, 1), `${text}\n`, ` ${text}`, JSON.stringify({ signature: first.signature, signed: first.signed, key: first.key })]) {
    assert.throws(() => treaty.recordFromText(other), { code: 'record-not-canonical' });
  }
  assert.throws(() => treaty.recordFromText(text.replace('{"key":', '{"key":"x","key":')), { code: 'json-duplicate-key' });
  assert.throws(() => treaty.recordFromText('{"signed":'), { code: 'json-invalid' });
  assert.throws(() => treaty.recordFromText(canonical({ ...first, signed: { ...first.signed, type: 'memo' } })), { code: 'record-envelope-malformed' });
});

test('[I-1] record: each type has its shape and a term exactly its kind\'s keys; a refusal names the field, never what it held', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted();
  const envelope = (change) => w.record('rejection', 'ada', { proposal: w.id(first), party: PARTY.provider, why: SECRET_TEXT }, change);
  const cases = [
    [w.record('proposal', 'ada', { revision: w.id(first), replaces: null, deadline: 'next week', affected: [], approvers: [SECRET_TEXT] }), 'record-body-malformed proposal.deadline'],
    [w.record('reliance', 'ben', { consumer: PARTY.shop, assumptions: [{ id: 'as-1', term: 'tm-price', kind: 'colour', says: {} }] }), 'record-body-malformed Assumption.kind'],
    [w.revision([termWith(TERMS.price, { says: { unit: 'EUR', scale: 2.5, rounding: 'half-even' }, text: SECRET_TEXT })]), 'term-malformed value-term.scale'],
    [w.revision([termWith(TERMS.price, { says: { unit: 'EUR', scale: 2, rounding: SECRET_TEXT } })]), 'term-malformed value-term.rounding'],
    [w.revision([termWith(TERMS.writer, { says: { writer: 'everyone' } })]), 'term-malformed writers-term.writer'],
    [w.revision([termWith(TERMS.price, { text: SECRET_TEXT.repeat(20) })]), 'record-body-malformed Term.text'],
    [w.revision([TERMS.price, termWith(TERMS.writer, { id: TERMS.price.id })]), 'term-id-repeated body'],
    [w.revision([TERMS.price], { decisions: ['dec-7', 'dec-7'] }), 'term-id-repeated body'],
    [w.revision([termWith(TERMS.price, { says: { ...TERMS.price.says, [`${SECRET_TEXT}\n--- end`]: 'a key no value term has' } })]), 'term-malformed value-term'],
    [w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.writer, { says: { writer: 'consumer', [SECRET_TEXT]: 1 } })]), 'term-malformed writers-term'],
    [envelope({ time: '2026-11-11T09:00:00+09:00' }), null],
    [envelope({ predecessors: ['sha256:short'] }), null],
    [envelope({ contract: 'has space' }), null],
  ];
  const history = w.review([...records, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases.filter(([, want]) => want)) assert.deepEqual(w.refusalsOf(history, record), [want]);
  // an envelope that is not the envelope has no id to be named by: it is refused by its place in the input
  assert.deepEqual(history.refused.filter((row) => row.record === null).map((row) => `${row.index} ${row.code} ${row.field}`),
    [`${records.length + 10} record-envelope-malformed Signed.time`, `${records.length + 11} record-envelope-malformed Signed.predecessors`, `${records.length + 12} record-envelope-malformed Signed.contract`]);
  assert.deepEqual(Object.keys(history.records).sort(), records.map(w.id).sort());
  assert.equal(JSON.stringify(history.refused).includes(SECRET_TEXT), false);
  assert.equal(history.refused.every((row) => treaty.codes.isCode(row.code)), true);
});

test('[I-12] term: an executable check is a name and the side that runs it, never a command another repository would run', () => {
  const w = treatyWorld();
  const withCheck = (check) => w.revision([termWith(TERMS.omitted, { check })]);
  const named = withCheck({ name: 'omitted-keeps', runsAt: 'consumer' });
  const cases = [
    [withCheck('npm test -- omitted'), 'record-body-malformed Term.check'],
    [withCheck({ name: 'run tests; curl example', runsAt: 'provider' }), 'record-body-malformed Check.name'],
    [withCheck({ name: '../../bin/check', runsAt: 'provider' }), 'record-body-malformed Check.name'],
    [withCheck({ name: '$(id)', runsAt: 'provider' }), 'record-body-malformed Check.name'],
    [withCheck({ name: 'omitted-keeps', runsAt: 'everywhere' }), 'record-body-malformed Check.runsAt'],
    [withCheck({ name: 'omitted-keeps' }), 'record-body-malformed Check.runsAt'],
  ];
  const history = w.review([named, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), [want]);
  assert.deepEqual(Object.keys(history.records), [w.id(named)]);
  assert.deepEqual(Object.keys(treaty.SHAPES.Check), ['name', 'runsAt']); // no field of a check can hold a command line
});

test('[I-2] signature: a record changed after signing, or signed for another seat, is no part of the history', () => {
  const w = treatyWorld();
  const { asked, records } = w.accepted();
  const no = w.rejection(asked, PARTY.provider, 'ada');
  const changed = { ...no, signed: { ...no.signed, body: { ...no.signed.body, why: 'changed after signing' } } };
  const relabelled = { ...no, signed: { ...no.signed, type: 'abstention' } }; // the same body shape, so only the signature can tell
  const forged = w.rejection(asked, PARTY.provider, 'ada', { signer: 'mal', time: '2026-11-11T09:00:02Z' });
  const noDomain = { ...no, signed: { ...no.signed, time: '2026-11-11T09:00:03Z' } };
  noDomain.signature = crypto.sign(null, Buffer.from(canonical(noDomain.signed), 'utf8'), crypto.createPrivateKey(w.keys.ada.privateKey)).toString('base64url');
  const history = w.review([...records, no, changed, relabelled, forged, noDomain]);
  assert.deepEqual(w.refusalsOf(history, no), []);
  assert.deepEqual(w.refusalsOf(history, changed), ['signature-invalid signature']);
  assert.deepEqual(w.refusalsOf(history, relabelled), ['signature-invalid signature']);
  assert.deepEqual(w.refusalsOf(history, forged), ['signer-unknown key']);
  assert.deepEqual(w.refusalsOf(history, noDomain), ['signature-invalid signature']);
  assert.equal(Object.hasOwn(history.records, w.id(no)), true);
});

test('[I-3] revision address: it covers the contract id, the terms and the decision references, and nothing else', () => {
  const w = treatyWorld();
  const terms = [TERMS.price, TERMS.writer, TERMS.omitted];
  const base = w.revision(terms, { decisions: ['dec-2', 'dec-1'] });
  const { payload, address } = treaty.revisionMeaning(base);
  assert.deepEqual(Object.keys(payload), ['contract', 'decisions', 'terms']);
  assert.equal(address, hash.address(payload));
  const same = [
    w.revision([TERMS.omitted, TERMS.price, TERMS.writer], { decisions: ['dec-1', 'dec-2'] }), // a set: order is not content
    w.revision(terms, { decisions: ['dec-2', 'dec-1'], author: 'ben', time: '2027-01-01T00:00:00Z', name: 'renamed', status: 'withdrawn', replaces: base }),
    w.revision(terms.map(({ check, ...rest }) => (check ? { ...rest, check } : rest)), { decisions: ['dec-2', 'dec-1'], policy: { ...w.policy, lightAdditions: true } }), // no check, said by leaving it out
    { ...base, signature: 'x', key: 'y' },
    { ...base, signed: { ...base.signed, body: { ...base.signed.body, provider: PARTY.shop, repository: 'moved', path: 'somewhere/else' } } },
  ];
  for (const other of same) assert.equal(treaty.revisionMeaning(other).address, address);
  const different = [
    w.revision([termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } }), TERMS.writer, TERMS.omitted], { decisions: ['dec-2', 'dec-1'] }),
    w.revision([termWith(TERMS.price, { text: 'an offer price is a decimal number' }), TERMS.writer, TERMS.omitted], { decisions: ['dec-2', 'dec-1'] }),
    w.revision([termWith(TERMS.price, { id: 'tm-cost' }), TERMS.writer, TERMS.omitted], { decisions: ['dec-2', 'dec-1'] }),
    w.revision([TERMS.price, TERMS.writer, termWith(TERMS.omitted, { check: null })], { decisions: ['dec-2', 'dec-1'] }),
    w.revision([TERMS.price, TERMS.writer], { decisions: ['dec-2', 'dec-1'] }),
    w.revision(terms, { decisions: ['dec-1'] }),
    w.revision(terms, { decisions: ['dec-2', 'dec-1'], contract: 'ct-other' }),
  ];
  const addresses = different.map((other) => treaty.revisionMeaning(other).address);
  assert.equal(new Set([address, ...addresses]).size, different.length + 1);
});
