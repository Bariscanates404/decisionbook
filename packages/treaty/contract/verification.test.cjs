// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the checks said, read for a consumer's pin. A verification record is result metadata only: which check, for which
// term, against which revision, on whose side, pass or fail. A result speaks for the ONE revision it ran against: when the pin or the provider's revision moved
// since, it is stale, never carried over. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treatyWorld, treaty, CONTRACT, PARTY, TERMS, termWith, pinOn: pinOf } = require('./world.cjs');

const OWN = termWith(TERMS.writer, { check: { name: 'writes-own-offer', runsAt: 'consumer' } }); // a check that runs on the consumer's side
const TERMS_OF_FIRST = [TERMS.price, OWN, TERMS.omitted]; // the price names no check; `omitted` names one the provider runs
const SCALED = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });
const RELIED = ['tm-omit', 'tm-writer', 'tm-price'];
const atSecond = (seconds) => ({ time: `2026-11-11T09:00:${String(seconds).padStart(2, '0')}Z` });

test('[I-17] verification: for a pin each relied term is verified, failed, never run or stale', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted(TERMS_OF_FIRST);
  const pinOn = (revision) => pinOf(revision, RELIED);
  const states = (history, pin, consumer = PARTY.shop) => treaty.verificationState(history, pin, consumer).terms.map((row) => `${row.term} ${row.state}`);
  const second = w.revision([SCALED, OWN, TERMS.omitted], { replaces: first });
  const change = w.proposal(second, { replaces: first });
  const pass = w.verification(first, TERMS.omitted, 'pass');
  const shopPass = w.verification(first, OWN, 'pass', { consumer: PARTY.shop });
  const fail = w.verification(first, TERMS.omitted, 'fail', atSecond(1));
  const onProposed = w.verification(second, TERMS.omitted, 'pass', atSecond(2)); // a CI checks the proposed revision before anybody accepts it
  const story = [...records, pass, shopPass, fail, second, change, onProposed, ...w.acceptedBy(change, second)];
  const upTo = (record) => w.review(story.slice(0, story.indexOf(record) + 1));

  assert.deepEqual(states(w.review(records), pinOn(first)), ['tm-omit never-run', 'tm-writer never-run', 'tm-price never-run']);
  assert.deepEqual(states(upTo(shopPass), pinOn(first)), ['tm-omit verified', 'tm-writer verified', 'tm-price never-run']);
  // a check that ran on the shop's side says nothing about the depot's side
  assert.deepEqual(states(upTo(shopPass), pinOn(first), PARTY.depot), ['tm-omit verified', 'tm-writer never-run', 'tm-price never-run']);
  // the last result on the pinned revision counts, and a result on another revision does not touch it
  assert.deepEqual(states(upTo(fail), pinOn(first)), ['tm-omit failed', 'tm-writer verified', 'tm-price never-run']);
  assert.deepEqual(states(upTo(onProposed), pinOn(first)), ['tm-omit failed', 'tm-writer verified', 'tm-price never-run']);
  // the provider's revision moved: what was verified on the pinned one is stale, and what never ran still never ran
  const moved = w.review(story);
  assert.deepEqual([moved.refused, treaty.pinState(moved, pinOn(first)).state], [[], 'drifted']);
  assert.deepEqual(states(moved, pinOn(first)), ['tm-omit stale', 'tm-writer stale', 'tm-price never-run']);
  // the pin moved to the new revision: a result on the old one is stale for it, the one that ran on the new one counts
  assert.deepEqual(states(moved, pinOn(second)), ['tm-omit verified', 'tm-writer stale', 'tm-price never-run']);
  // each row names the result it rests on and the revisions that result named: metadata, never output
  const view = treaty.verificationState(moved, pinOn(second), PARTY.shop);
  assert.deepEqual([view.pin, view.terms[0], view.terms[1], view.terms[2]], ['current',
    { term: 'tm-omit', state: 'verified', result: w.id(onProposed), revision: pinOn(second).revision, providerRevision: 'a1b2c3d', consumerRevision: null },
    { term: 'tm-writer', state: 'stale', result: w.id(shopPass), revision: pinOn(first).revision, providerRevision: 'a1b2c3d', consumerRevision: 'e4f5a6b' },
    { term: 'tm-price', state: 'never-run', result: null, revision: null, providerRevision: null, consumerRevision: null }]);
  assert.equal(treaty.verificationState(moved, pinOn(first), PARTY.shop).pin, 'drifted');
  assert.throws(() => treaty.verificationState(moved, { contract: CONTRACT }, PARTY.shop), { code: 'contract-pin-invalid' });
});

