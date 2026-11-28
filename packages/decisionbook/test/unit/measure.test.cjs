// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A plan's measures, folded from its own records: that it is measured work, the seconds to its first READY and to its first close, each
// gap once; none for a plan opened before measuring began or never READY, and one record of each kind however often it was stored.
const test = require('node:test');
const assert = require('node:assert/strict');
const { planMeasures } = require('../../core/measure.cjs');
const { foldPlan } = require('../../core/fold.cjs');

const SINCE = '2026-11-20T09:00:00.000Z';
const OPENED = '2026-11-21T10:00:00.000Z';
const planOpened = (at, ...records) => foldPlan([{ id: 'p1', at, title: 'Export rounding' }, ...records]);
const gapItem = (gap, status = 'evidence') => ({ t: 'item', kind: 'gap', gap, status, text: 'the rounding', source: 'src/a.js:1' });
const readyRecord = (at) => ({ t: 'ready', at });
const closeRecord = (at) => ({ t: 'closed', at });
const measuredKinds = (measures) => measures.map((m) => [m.kind, m.value]);

test('a plan\'s measures come from its own records: seconds to its first READY, each gap once, none before READY', () => {
  assert.deepEqual(planMeasures(planOpened(OPENED, gapItem('invalid-input')), SINCE), [], 'a draft yields none');
  const plan = planOpened(OPENED, gapItem('invalid-input'), gapItem('existing-data', 'asked'), gapItem('compat-rollout', 'na'),
    readyRecord('2026-11-21T10:12:30.000Z'), closeRecord('2026-11-21T11:00:00.000Z'));
  const measures = planMeasures(plan, SINCE);
  assert.deepEqual(measuredKinds(measures), [['work', 1], ['ready-seconds', 750], ['closed-seconds', 3600], ['gap', 1], ['gap', 1]],
    'a gap the plan says does not apply is no gap');
  assert.deepEqual(Object.keys(measures[0]), ['schema', 'event', 'plan', 'kind', 'value', 'unit', 'day', 'source', 'valid']);
  assert.deepEqual([...new Set(measures.map((m) => `${m.schema} ${m.plan} ${m.day} ${m.source} ${m.valid}`))],
    ['measurement/1 p1 2026-11-21 decisionbook-record/1 true']);
  assert.deepEqual(measures.map((m) => m.unit), ['plan', 'seconds', 'seconds', 'gap', 'gap']);
  assert.equal(new Set(measures.map((m) => m.event)).size, measures.length, 'each measure is its own event');
  assert.ok(measures.every((m) => /^[0-9a-f]{64}$/.test(m.event)));
  const back = planMeasures(planOpened(OPENED, readyRecord('2026-11-21T09:59:00.000Z')), SINCE).find((m) => m.kind === 'ready-seconds');
  assert.deepEqual([back.value, back.valid], [-60, false], 'a READY stamped before the opening (a clock set back) is kept, and never valid');
});

test('a plan opened before measuring began yields no measure, and a gap recorded four times is one gap', () => {
  assert.deepEqual(planMeasures(planOpened('2026-11-20T08:59:59.000Z', readyRecord(OPENED)), SINCE), [], 'a second before: nothing measured back');
  assert.deepEqual(planMeasures(planOpened(OPENED, readyRecord(OPENED)), null), [], 'measuring never began: none');
  assert.deepEqual(measuredKinds(planMeasures(planOpened(SINCE, readyRecord(SINCE)), SINCE)), [['work', 1], ['ready-seconds', 0]],
    'opened at the very moment it began: measured');
  const four = planOpened(OPENED, ...['asked', 'evidence', 'asked', 'evidence'].map((status) => gapItem('invalid-input', status)), readyRecord(OPENED));
  assert.equal(planMeasures(four, SINCE).filter((m) => m.kind === 'gap').length, 1);
});

test('a plan made READY twice or closed twice keeps one measure of each kind under the same event id', () => {
  const once = planOpened(OPENED, gapItem('tests-proof'), readyRecord('2026-11-21T10:05:00.000Z'), closeRecord('2026-11-21T10:30:00.000Z'));
  const twice = planOpened(OPENED, gapItem('tests-proof'), readyRecord('2026-11-21T10:05:00.000Z'), readyRecord('2026-11-21T10:20:00.000Z'),
    closeRecord('2026-11-21T10:30:00.000Z'), gapItem('tests-proof', 'asked'), closeRecord('2026-11-21T10:45:00.000Z'));
  assert.deepEqual(planMeasures(twice, SINCE), planMeasures(once, SINCE), 'the first READY and the first close hold: a repeat is the same record');
  assert.deepEqual(measuredKinds(planMeasures(twice, SINCE)), [['work', 1], ['ready-seconds', 300], ['closed-seconds', 1800], ['gap', 1]]);
});
