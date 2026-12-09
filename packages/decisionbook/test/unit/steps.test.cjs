// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A trace step is named once: a row of the verb and handler table, or a step that records itself (contracts/codes STEP). The vocabulary a
// trace accepts and the steps telemetry declares (contracts/telemetry.json, which the server checks) are the same set.
const test = require('node:test');
const assert = require('node:assert/strict');
const { vocabulary } = require('../../run/verbs.cjs');
const { steps: declared } = require('../../contracts/telemetry.json');

test('every step a trace accepts is declared to telemetry, once, and every declared step is one this package records', () => {
  assert.equal(new Set(vocabulary.steps).size, vocabulary.steps.length, 'each step once');
  assert.deepEqual([...vocabulary.steps].sort(), Object.keys(declared).sort());
});
