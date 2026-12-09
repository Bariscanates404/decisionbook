// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// One write's standing (steps/held): the plan it moves on one held record at a time is the fold of the file its commit leaves, each
// record on its own line, whenever the plan was first read; and what the file held before the write stays as it was.
const test = require('node:test');
const assert = require('node:assert/strict');
const { SCHEMA, storedLine, planFile } = require('../../contracts/shapes.cjs');
const { foldPlan } = require('../../core/fold.cjs');
const { writeNew, writeTo, hold, heldPlan } = require('../../steps/held.cjs');
const store = require('../../steps/store.cjs');

const STAMP = '2026-11-02T06:00:00.000Z';
const PLAN = { schema: SCHEMA, t: 'plan', id: 'p1', title: 'Round the fee once', why: 'fees are off by a cent', branch: 'main', head: null };
const FILED = [PLAN, { t: 'link', rel: 'plans', to: 'file:src/fee.js', why: 'the rounding' }, { t: 'confirm', by: 'Amy', said: 'Yes.' }];
const SENT = [{ t: 'item', kind: 'step', order: 1, file: 'src/fee.js', change: 'round once', verify: 'node --test' },
  { t: 'assumption', text: 'fees stay integers', why: 'the ledger' },
  { t: 'item', kind: 'step', order: 1, file: 'src/fee.js', change: 'round half up, once', verify: 'node --test' },
  { t: 'decision', key: 'fee.rounding', value: 'half up', why: 'the ledger rounds so', by: 'ai' }];
const storedText = (records) => records.map((record) => storedLine(record, STAMP)).join('');
/** A repository that holds `text` as the plan's file (null: none), and the clock a write stamps with. */
const planFiled = (text) => ({ fs: { readText: (key) => (key === planFile(PLAN.id) ? text : null) }, clock: { now: () => STAMP } });
/** The fold of the file as the commit leaves it: its text, ended, then the lines the write holds. */
function written(text, write) {
  const { rows, refused, lines } = store.rowsIn(PLAN.id, `${text ?? ''}${store.lineEnd(text ?? '')}${write.lines.join('')}`);
  return foldPlan(rows, refused, lines);
}

test('the plan a write moves on, one held record at a time, is the fold of the file its commit leaves', () => {
  const whole = storedText(FILED);
  const cut = `${whole}{"t":"note","text":"cut of`; // a last line left without its end: named, never glued onto
  for (const [text, line] of [[whole, 7], [cut, 8]]) {
    const io = planFiled(text);
    const write = writeTo(io, PLAN.id);
    SENT.forEach((record) => hold(io, write, record));
    assert.deepEqual(heldPlan(io, write).view, written(text, write));
    const { view } = heldPlan(io, write);
    assert.deepEqual([view.steps.map((step) => step.change), view.amended, view.decisions.map((d) => d.line), write.filed.view.steps],
      [['round half up, once'], ['step', 'step'], [line], []],
      'a step written again replaces it; a change after the yes is kept; a record is on its own line; the file\'s plan is as it was');
  }
  assert.deepEqual(heldPlan(planFiled(cut), writeTo(planFiled(cut), PLAN.id)).view.refused.map((one) => one.line), [4]);
  assert.throws(() => writeTo(planFiled(null), PLAN.id), { code: 'plan-unknown' }, 'a plan that is not here is refused before any record');
});

test('a new plan is read from the records held when it is first asked for, and moved on from there', () => {
  const [early, late] = [1, 3].map((asked) => {
    const io = planFiled(null);
    const write = writeNew(PLAN.id);
    [...FILED, ...SENT].forEach((record, i) => {
      hold(io, write, record);
      if (i + 1 >= asked) heldPlan(io, write);
    });
    return [heldPlan(io, write).view, written(null, write)];
  });
  assert.deepEqual(early[0], early[1]);
  assert.deepEqual(late[0], early[0]);
});
