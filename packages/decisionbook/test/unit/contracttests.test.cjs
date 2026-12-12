// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The rules of the tests bound to contract terms, in memory: the file's rows read line by line, how a binding asked stands among them,
// what a work owes for the files it changed, and a term's one state from the runs kept for its command on a tree.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bindingAsked, commandNamesTest, testsOrdered, testsUnbound, boundOwnerKey, boundOrphans, boundTermsJudged, boundTermsFail,
  boundTermsCounted } = require('../../core/contracttests.cjs');
const { TESTS, testsRead, testsText } = require('../../contracts/contracttests.cjs');
const { contractsOwed } = require('../../steps/contractowed.cjs');
const { pinnedWorld, pinnedAt, providerOf, contractCardOf, TERMS } = require('../../contract/pinned.cjs');

const CARD_ROW = { card: 'payments/payment-completed', term: 'event.payment-completed', command: 'npm run contract:event', file: 'test/pay.test.js' };
const PIN_ROW = { pin: 'booking.ct-price', term: 'tm-minor-units', command: 'npm run contract:price', file: 'test/price.test.js', revision: 'sha256:r1' };

test('the file of bound tests is read a row a line: a line that is no row is named by its number and costs no other', () => {
  const rows = testsOrdered([PIN_ROW, CARD_ROW, { ...CARD_ROW, term: 'at-least-once' }]);
  assert.deepEqual(rows.map((row) => row.term), ['at-least-once', 'event.payment-completed', 'tm-minor-units']);
  assert.deepEqual([testsRead(testsText(rows)), testsRead(null), testsRead(testsText([CARD_ROW, CARD_ROW])).rows.length],
    [{ rows, refused: [] }, { rows: [], refused: [] }, 1], 'a row a merge wrote twice is one');
  const line = (row) => testsText([row]);
  const torn = ['<<<<<<< ours\n', line(CARD_ROW), '{"schema":"other/1","card":"a/b","term":"t","command":"c","file":"f"}\n', line({ ...CARD_ROW, pin: 'p' }),
    line({ term: 't', command: 'c', file: 'f' }), line({ ...CARD_ROW, command: 7 }), line({ ...CARD_ROW, command: 'run\nmore' }),
    line({ ...CARD_ROW, file: 't‮.js' }), line({ ...CARD_ROW, command: 'x'.repeat(201) }), line(PIN_ROW)].join('');
  assert.deepEqual(testsRead(torn), { rows: [CARD_ROW, PIN_ROW], refused: [1, 3, 4, 5, 6, 7, 8, 9] });
});

test('a term\'s first binding is new, the same again the same, another command or file taken; unbinding takes each row out', () => {
  assert.deepEqual([bindingAsked([PIN_ROW], CARD_ROW), bindingAsked([CARD_ROW], { ...CARD_ROW }), bindingAsked([CARD_ROW], { ...CARD_ROW, command: 'true' }),
    bindingAsked([CARD_ROW], { ...CARD_ROW, file: 'test/other.js' }), bindingAsked([CARD_ROW], { ...CARD_ROW, card: 'payments/refunds' })],
  ['new', 'same', 'taken', 'taken', 'new']);
  const twice = [CARD_ROW, { ...CARD_ROW, command: 'npm run other' }, PIN_ROW];
  assert.deepEqual([testsUnbound(twice, boundOwnerKey(CARD_ROW), CARD_ROW.term), testsUnbound(twice, boundOwnerKey(PIN_ROW), CARD_ROW.term).length], [[PIN_ROW], 3]);
  assert.deepEqual(['true', 'echo event.payment-completed', 'npm test -- event.payment-completed', 'node --test test/pay.test.js', 'node --test ./test/pay.test.js',
    'cat test/pay.test.jsx'].map((command) => commandNamesTest(command, CARD_ROW)), [false, false, false, true, true, false], 'one of its words is the test file');
  assert.deepEqual(boundOrphans([CARD_ROW, PIN_ROW, { ...CARD_ROW, term: 'gone' }], new Map([[boundOwnerKey(CARD_ROW), [CARD_ROW.term]]])).map((row) => row.term),
    ['tm-minor-units', 'gone'], 'a row whose pin or term is gone');
});

