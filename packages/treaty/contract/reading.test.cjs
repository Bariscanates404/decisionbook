// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// How a history is read. The walk keeps an index beside each history so that no rule scans the list; the index is never part
// of an answer, so a history that comes back from text (no index) and a history read at any length on the way answer the same. Black box: only the public entry.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treatyWorld, treaty, PARTY, TERMS, termWith, pinOn } = require('./world.cjs');

const SCALED = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });

/** Every answer the public views give about a history, as one text. */
function answersOf(history, w, revisions) {
  const proposals = history.order.filter((id) => history.records[id].signed.type === 'proposal');
  const pins = revisions.map((revision) => pinOn(revision, ['tm-price', 'tm-omit']));
  return JSON.stringify([proposals.map((id) => [treaty.proposalState(history, id), treaty.summons(history, id)]),
    pins.map((pin) => [treaty.pinState(history, pin), treaty.verificationState(history, pin, PARTY.shop)])]);
}

test('[I-19] reading: a history answers the same when it comes back from text, and its shorter histories are its prefixes', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted();
  const second = w.revision([SCALED, TERMS.omitted], { replaces: first });
  const change = w.proposal(second, { replaces: first, approvers: [PARTY.provider, PARTY.shop] });
  const rivalRevision = w.revision([TERMS.price], { replaces: first, name: 'rival' });
  const rival = w.proposal(rivalRevision, { replaces: first });
  const [yes, over] = [w.approval(change, PARTY.provider, 'ada'), w.override(change, [PARTY.shop])];
  const relied = w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price)]);
  const story = [...records, relied, w.verification(first, TERMS.omitted, 'pass'), second, change, rivalRevision, rival, w.rejection(change, PARTY.shop, 'ben'), yes, over,
    w.reliance(PARTY.shop, 'ben', [w.relies('as-2', TERMS.omitted)], { predecessors: [w.id(relied)] }), w.acceptance(change, second, [yes, over]), w.approval(rival, PARTY.provider, 'ada'),
    w.verification(second, TERMS.omitted, 'fail'), w.expiry(over), w.expiry(rival, 'bot'), w.transfer(PARTY.shop), w.delegation(PARTY.depot, 'cem', 'mal', ['rejection'])];
  const revisions = [first, second, rivalRevision];
  const whole = w.review(story);
  assert.deepEqual(whole.refused, []);
  const want = answersOf(whole, w, revisions);
  for (const said of [/"state":"exception-ended"/, /"state":"superseded"/, /"state":"accepted"/, /"state":"stale"/, /"state":"failed"/, /"unconsulted":\[\]/]) assert.match(want, said);
  // back from text: the same order, records and carried facts, and no index beside it
  assert.equal(answersOf(JSON.parse(JSON.stringify(whole)), w, revisions), want);
  // asked twice, and asked after another history was read in between: the same
  for (let cut = 1; cut <= story.length; cut += 1) {
    const shorter = w.review(story.slice(0, cut));
    assert.deepEqual(shorter.order, whole.order.slice(0, cut));
    assert.equal(answersOf(JSON.parse(JSON.stringify(shorter)), w, revisions), answersOf(shorter, w, revisions), `at ${cut} records`);
  }
  assert.equal(answersOf(whole, w, revisions), want);
  assert.deepEqual(Object.keys(whole), ['order', 'records', 'refused', 'seats', 'providers', 'delegations']); // what a history is: the index is no part of it
});

test('[I-7] competing: first proposals compete whether they write `replaces` as null or leave it out', () => {
  const w = treatyWorld();
  const [one, two] = [w.revision([TERMS.price], { name: 'one' }), w.revision([TERMS.writer], { name: 'two' })];
  const written = w.proposal(one);
  const { replaces, ...body } = w.proposal(two).signed.body;
  const leftOut = w.record('proposal', 'ada', body, { predecessors: [w.id(two)] });
  const history = w.review([one, two, written, leftOut, ...w.acceptedBy(written, one)]);
  const state = treaty.proposalState(history, w.id(leftOut));
  assert.deepEqual([history.refused, replaces, state.competing, state.state, state.supersededBy], [[], null, [w.id(written)], 'superseded', [w.id(written)]]);
});
