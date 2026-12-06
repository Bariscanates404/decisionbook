// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A record against its history. Who may write which type under the policy the record carries, what a record stands on,
// what a term id may never become, and that the history's ORDER is the only before and after: no rule reads a time. Black box: only the public entry and kit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { hash } = require('@atlasbound/kit');
const { treatyWorld, treaty, PARTY, TERMS, AFTER, termWith, pinOn } = require('./world.cjs');

test('[I-4] roles: a record stands only when its author holds the role its type needs under the policy it carries', () => {
  const w = treatyWorld();
  const { first, asked, records } = w.accepted();
  const cases = [
    [w.revision([TERMS.price], { author: 'mal', name: 'by a seat with no role' }), ['role-missing author']],
    [w.reliance(PARTY.shop, 'cem', [w.relies('as-1', TERMS.price)]), ['role-missing author']], // the depot's owner speaks for the shop
    [w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price)]), []],
    [w.approval(asked, PARTY.provider, 'ben'), ['role-missing author']],
    [w.rejection(asked, PARTY.shop, 'ben'), []],
    [w.abstention(asked, PARTY.depot, 'ada'), ['role-missing author']],
    [w.override(asked, [PARTY.shop], { author: 'ada' }), ['role-missing author']], // an owner is not the escalation role
    [w.override(asked, [PARTY.shop]), []],
    [w.record('approval', 'eve', { proposal: w.id(asked), party: PARTY.provider, override: null }, { predecessors: [w.id(asked)] }), ['role-missing author']], // escalation without an override is no owner
    [w.record('approval', 'ada', { proposal: w.id(asked), party: PARTY.provider, override: { why: 'both', covers: [PARTY.shop], expires: AFTER } }, { predecessors: [w.id(asked)] }), ['approval-ambiguous body.party']],
    [w.record('approval', 'ada', { proposal: w.id(asked), party: null, override: null }, { predecessors: [w.id(asked)] }), ['approval-ambiguous body.party']],
    [w.record('rejection', 'eve', { proposal: w.id(asked), party: PARTY.shop, why: 'not mine to say', override: { why: 'x', covers: [], expires: AFTER } }, { predecessors: [w.id(asked)] }), ['role-missing author']], // an override is an approval, nothing else
    [w.verification(first, TERMS.omitted, 'pass'), []],
    [w.verification(first, TERMS.omitted, 'fail', { author: 'cem' }), ['role-missing author']],
    [w.record('reliance', 'constructor', { consumer: 'toString', assumptions: [] }, { signer: 'mal' }), ['signer-unknown key']], // a seat id that is a name every object has
    [w.record('reliance', 'ben', { consumer: 'constructor', assumptions: [] }), ['role-missing author']],
  ];
  const history = w.review([...records, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
});

test('[I-4] roles: a policy stands only when the trust anchor vouches for it', () => {
  const w = treatyWorld();
  const { asked, records } = w.accepted();
  const selfMade = { ...w.policy, owners: { ...w.policy.owners, [PARTY.provider]: ['mal'] } };
  const grab = w.approval(asked, PARTY.provider, 'mal', { policy: selfMade });
  assert.deepEqual(w.refusalsOf(w.review([...records, grab]), grab), ['policy-unvouched policy']);

  const afterReorg = { ...w.policy, owners: { ...w.policy.owners, [PARTY.provider]: ['ben'] } }; // the provider's ownership moved to another seat
  const anchor = { ...w.trust, policies: [...w.trust.policies, hash.address(afterReorg)] };
  const lateByOld = w.rejection(asked, PARTY.provider, 'ada', { policy: afterReorg });
  const byNew = w.rejection(asked, PARTY.provider, 'ben', { policy: afterReorg });
  const history = w.review([...records, lateByOld, byNew], anchor);
  assert.deepEqual(w.refusalsOf(history, lateByOld), ['role-missing author']);
  assert.deepEqual(w.refusalsOf(history, byNew), []);
  assert.deepEqual(history.refused.length, 1); // the approval of the first revision, made under the old policy, still stands
  assert.equal(treaty.proposalState(history, w.id(asked)).approvals[0].author, 'ada');
});

