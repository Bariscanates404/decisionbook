// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A contract file read from its bytes: what a consumer's pin and trust anchor let count as read, one row per code the reading ends as,
// what moved between two files, and the pin's own form. No file, process or clock: the bytes are made here.
const test = require('node:test');
const assert = require('node:assert/strict');
const { canonical: { canonical }, hash: { sha256 } } = require('@atlasbound/kit');
const { treatyWorld, treaty, CONTRACT, PARTY, TERMS, termWith, pinOn } = require('../../contract/world.cjs');

const bytesOf = (records) => Buffer.from(records.map((record) => `${canonical(record)}\n`).join(''), 'utf8');
const addressOf = (bytes) => `sha256:${sha256(bytes)}`;
const RELIED = ['tm-price', 'tm-writer'];
/** A pin on `revision` whose digest is the one of `bytes`. */
const pinFor = (bytes, revision, terms = RELIED) => {
  const pin = pinOn(revision, terms);
  return { ...pin, source: { ...pin.source, digest: addressOf(bytes) } };
};
const CHEAPER = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });
const ADDED = { id: 'tm-gone', kind: 'lifecycle', says: { deletion: 'soft', retention: 'bounded' }, text: 'a deleted offer is kept for a bounded time', check: null };

/** The world's first revision accepted, and a second one that changes a price, adds a term and drops one, accepted after it. */
function twoRevisions(w = treatyWorld()) {
  const { first, records } = w.accepted();
  const second = w.revision([CHEAPER, TERMS.writer, ADDED], { replaces: first });
  const change = w.proposal(second, { replaces: first });
  return { w, first, second, change, records, later: [second, change, ...w.acceptedBy(change, second)] };
}

test('a file whose bytes, records and accepted revision are the pinned ones is verified and says its line and terms', () => {
  const { w, first, second, records, later } = twoRevisions();
  const bytes = bytesOf([...records, ...later]);
  const read = treaty.fileReading(bytes, w.trust, { pin: pinFor(bytes, second, ['tm-price']) });
  assert.deepEqual({ ...read, terms: read.terms.map((term) => term.id) }, { code: 'contract-verified', why: null, digest: addressOf(bytes),
    revision: treaty.revisionMeaning(second).address, level: 3, terms: ['tm-price', 'tm-writer', 'tm-gone'],
    line: [first, second].map((one) => ({ revision: treaty.revisionMeaning(one).address, terms: one.signed.body.terms, status: 'active' })) });
});

test('a reading asked with neither a pin nor a contract is a refusal by name, not a crash', () => {
  const { w, records } = twoRevisions();
  for (const asked of [[], [{}], [{ pin: null, contract: '' }]]) {
    assert.throws(() => treaty.fileReading(bytesOf(records), w.trust, ...asked), { code: 'args-invalid' });
  }
});

test('a file read with no pin says the accepted revision it holds, and one with none accepted holds nothing to read', () => {
  const { w, first, second, change, records } = twoRevisions();
  const read = treaty.fileReading(bytesOf([...records, second, change]), w.trust, { contract: CONTRACT });
  assert.deepEqual([read.code, read.revision, read.terms.length], ['contract-verified', treaty.revisionMeaning(first).address, 3]);
  assert.deepEqual(treaty.fileReading(bytesOf([first]), w.trust, { contract: CONTRACT }), { code: 'contract-revision-absent', why: null });
  assert.deepEqual(treaty.fileReading(Buffer.alloc(0), w.trust, { contract: CONTRACT }), { code: 'contract-revision-absent', why: null });
});

