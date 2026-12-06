// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whose key counts, and until where. Membership is records in the same history: a seat gains a key, a seat retires a key, said
// by an administrator the trust anchor names. A key signs what stands BEFORE its retirement, for ever, and nothing after it. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sign: { keyPair } } = require('@atlasbound/kit');
const { treatyWorld, treaty, PARTY, TERMS } = require('./world.cjs');

test('[I-15] membership: a key signs what stands before its retirement, for ever, and nothing after it', () => {
  const w = treatyWorld();
  const { asked, records } = w.accepted(); // four records signed by ada's first key
  const next = keyPair();
  const retire = w.membership('retires', 'ada', w.keys.ada);
  const late = w.rejection(asked, PARTY.provider, 'ada');
  const backdated = w.rejection(asked, PARTY.provider, 'ada', { time: '2020-01-01T00:00:00Z' }); // "written" years before the retirement, placed after it
  const tooEarly = w.rejection(asked, PARTY.provider, 'ada', { pair: next, time: '2026-11-11T09:00:01Z' });
  const gain = w.membership('gains', 'ada', next);
  const byNext = w.rejection(asked, PARTY.provider, 'ada', { pair: next, time: '2026-11-11T09:00:02Z' });

  const history = w.review([...records, retire, late, backdated, tooEarly, gain, byNext]);
  assert.deepEqual([late, backdated, tooEarly, byNext].map((record) => w.refusalsOf(history, record)), [['key-retired key'], ['key-retired key'], ['signer-unknown key'], []]);
  // nothing ada's first key signed before its retirement fell with it: the first revision is still accepted, on her approval
  assert.deepEqual(history.order, [...records, retire, gain, byNext].map(w.id));
  const state = treaty.proposalState(history, w.id(asked));
  assert.deepEqual([state.state, state.approvals[0].author, state.dissentAfter.length], ['accepted', 'ada', 1]);
  // the same late record placed BEFORE the retirement stands: the place decides, not the record
  assert.deepEqual(w.review([...records, late, retire]).refused, []);
  // the membership as the history leaves it: which keys speak for the seat now, and which did once
  assert.deepEqual(history.seats.ada, { kind: 'person', keys: [next.publicKey], retired: [w.keys.ada.publicKey] });
  assert.deepEqual(history.seats.ben, { kind: 'person', keys: [w.keys.ben.publicKey], retired: [] });
});

test('[I-15] membership: only an administrator the anchor names changes membership; a key is one seat\'s, once', () => {
  const w = treatyWorld();
  const [spare, other, fresh] = [keyPair(), keyPair(), keyPair()];
  const withBot = { ...w.trust, administrators: ['ida', 'bot'] };
  const cases = [
    [w.membership('gains', 'mal', spare, { author: 'ada' }), ['role-missing author']], // an owner of a party administers no membership
    [w.membership('gains', 'mal', spare, { author: 'eve' }), ['role-missing author']], // nor does the escalation role
    [w.membership('gains', 'mal', spare, { author: 'bot' }), ['person-needed author']],
    [w.membership('gains', 'mal', spare), []],
    [w.membership('gains', 'zed', other, { kind: 'service' }), []], // a seat the anchor never named begins with its first key
    [w.membership('gains', 'cem', spare), ['membership-unfounded body.key']], // the key is mal's
    [w.membership('gains', 'mal', w.keys.ben), ['membership-unfounded body.key']], // the key is ben's by the anchor
    [w.membership('gains', 'mal', fresh, { kind: 'service' }), ['membership-unfounded body.kind']], // a seat does not change its kind
    [w.membership('retires', 'mal', other), ['membership-unfounded body.key']], // not a key mal holds
    [w.membership('retires', 'mal', spare), []],
    [w.membership('gains', 'mal', spare, { time: '2026-11-11T09:00:05Z' }), ['membership-unfounded body.key']], // a retired key never comes back
    [w.membership('gains', 'cem', spare, { time: '2026-11-11T09:00:06Z' }), ['membership-unfounded body.key']], // not to another seat either
    [w.membership('retires', 'ida', w.keys.ida), []], // an administrator retires its own key with that key: the record stands before the retirement it makes
    [w.membership('gains', 'ida', fresh), ['key-retired key']], // and after it that key administers nothing
  ];
  const history = w.review(cases.map(([record]) => record), withBot);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  assert.deepEqual([history.seats.mal, history.seats.zed, history.seats.ida.keys],
    [{ kind: 'person', keys: [w.keys.mal.publicKey], retired: [spare.publicKey] }, { kind: 'service', keys: [other.publicKey], retired: [] }, []]);
  // the anchor says who administers: without the list it is no anchor, and with an empty one nobody changes membership
  const { administrators, ...noList } = w.trust;
  assert.throws(() => w.review([], noList), { code: 'trust-malformed' });
  const nobody = w.review([cases[3][0]], { ...w.trust, administrators: [] });
  assert.deepEqual([w.refusalsOf(nobody, cases[3][0]), administrators], [['role-missing author'], ['ida']]);
});

test('[I-15] membership: in any order of gains and retirements a record stands when its key is the seat\'s there', () => {
  const w = treatyWorld();
  const pool = [w.keys.ben, keyPair(), keyPair(), keyPair()];
  const REFUSED = { live: null, never: 'signer-unknown key', retired: 'key-retired key' };
  const seen = { live: 0, never: 0, retired: 0 };
  let seed = 41;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  for (let round = 0; round < 8; round += 1) {
    const book = pool.map((_, n) => (n === 0 ? 'live' : 'never')); // the test's own book of each key: it shares nothing with the rule
    const [records, want] = [[], []];
    for (let step = 0; step < 30; step += 1) {
      const [n, move] = [draw(pool.length), draw(3)];
      const time = { time: `2026-11-11T09:${String(59 - step).padStart(2, '0')}:${String(round).padStart(2, '0')}Z` }; // times run backwards: only the place counts
      if (move === 0 && book[n] === 'never') {
        records.push(w.membership('gains', 'ben', pool[n], time));
        want.push(null);
        book[n] = 'live';
      } else if (move === 1 && book[n] === 'live') {
        records.push(w.membership('retires', 'ben', pool[n], time));
        want.push(null);
        book[n] = 'retired';
      } else {
        records.push(w.reliance(PARTY.shop, 'ben', [w.relies(`as-${step}`, TERMS.price)], { pair: pool[n], ...time }));
        want.push(REFUSED[book[n]]);
        seen[book[n]] += 1;
      }
    }
    const history = w.review(records);
    assert.deepEqual(records.map((record) => w.refusalsOf(history, record)[0] ?? null), want);
    // a history is a prefix of every longer one: nothing appended takes a standing record away or lets a refused one in
    for (const cut of [7, 15, 23]) {
      const shorter = w.review(records.slice(0, cut));
      assert.deepEqual(shorter.order, history.order.slice(0, shorter.order.length));
    }
  }
  assert.equal(Object.values(seen).every((count) => count > 5), true, JSON.stringify(seen)); // the draw met all three: a live key, a retired one, one never gained
});
