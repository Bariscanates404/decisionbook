// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The consumer's side. Onboarding compares what a consumer assumes with what the provider promises, term by term; a proposal
// summons the consumers it affects; a pin says whether what was agreed is still what is accepted, and says unknown when it cannot tell. Black box.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treatyWorld, treaty, CONTRACT, PARTY, TERMS, termWith, pinOn } = require('./world.cjs');

const CHEAPER = termWith(TERMS.price, { says: { ...TERMS.price.says, scale: 0 } });
const ADDED = { id: 'tm-gone', kind: 'lifecycle', says: { deletion: 'soft', retention: 'bounded' }, text: 'a deleted offer is kept for a bounded time', check: null };

test('[I-9] onboarding: a reliance is compared with a revision term by term, and a disagreement is a code', () => {
  const w = treatyWorld();
  const { first } = w.accepted();
  const agrees = w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price), w.relies('as-2', TERMS.writer), w.relies('as-3', TERMS.omitted)]);
  assert.deepEqual(treaty.disagreements(agrees, first), []);
  const differs = w.reliance(PARTY.shop, 'ben', [
    w.relies('as-1', TERMS.price, { says: { unit: 'EUR', scale: 0, rounding: 'half-up' } }), // reads 1234 as 1234, where the provider means 12.34
    w.relies('as-2', TERMS.writer, { kind: 'identity', says: { owner: 'consumer' } }),
    w.relies('as-3', TERMS.omitted, { says: { omitted: 'clears' } }),
    w.relies('as-4', ADDED),
    w.relies('as-5', TERMS.writer),
  ]);
  const found = treaty.disagreements(differs, first);
  assert.deepEqual(found, [
    { code: 'relied-meaning-differs', term: 'tm-price', assumption: 'as-1', fields: ['rounding', 'scale'] },
    { code: 'relied-kind-differs', term: 'tm-writer', assumption: 'as-2', fields: ['kind'] },
    { code: 'relied-meaning-differs', term: 'tm-omit', assumption: 'as-3', fields: ['omitted'] },
    { code: 'relied-term-missing', term: 'tm-gone', assumption: 'as-4', fields: [] },
  ]);
  assert.doesNotMatch(JSON.stringify(found), /EUR|half-up|clears|minor units/); // names and ids, never what a term says
  assert.equal(found.every((row) => treaty.codes.isCode(row.code)), true);
});

test('[I-10] summons: a change to a relied-on term summons the provider owner and the consumers relying on it', () => {
  const run = (lightAdditions, terms, proposalOptions = {}) => {
    const w = treatyWorld({ lightAdditions });
    const { first, records } = w.accepted();
    const shopOld = w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price), w.relies('as-2', TERMS.omitted)]);
    const shopNow = w.reliance(PARTY.shop, 'ben', [w.relies('as-1', TERMS.price)], { predecessors: [w.id(shopOld)] }); // the shop stopped relying on the omitted-field rule
    const depot = w.reliance(PARTY.depot, 'cem', [w.relies('as-7', TERMS.omitted)], { predecessors: [w.id(shopNow)] }); // naming the shop's reliance replaces nothing of the shop's
    const next = w.revision(terms, { replaces: first });
    const asked = w.proposal(next, { replaces: first, ...proposalOptions });
    const history = w.review([...records, shopOld, shopNow, depot, next, asked]);
    return { w, asked, history, refusals: w.refusalsOf(history, asked), summons: () => treaty.summons(history, w.id(asked)) };
  };
  assert.deepEqual(run(false, [CHEAPER, TERMS.writer, TERMS.omitted]).summons(),
    { delta: { added: [], changed: ['tm-price'], removed: [] }, affected: [PARTY.shop], approvers: [PARTY.provider, PARTY.shop] });
  assert.deepEqual(run(false, [TERMS.price, TERMS.writer]).summons(), // the shop's newer reliance replaced its older one: only the depot still relies on what is removed
    { delta: { added: [], changed: [], removed: ['tm-omit'] }, affected: [PARTY.depot], approvers: [PARTY.provider, PARTY.depot] });
  assert.deepEqual(run(false, [CHEAPER, TERMS.writer]).summons().approvers, [PARTY.provider, PARTY.shop, PARTY.depot]); // the provider, then the affected by id
  const additionOnly = [TERMS.price, TERMS.writer, TERMS.omitted, ADDED];
  assert.deepEqual(run(false, additionOnly).summons(), { delta: { added: ['tm-gone'], changed: [], removed: [] }, affected: [], approvers: [PARTY.provider] });
  const light = run(true, additionOnly, { approvers: [] });
  assert.deepEqual([light.refusals, light.summons().approvers], [[], []]);
  const lightState = treaty.proposalState(light.history, light.w.id(light.asked));
  assert.deepEqual([lightState.state, lightState.needs, lightState.exception], ['approved', [], false]); // approved by the policy the proposal carries, nobody summoned
  assert.deepEqual(run(true, [CHEAPER, TERMS.writer, TERMS.omitted, ADDED]).summons().approvers, [PARTY.provider, PARTY.shop]); // the light policy covers additions only

  // a proposal cannot write the provider owner out of a change that is more than additions
  assert.deepEqual(run(false, additionOnly, { approvers: [] }).refusals, ['proposal-understates body.approvers']);
  assert.deepEqual(run(true, [CHEAPER, TERMS.writer, TERMS.omitted], { approvers: [PARTY.shop] }).refusals, ['proposal-understates body.approvers']);
  assert.throws(() => run(false, additionOnly, { approvers: [] }).summons(), { code: 'proposal-not-in-history' });
  const lightWorld = treatyWorld({ lightAdditions: true }); // a first revision adds everything, and is still never light: a contract does not begin with nobody
  const begun = lightWorld.revision([TERMS.price]);
  const unasked = lightWorld.proposal(begun, { approvers: [] });
  assert.deepEqual(lightWorld.refusalsOf(lightWorld.review([begun, unasked]), unasked), ['proposal-understates body.approvers']);
});