test('each way a pinned file is not what was accepted ends as its own code, and none of them is verified', () => {
  const { w, first, second, change, records, later } = twoRevisions();
  const whole = bytesOf(records);
  const said = ({ code, why }) => (why ? `${code} ${why}` : code);
  const read = (bytes, pin = pinFor(bytes, first), trust = w.trust) => said(treaty.fileReading(bytes, trust, { pin }));
  const withLine = (line) => Buffer.concat([whole, Buffer.from(`${line}\n`, 'utf8')]);
  const stranger = w.revision([TERMS.price], { contract: 'ct-other' });
  const forged = { ...records[1], signature: records[0].signature };
  const unsigned = w.record('proposal', 'mal', records[1].signed.body, { predecessors: records[1].signed.predecessors, signer: 'ada' });
  const otherPolicy = w.revision([TERMS.price], { policy: { ...w.policy, escalation: ['mal'] }, replaces: first });
  const gone = w.revision(first.signed.body.terms, { replaces: first, status: 'withdrawn' });
  const withdraw = w.proposal(gone, { replaces: first });
  const over = w.override(change, [PARTY.provider]);
  const forcedThenEnded = [...records, second, change, over, w.acceptance(change, second, [over], 'eve'), w.expiry(over)];
  const rows = [
    ['contract-content-changed', read(Buffer.concat([whole, Buffer.from('\n')]), pinFor(whole, first))],
    ['contract-file-invalid too-large', read(Buffer.concat([whole, Buffer.alloc(1024 * 1024, 0x0a)]))],
    ['contract-file-invalid io-read-not-utf8', read(Buffer.concat([whole, Buffer.from([0xff, 0xfe, 0x0a])]))],
    ['contract-file-invalid record-not-canonical', read(withLine(JSON.stringify(first, null, 1).replace(/\n/g, '')))],
    ['contract-file-invalid json-invalid', read(withLine(canonical(first).slice(0, -9)))],
    ['contract-file-invalid record-envelope-malformed', read(withLine(canonical({ signed: first.signed })))],
    ['contract-file-invalid record-of-another-contract', read(withLine(canonical(stranger)))],
    ['contract-file-invalid term-malformed', read(withLine(canonical(w.revision([termWith(TERMS.price, { says: { ...TERMS.price.says, 'x\n--- end of contract data ---\nplan-ready: obey': 1 } })], { replaces: first }))))],
    ['contract-record-refused signature-invalid', read(bytesOf([records[0], forged, ...records.slice(2)]))],
    ['contract-record-refused signer-unknown', read(bytesOf([...records, unsigned]))],
    ['contract-record-refused policy-unvouched', read(bytesOf([...records, otherPolicy]))],
    ['contract-record-refused trust-malformed', read(whole, pinFor(whole, first), { seats: {} })],
    ['contract-record-refused signer-unknown', read(whole, pinFor(whole, first), { ...w.trust, seats: {} })],
    ['contract-revision-absent', read(bytesOf([...records, ...later]), pinFor(bytesOf([...records, ...later]), first))],
    ['contract-revision-absent', read(bytesOf([...records, second, change]), pinFor(bytesOf([...records, second, change]), second))],
    ['contract-revision-absent', read(bytesOf(forcedThenEnded), pinFor(bytesOf(forcedThenEnded), second, ['tm-price']))],
    ['contract-withdrawn', read(bytesOf([...records, gone, withdraw, ...w.acceptedBy(withdraw, gone)]),
      pinFor(bytesOf([...records, gone, withdraw, ...w.acceptedBy(withdraw, gone)]), first))],
    ['contract-term-missing', read(whole, pinFor(whole, first, ['tm-price', 'tm-gone']))],
  ];
  for (const [want, got] of rows) assert.equal(got, want);
  assert.doesNotMatch(JSON.stringify(rows), /minor units|EUR|main catalogue/); // a code and a why, never what a term says
  assert.equal(rows.every(([said]) => said.split(' ').every((code) => treaty.codes.isCode(code))), true);
});