test('[I-17] verification: a result names a revision that stands before it, a term of it, the check and the side that ran', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted(TERMS_OF_FIRST);
  const elsewhere = w.revision([TERMS.omitted], { name: 'never accepted, another meaning' });
  const body = (change) => ({ ...w.verification(first, TERMS.omitted, 'pass').signed.body, ...change });
  const cases = [
    [w.verification(first, TERMS.omitted, 'pass'), []],
    [w.verification(first, OWN, 'fail', { consumer: PARTY.depot }), []],
    [w.verification(first, TERMS.omitted, 'pass', { author: 'cem' }), ['role-missing author']], // the depot's owner is no proposer
    [w.record('verification', 'bot', body({})), ['verification-unfounded body.revision']], // names no revision as its predecessor
    [w.record('verification', 'bot', body({}), { predecessors: [w.id(elsewhere)] }), ['verification-unfounded body.revision']], // the predecessor has another address
    [w.verification(first, SCALED, 'pass', { check: TERMS.omitted.check, ...atSecond(1) }), ['verification-unfounded body.check']], // the price names no check
    [w.verification(first, termWith(TERMS.omitted, { id: 'tm-gone' }), 'pass'), ['verification-unfounded body.term']],
    [w.verification(first, TERMS.omitted, 'pass', { check: { name: 'another-check', runsAt: 'provider' } }), ['verification-unfounded body.check']],
    [w.verification(first, TERMS.omitted, 'pass', { check: { name: 'omitted-keeps', runsAt: 'consumer' }, consumer: PARTY.shop }), ['verification-unfounded body.check']],
    [w.verification(first, OWN, 'pass'), ['verification-unfounded body.consumer']], // a consumer-side run says whose side
    [w.verification(first, TERMS.omitted, 'pass', { consumer: PARTY.shop }), ['verification-unfounded body.consumer']], // a provider-side run is nobody's side
    [w.record('verification', 'bot', body({ verdict: 'mostly' }), { predecessors: [w.id(first)] }), ['record-body-malformed verification.verdict']],
  ];
  const history = w.review([...records, elsewhere, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  assert.deepEqual(Object.keys(treaty.SHAPES.verification), ['check', 'term', 'revision', 'consumer', 'providerRevision', 'consumerRevision', 'verdict']); // no field holds output
});

test('[I-17] verification: in any order of results, the last result on the pinned revision decides a term', () => {
  const w = treatyWorld();
  const SIDES = [[TERMS.omitted, null], [OWN, PARTY.shop], [OWN, PARTY.depot]];
  const seen = {};
  let seed = 11;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  for (let round = 0; round < 10; round += 1) {
    const { first, records: start } = w.accepted(TERMS_OF_FIRST);
    const second = w.revision([SCALED, OWN, TERMS.omitted], { replaces: first });
    const change = w.proposal(second, { replaces: first });
    const revisions = [first, second];
    const addresses = revisions.map((revision) => treaty.revisionMeaning(revision).address);
    const said = []; // the test's own book: every result as [term id, consumer, revision 0|1, verdict], in order
    const records = [...start, second, change];
    const acceptAt = draw(24);
    let head = 0;
    for (let step = 0; step < 24; step += 1) {
      if (step === acceptAt && round % 2) {
        records.push(...w.acceptedBy(change, second));
        head = 1;
      }
      const [[term, consumer], on, verdict] = [SIDES[draw(3)], draw(2), draw(2) ? 'pass' : 'fail'];
      records.push(w.verification(revisions[on], term, verdict, { consumer, time: `2026-11-11T09:${String(59 - step).padStart(2, '0')}:${String(round).padStart(2, '0')}Z` }));
      said.push([term.id, consumer, on, verdict]);
    }
    const history = w.review(records);
    assert.deepEqual(history.refused, []);
    for (const [pinned, consumer] of [[0, PARTY.shop], [1, PARTY.shop], [0, PARTY.depot], [1, PARTY.depot]]) {
      const want = RELIED.map((term) => {
        const mine = said.filter(([id, side]) => id === term && (side === null || side === consumer));
        const onPin = mine.filter(([, , on]) => on === pinned);
        if (!mine.length) return `${term} never-run`;
        return `${term} ${!onPin.length || pinned !== head ? 'stale' : onPin.at(-1)[3] === 'pass' ? 'verified' : 'failed'}`;
      });
      const got = treaty.verificationState(history, pinOf(addresses[pinned], RELIED), consumer).terms.map((row) => `${row.term} ${row.state}`);
      assert.deepEqual(got, want);
      for (const row of want) seen[row.split(' ')[1]] = (seen[row.split(' ')[1]] || 0) + 1;
    }
  }
  assert.equal(['verified', 'failed', 'never-run', 'stale'].every((state) => seen[state] > 5), true, JSON.stringify(seen)); // the draw met all four
});