test('[I-11] pin: current, drifted by the relied terms that changed, withdrawn; and unknown when the history cannot say', () => {
  const w = treatyWorld();
  const { first, records } = w.accepted();
  const pin = pinOn(first, ['tm-price', 'tm-writer']);
  assert.deepEqual(treaty.pinState(w.review(records), pin), { state: 'current', changed: [] });

  const second = w.revision([CHEAPER, TERMS.writer, ADDED], { replaces: first });
  const change = w.proposal(second, { replaces: first });
  const pendingOnly = w.review([...records, second, change]);
  assert.deepEqual(treaty.pinState(pendingOnly, pin), { state: 'current', changed: [] }); // a proposal is not an acceptance
  const approvedOnly = w.review([...records, second, change, w.approval(change, PARTY.provider, 'ada')]);
  assert.deepEqual(treaty.pinState(approvedOnly, pin), { state: 'current', changed: [] }); // nor is an approval: only an acceptance record moves what is accepted
  const moved = w.review([...records, second, change, ...w.acceptedBy(change, second)]);
  assert.deepEqual(treaty.pinState(moved, pin), { state: 'drifted', changed: ['tm-price'] });
  assert.deepEqual(treaty.pinState(moved, pinOn(first, ['tm-omit', 'tm-writer'])), { state: 'drifted', changed: ['tm-omit'] }); // a removed term changed
  assert.deepEqual(treaty.pinState(moved, pinOn(first, ['tm-writer'])), { state: 'drifted', changed: [] }); // behind, but nothing it relies on moved
  assert.deepEqual(treaty.pinState(moved, pinOn(second, ['tm-price'])), { state: 'current', changed: [] });

  const gone = w.revision([], { replaces: second, status: 'withdrawn' });
  const withdraw = w.proposal(gone, { replaces: second });
  const withdrawn = w.review([...records, second, change, ...w.acceptedBy(change, second), gone, withdraw, ...w.acceptedBy(withdraw, gone)]);
  assert.deepEqual(treaty.pinState(withdrawn, pin), { state: 'withdrawn', changed: [] });
  assert.equal(Object.hasOwn(withdrawn.records, w.id(first)), true); // the withdrawn contract's history is all still there

  assert.deepEqual(treaty.pinState(w.review([]), pin), { state: 'unknown', code: 'history-missing' });
  assert.deepEqual(treaty.pinState(w.review([first]), pin), { state: 'unknown', code: 'history-missing' }); // the revision is there, its acceptance is not
  assert.deepEqual(treaty.pinState(moved, { ...pin, contract: 'ct-other' }), { state: 'unknown', code: 'history-missing' });
  assert.deepEqual(treaty.pinState(moved, pinOn(gone, [])), { state: 'unknown', code: 'pin-not-in-history' });
  for (const bad of [{ ...pin, revision: 'latest' }, { ...pin, revision: w.id(first).slice(7) }, { contract: CONTRACT, terms: [] }, { ...pin, terms: 'all' }, null]) {
    assert.throws(() => treaty.pinState(moved, bad), { code: 'contract-pin-invalid' }); // no "latest", no range: a pin names one revision
  }

  // an override alone accepts nothing; an acceptance that rests on one is an acceptance, signed by the escalation role, and the pin moves with it
  const over = w.override(change, [PARTY.provider]);
  const forced = [...records, second, change, over];
  assert.deepEqual(treaty.pinState(w.review(forced), pin), { state: 'current', changed: [] });
  assert.deepEqual(treaty.pinState(w.review([...forced, w.acceptance(change, second, [over], 'eve')]), pin), { state: 'drifted', changed: ['tm-price'] });
});
