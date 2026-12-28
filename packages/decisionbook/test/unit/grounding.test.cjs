// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Which sources a work must look in, over tables: the files, the ids its words and branch hold, its level.
const test = require('node:test');
const assert = require('node:assert/strict');
const { groundingOf } = require('../../core/grounding.cjs');

const WORK = { files: [], texts: [], level: 'normal' };
const isAsked = (card, work) => groundingOf([card], { ...WORK, ...work }).duties.length === 1;

test('an id is held by its prefix and a number, in any case, never inside a longer word or by the prefix alone', () => {
  const card = { when: { prefixes: ['PAY-'] } };
  const rows = [['fix PAY-12 today', true], ['pay-12-export-cap', true], ['(PAY-7)', true], ['REPAY-12', false], ['the PAY- project', false], ['PAY-DAY', false],
    ['PAY-x then PAY-3', true], ['PAYをPAY-4で直す', true], ['', false]];
  assert.deepEqual(rows.filter(([text, held]) => isAsked(card, { texts: [text] }) !== held), []);
  assert.equal(isAsked(card, { texts: [null, 'PAY-1'] }), true, 'a detached HEAD has no branch');
});

test('a card is a duty by its paths at every level, by always from normal work on, and by nothing else', () => {
  const paths = { when: { paths: ['src/payments/**'] } };
  const rows = [[paths, { files: ['src/payments/a.js'], level: 'micro' }, true], [paths, { files: ['src/payments/**'] }, true], [paths, { files: ['src/pay.js'] }, false],
    [{ always: true }, { level: 'micro' }, false], [{ always: true }, {}, true], [{ always: true }, { level: 'critical' }, true], [{}, { files: ['a'], texts: ['PAY-1'] }, false]];
  assert.deepEqual(rows.filter(([card, work, asked]) => isAsked(card, work) !== asked), []);
});
