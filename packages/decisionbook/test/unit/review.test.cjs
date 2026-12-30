// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a review is asked to look at first, and whose word asks for one: a name counts where it stands whole.
const test = require('node:test');
const assert = require('node:assert/strict');
const { reviewPack } = require('../../core/review.cjs');
const { stepsRun } = require('../../core/reviewsteps.cjs');
const { STATE } = require('../../contracts/line.cjs');
const METHOD = require('../../contracts/method.json');

const personLine = (key, more = {}) => ({ plan: 'p1', line: 2, key, value: 'v1', said: 'v1', by: 'Amy', state: STATE.live, supersedes: [], keeps: [], ...more });

test('a decision whose key only stands inside a longer word of a check is one no check names', () => {
  const view = { id: 'p1', title: 'Seats', shapes: [], checks: [{ id: 'AC-1', text: 'the capacity is shown' }, { id: 'AC-2', text: 'seat.max holds' }],
    decisions: [personLine('cap'), personLine('seat.max')] };
  const pack = reviewPack(view, { names: [], lost: false }, [{ step: 'decisions-diff' }, 1]);
  assert.ok(pack.some((line) => line.endsWith('decisions no check names: cap')), pack.join('\n'));
});

test('a review step asked for by its id runs where the person\'s words name it whole, in any case', () => {
  const runs = (said) => stepsRun({ level: { level: 'normal' }, method: { method: { review: [{ step: 'bug-hunt', when: 'asked' }] } },
    decisions: [personLine(METHOD.asked, { value: 'bug-hunt', said })] }).length;
  assert.deepEqual(['Bug-Hunt please.', 'bug-huntを実行', 'no bug-hunting here', 'my-bug-hunt'].map(runs), [1, 1, 0, 0]);
});