test('[I-4] roles: a service seat may propose and verify; only a person answers a proposal or hands ownership over', () => {
  const w = treatyWorld();
  const withBot = { ...w.policy, owners: { ...w.policy.owners, [PARTY.provider]: ['ada', 'bot'] } };
  const anchor = { ...w.trust, policies: [...w.trust.policies, hash.address(withBot)] };
  const { asked, records } = w.accepted();
  const hand = (author) => w.transfer(PARTY.shop, { author, policy: withBot });
  const lend = (expires) => w.delegation(PARTY.provider, 'ada', 'ben', ['approval'], { expires, policy: withBot });
  const cases = [
    [w.revision([TERMS.price], { author: 'bot', name: 'drafted by a service seat' }), []],
    [w.approval(asked, PARTY.provider, 'bot', { policy: withBot }), ['person-needed author']],
    [w.rejection(asked, PARTY.provider, 'bot', { policy: withBot }), ['person-needed author']],
    [hand('ada'), []],
    [lend(AFTER), []],
    [lend(null), ['delegation-open-ended body.expires']],
    [hand('eve'), []], // the escalation owner may hand over
    [hand('bot'), ['person-needed author']],
    [hand('ben'), ['role-missing author']],
  ];
  const history = w.review([...records, ...cases.map(([record]) => record)], anchor);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
  assert.throws(() => w.review(records, { seats: w.trust.seats }), { code: 'trust-malformed' });
});

test('[I-5] history: a record stands on its predecessors, and what stood on a refused record falls with it', () => {
  const w = treatyWorld();
  const { first, asked, records } = w.accepted();
  const second = w.revision([termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } })], { replaces: first });
  const change = w.proposal(second, { replaces: first });
  const yes = w.approval(change, PARTY.provider, 'ada');
  const whole = w.review([...records, second, change, yes]);
  assert.deepEqual(whole.refused, []);

  const gap = w.review([...records, change, yes]); // the proposed revision never arrived
  assert.deepEqual(w.refusalsOf(gap, change), ['predecessor-missing predecessors']);
  assert.deepEqual(w.refusalsOf(gap, yes), ['predecessor-missing predecessors']);
  assert.deepEqual(gap.order, records.map(w.id));
  const tooEarly = w.review([...records, change, second, yes]); // a record cannot stand on what comes after it
  assert.deepEqual([w.refusalsOf(tooEarly, change), w.refusalsOf(tooEarly, second), w.refusalsOf(tooEarly, yes)], [['predecessor-missing predecessors'], [], ['predecessor-missing predecessors']]);

  const elsewhere = w.revision([TERMS.price], { contract: 'ct-other' });
  const cases = [
    [w.record('proposal', 'ada', { revision: w.id(asked), replaces: null, deadline: AFTER, affected: [], approvers: [PARTY.provider] }, { predecessors: [w.id(asked)] }), ['reference-missing body.revision']], // a proposal is no revision
    [w.record('proposal', 'ada', { revision: w.id(second), replaces: w.id(elsewhere), deadline: AFTER, affected: [], approvers: [PARTY.provider] }), ['reference-missing body.replaces']], // another contract's revision
    [w.record('approval', 'ada', { proposal: w.id(first), party: PARTY.provider, override: null }), ['reference-missing body.proposal']],
    [w.record('rejection', 'ada', { proposal: w.id(change), party: PARTY.provider, why: 'for another contract' }, { contract: 'ct-other' }), ['reference-missing body.proposal']],
  ];
  const mixed = w.review([...records, second, change, elsewhere, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(mixed, record), want);
});