test('a work owes the bound commands of the cards and pins the files it changed cross, a card or pin file itself among them', () => {
  const pricing = providerOf();
  const pin = pinnedAt(pricing, pricing.revise([TERMS.minor]), { here: true });
  const refunds = contractCardOf({ contract: 'refund-requested', scope: ['src/**/*.proto', 'src/refunds/*.js'] });
  const io = pinnedWorld({ pins: { 'booking.ct-price': pin }, files: { 'contracts/payments/payment-completed.card.json': JSON.stringify(contractCardOf()),
    'contracts/payments/refund-requested.card.json': JSON.stringify(refunds), 'contracts/payments/torn.card.json': '{',
    [TESTS]: testsText([CARD_ROW, { ...CARD_ROW, card: 'payments/refund-requested', command: 'npm run contract:refund' },
      { ...CARD_ROW, card: 'payments/gone', command: 'npm run contract:gone' }, PIN_ROW]) } });
  const owed = (...names) => contractsOwed(io, names);
  assert.deepEqual([owed('src/payments/pay.js').commands, owed('apps/booking/price.js').commands, owed('apps/booking/price.js', 'src/payments/a/b.js').commands,
    owed('src/report/export.js', 'docs/a.md', 'src/refunds/deep/a.js').commands, owed('src/refunds/a.js').commands, owed('src/api/v1/pay.proto').commands],
  [['npm run contract:event'], ['npm run contract:price'], ['npm run contract:event', 'npm run contract:price'], [], ['npm run contract:refund'],
    ['npm run contract:refund']], 'an exact match of a changed file against a scope glob or a consumer path, never a glob\'s stem');
  assert.deepEqual([owed('contracts/payments/payment-completed.card.json').commands, owed('contracts/payments/gone.card.json').commands,
    owed('.treaty/pins/booking.ct-price.json').commands, owed('src/report/export.js').held],
  [['npm run contract:event'], ['npm run contract:gone'], ['npm run contract:price'], []], 'a card or pin file the work changed or removed is crossed');
  assert.deepEqual(owed('contracts/payments/torn.card.json').held,
    ['contracts/payments/torn.card.json is no contract card (card-malformed: not valid JSON): fix the card, atlasbound decisionbook contract draft contracts/payments/torn.card.json names the field']);
});

test('a term\'s state is its command\'s newest kept run on the tree it is judged on: one on a tree that moved counts nothing', () => {
  const terms = ['green', 'red', 'moved-tree', 'unbound', 'decided', 'schema', 'merged'].map((id) => ({ id, kind: id === 'decided' ? 'decision' : 'event' }));
  const tests = ['green', 'red', 'moved-tree', 'schema', 'merged', 'merged'].map((term, at) => ({ card: 'a/b', term, command: `run ${term} ${at}`, file: 't.js', tree: 'now', confirm: null }));
  const runs = [{ command: 'run green 0', green: false, tree: 'now' }, { command: 'run green 0', green: true, tree: 'now' },
    { command: 'run red 1', green: true, tree: 'now' }, { command: 'run red 1', green: false, tree: 'now' },
    { command: 'run moved-tree 2', green: true, tree: 'before' }, { command: 'run schema 3', green: true, tree: 'now' }];
  const card = { terms: boundTermsJudged(terms, { tests, runs, moved: [{ term: 'schema', path: 'schemas/a.json' }] }) };
  assert.deepEqual(card.terms.map((term) => [term.id, term.state, term.command]), [['green', 'verified', 'run green 0'], ['red', 'broken', 'run red 1'],
    ['moved-tree', 'not-run', 'run moved-tree 2'], ['unbound', 'no-test', null], ['decided', 'no-test', null], ['schema', 'schema-moved', 'run schema 3'],
    ['merged', 'bound-twice', 'run merged 4 ; run merged 5']]);
  const pinned = (revision) => ({ terms: boundTermsJudged([{ id: 'green', kind: null }], { tests: [{ ...tests[0], revision: 'sha256:r1' }], runs, revision }) });
  assert.deepEqual([pinned('sha256:r1').terms[0].state, pinned('sha256:r2').terms[0].state, pinned('sha256:r2').terms[0].bound], ['verified', 'stale', 'sha256:r1']);
  // a plan's judgement is its close's: a command the close still waits for is not proven whatever its newest run on the tree says
  const planned = boundTermsJudged(terms.slice(0, 2), { tests, runs, unproven: ['run green 0', 'run red 1'] }).map((term) => term.state);
  assert.deepEqual([planned, boundTermsJudged(terms.slice(0, 1), { tests, runs: [], unproven: [] })[0].state], [['not-run', 'broken'], 'verified']);
  assert.deepEqual([boundTermsCounted([card, pinned('sha256:r2')]), boundTermsFail([card]), boundTermsFail([pinned('sha256:r2'), { terms: card.terms.slice(2, 5) }])],
    [{ terms: 8, proven: 1, broken: 1, moved: 1, unrun: 1, untested: 2, stale: 1, twice: 1, unconfirmed: 0, changed: 0 }, true, false], 'not run, no test, stale pass');
});