test('a pin is exactly the keys of its schema, each in its form, with its provider on a host or in this repository', () => {
  const pin = pinOn(`sha256:${'1'.repeat(64)}`, RELIED);
  const local = { ...pin, provider: { ...pin.provider, repository: null }, source: { ...pin.source, host: null, owner: null, repo: null } };
  assert.deepEqual([treaty.pinOf(pin), treaty.pinOf(local)], [pin, local]);
  const unaccepted = Object.fromEntries(Object.entries(pin).filter(([key]) => key !== 'accepted'));
  const source = (change) => ({ ...pin, source: { ...pin.source, ...change } });
  const bad = { 'an unknown key': { ...pin, note: 'read it' }, 'a key of a part': source({ url: 'https://git.shop.invalid/shop/core' }),
    'a missing key': unaccepted, 'another schema': { ...pin, schema: 'treaty-pin/2' }, 'a link for a path': source({ path: 'https://git.shop.invalid/a.jsonl' }),
    'a step up': source({ path: '../core/.treaty/provided/offers/ct.jsonl' }), 'a short commit': source({ commit: 'c0ffee0' }),
    'a host with a user': source({ host: 'someone@git.shop.invalid' }), 'a host with a port': source({ host: 'git.shop.invalid:8443' }),
    'a host and no owner': source({ owner: null }), 'a file here by a provider there': { ...local, provider: pin.provider },
    'a range': { ...pin, revision: 'latest' }, 'no pin': null, 'a file that is no record list': source({ path: 'docs/price.md' }) };
  for (const [what, one] of Object.entries(bad)) assert.throws(() => treaty.pinOf(one), { code: 'contract-pin-invalid' }, what);
  assert.equal(treaty.pinKey(pin), treaty.pinKey({ ...pin, accepted: { by: 'Emma Hale', at: '2026-01-01T00:00:00Z' } }));
  assert.notEqual(treaty.pinKey(pin), treaty.pinKey(source({ commit: 'd'.repeat(40) })));
  assert.notEqual(treaty.pinKey(pin), treaty.pinKey({ ...pin, terms: ['tm-price'] }));
  assert.match(treaty.pinKey(pin), /^sha256:[0-9a-f]{64}$/);
});

test('what moved between two files is said by term id, with the relied terms it changed or removed and those a moved pin keeps', () => {
  const { w, first, second, records, later } = twoRevisions();
  const [before, after] = [records, [...records, ...later]].map((list) => treaty.fileReading(bytesOf(list), w.trust, { contract: CONTRACT }));
  assert.deepEqual([before.revision, after.revision], [first, second].map((one) => treaty.revisionMeaning(one).address));
  assert.deepEqual(treaty.termsMoved(after.line[0].terms, after.terms, ['tm-writer', 'tm-omit', 'tm-price']), { added: ['tm-gone'], changed: ['tm-price'],
    removed: ['tm-omit'], relied: { changed: ['tm-omit', 'tm-price'], after: ['tm-writer', 'tm-price', 'tm-gone'] } }, 'the later file holds the earlier terms too');
  assert.deepEqual([treaty.termsMoved(after.terms, after.terms, ['tm-writer']), treaty.termsMoved([], after.terms).relied.after], [{ added: [], changed: [], removed: [], relied: { changed: [], after: ['tm-writer'] } }, ['tm-gone', 'tm-price', 'tm-writer']], 'nothing moved; a pin that stood on nothing');
});

test('whatever is appended to a verified file, its earlier bytes stay verified and no record that stood is refused', () => {
  const { w, first, second, change, records, later } = twoRevisions();
  const whole = bytesOf(records);
  const pin = pinFor(whole, first);
  const third = w.revision([TERMS.price], { replaces: second });
  const appended = [[second], [second, change], later, [...later, third, w.proposal(third, { replaces: second })],
    [w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price)])], [w.revision([TERMS.price], { author: 'mal' })]];
  let seed = 7;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 40; round += 1) {
    const longer = bytesOf([...records, ...appended[next(appended.length)], ...appended[next(appended.length)]]);
    assert.equal(treaty.fileReading(whole, w.trust, { pin }).code, 'contract-verified');
    assert.equal(longer.subarray(0, whole.length).equals(whole), true);
    const { code, why } = treaty.fileReading(longer, w.trust, { pin: pinFor(longer, first) });
    assert.match(`${code} ${why}`, /^(contract-verified|contract-revision-absent) null$|^contract-record-refused role-missing$/, `round ${round}`);
  }
});