test('[I-5] history: a term id never comes back with another kind, and a withdrawal is a record that names what it withdraws', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted();
  const reused = w.revision([termWith(TERMS.price, { kind: 'update', says: { omitted: 'clears' } })], { replaces: first });
  const grandchild = w.revision([TERMS.writer], { replaces: first, name: 'drops the price' });
  const reusedLater = w.revision([TERMS.writer, termWith(TERMS.price, { kind: 'lifecycle', says: { deletion: 'soft', retention: 'bounded' } })], { replaces: grandchild });
  const sameKind = w.revision([termWith(TERMS.price, { says: { unit: 'EUR', scale: 0, rounding: 'none' } })], { replaces: first });
  const stranger = w.revision([termWith(TERMS.price, { kind: 'update', says: { omitted: 'clears' } })], { name: 'no ancestor in common' });
  const withdrawal = w.revision([], { replaces: first, status: 'withdrawn' });
  const floating = w.revision([], { status: 'withdrawn', name: 'withdraws nothing' });
  const history = w.review([...records, reused, grandchild, reusedLater, sameKind, stranger, withdrawal, floating]);
  assert.deepEqual(w.refusalsOf(history, reused), ['term-kind-reused body.terms']);
  assert.deepEqual(w.refusalsOf(history, reusedLater), ['term-kind-reused body.terms']); // two revisions back, the id is still taken
  assert.deepEqual(history.refused.map((row) => row.code).sort(), ['term-kind-reused', 'term-kind-reused', 'withdrawal-unanchored']);
  assert.deepEqual(w.refusalsOf(history, floating), ['withdrawal-unanchored predecessors']);
  // the withdrawal stands beside what it withdraws: nothing was deleted
  assert.equal([first, withdrawal, sameKind, stranger, grandchild].every((record) => Object.hasOwn(history.records, w.id(record))), true);
});

test('[I-5] history: a term id that two lines of ancestors gave two kinds is taken for both', () => {
  const w = treatyWorld();
  const asUpdate = termWith(TERMS.price, { kind: 'update', says: { omitted: 'clears' } });
  const [lineOne, lineTwo] = [w.revision([TERMS.price], { name: 'line one' }), w.revision([asUpdate], { name: 'line two' })];
  const below = (terms, parents, name) => w.record('contract-revision', 'ada', { name, provider: PARTY.provider, repository: null, path: null, status: 'active', terms, decisions: [] }, { predecessors: parents.map(w.id) });
  const apart = below([TERMS.writer], [lineOne, lineTwo], 'descends from both and leaves the id alone');
  const cases = [
    [below([TERMS.price], [lineOne, lineTwo], 'a'), ['term-kind-reused body.terms']],
    [below([TERMS.price], [lineTwo, lineOne], 'b'), ['term-kind-reused body.terms']], // the same two parents the other way round: the same answer
    [below([asUpdate], [lineOne, lineTwo], 'c'), ['term-kind-reused body.terms']],
    [below([asUpdate], [lineTwo, lineOne], 'd'), ['term-kind-reused body.terms']],
    [apart, []],
    [below([TERMS.writer, TERMS.price], [apart], 'a generation later'), ['term-kind-reused body.terms']],
    [below([TERMS.price], [lineOne], 'one line only'), []],
  ];
  const history = w.review([lineOne, lineTwo, ...cases.map(([record]) => record)]);
  for (const [record, want] of cases) assert.deepEqual(w.refusalsOf(history, record), want);
});

test('[I-13] order: the history is a list, and a record given twice is one record at its first place', () => {
  const w = treatyWorld();
  const { first, asked, records } = w.accepted();
  const second = w.revision([termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } })], { replaces: first });
  const change = w.proposal(second, { replaces: first });
  const yes = w.approval(change, PARTY.provider, 'ada');
  const history = w.review([...records, second, change, yes, records[0], change, yes]);
  assert.deepEqual([history.order, history.refused], [[...records, second, change, yes].map(w.id), []]);
  assert.deepEqual(Object.keys(history.records), history.order); // `order` is the history's; `records` is the same ones by id
  // the same records the other way round: each stands only on what is before it, so only the first revision, which stands on nothing, stands
  const backwards = w.review([yes, change, second, ...[...records].reverse()]);
  assert.deepEqual(backwards.order, [w.id(first)]);
  assert.deepEqual(backwards.refused.map((row) => `${row.index} ${row.code}`), [0, 1, 2, 3, 4, 5].map((index) => `${index} predecessor-missing`));
  // refused at its first place, standing at its second: the place is what is judged
  const again = w.review([asked, ...records]);
  assert.deepEqual([again.refused.map((row) => `${row.index} ${row.code}`), again.order], [['0 predecessor-missing'], records.map(w.id)]);
});

