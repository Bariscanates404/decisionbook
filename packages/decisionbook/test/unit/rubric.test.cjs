// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A rubric row is one record: its data in contracts/rubric, its behaviour in core/rubric, so a row is added, replaced, switched off or
// taken out in one place each.
const test = require('node:test');
const assert = require('node:assert/strict');
const { RUBRIC, LEVELS, levelRows } = require('../../contracts/rubric.cjs');
const { ROWS } = require('../../core/rubric.cjs');

test('every rubric row has one behaviour record with its test, and no record stands without a row', () => {
  assert.deepEqual(Object.keys(ROWS).sort(), RUBRIC.map((row) => row.id).sort());
  assert.ok(Object.values(ROWS).every((row) => typeof row.holds === 'function'));
  assert.ok(Object.values(ROWS).every((row) => row.with === undefined || Object.hasOwn(ROWS, row.with)), 'a row it needs with it is a row');
});

test('a level asks exactly the rows with a floor at it, in the rubric\'s order', () => {
  for (const level of LEVELS) {
    assert.deepEqual(levelRows(level).map((row) => row.id), RUBRIC.filter((row) => Object.hasOwn(row.floor, level)).map((row) => row.id));
  }
  assert.deepEqual(levelRows('micro').map((row) => row.id), ['research', 'plan', 'questions', 'replaces', 'danger', 'contracts', 'method', 'confirm']);
  assert.deepEqual(LEVELS.map((level) => levelRows(level).find((row) => row.id === 'research').floor[level]), [1, 3, 5], 'no level goes without reading');
  // a method raises a floor or adds a row at a level, never lowers one
  const raised = levelRows('normal', { edges: { normal: 2 }, answers: { normal: 4 }, checks: { normal: 1 } });
  assert.deepEqual(raised.filter((row) => ['edges', 'answers', 'checks'].includes(row.id)).map((row) => [row.id, row.floor.normal]),
    [['checks', 1], ['edges', 2], ['answers', 4]]);
});