test('[I-13] order: shuffling the times of the records while keeping their order changes no answer of any rule', () => {
  const pin = (w, revision) => pinOn(revision, ['tm-price']);
  /** One story, every record stamped by `timeOf(n)`: an accepted first revision, a change overridden and its override ended, a rival under an override nobody ended,
   * and a proposal left waiting until its deadline is said reached. */
  const story = (timeOf) => {
    const w = treatyWorld();
    let n = 0;
    const at = () => ({ time: timeOf(n++) });
    const first = w.revision([TERMS.price, TERMS.writer], at());
    const asked = w.proposal(first, at());
    const second = w.revision([termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } })], { replaces: first, ...at() });
    const change = w.proposal(second, { replaces: first, approvers: [PARTY.provider, PARTY.shop], deadline: timeOf(n), ...at() });
    const shrunk = w.revision([TERMS.writer], { replaces: first, ...at() });
    const rival = w.proposal(shrunk, { replaces: first, ...at() });
    const third = w.revision([TERMS.price], { replaces: second, ...at() });
    const idle = w.proposal(third, { replaces: second, deadline: timeOf(n + 2), ...at() });
    const over = w.override(change, [PARTY.shop], { expires: timeOf(n + 1), ...at() });
    const kept = w.override(rival, [PARTY.provider], { expires: timeOf(n + 3), ...at() }); // no record ends this one
    const records = [first, asked, w.approval(asked, PARTY.provider, 'ada', at()), w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price)], at()), second, change, shrunk, rival,
      third, idle, w.approval(change, PARTY.provider, 'ada', at()), w.rejection(change, PARTY.shop, 'ben', at()), over, kept, w.expiry(idle, 'bot', at()), w.expiry(over, 'eve', at()),
      w.approval(change, PARTY.shop, 'mal', at()), w.expiry(over, 'ada', at())];
    const history = w.review(records);
    const answers = [history.order, history.refused, ...[asked, change, rival, idle].map((one) => treaty.proposalState(history, w.id(one))), treaty.summons(history, w.id(change)),
      treaty.pinState(history, pin(w, first)), treaty.pinState(history, pin(w, second))];
    // an id covers the time, so every id differs between two stampings: name each record by its place instead, and leave the stated times out
    const named = records.reduce((text, record, place) => text.replaceAll(w.id(record), `#${place}`), JSON.stringify(answers));
    return named.replaceAll(/"expires":"[^"]*"/g, '"expires":"-"');
  };
  const TIMES = ['1026-01-01T00:00:00Z', '2026-11-01T00:00:00Z', '2026-11-11T09:00:00Z', '2026-11-18T09:00:00Z', '2099-12-31T23:59:59Z'];
  const want = story(() => TIMES[2]);
  // the story says something: an ended override no longer covers the shop's no, a live one still covers, a deadline was said reached, two records were refused
  const SAID = [/"state":"rejected"/, /"state":"expired"/, /"ended":true/, /"ended":false/, /"index":16,"record":"#16","code":"role-missing"/, /"index":17,"record":"#17","code":"role-missing"/];
  for (const said of SAID) assert.match(want, said);
  let seed = 23;
  const draw = (below) => { seed = (seed * 48271) % 2147483647; return seed % below; };
  assert.equal(story((n) => TIMES[n % 5]), want); // rising
  assert.equal(story((n) => TIMES[4 - (n % 5)]), want); // falling: every record "older" than the one before it
  for (let round = 0; round < 12; round += 1) assert.equal(story(() => TIMES[draw(5)]), want);
});
