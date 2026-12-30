// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Where the context rule says a text: each item goes to the reader it is for, whatever its words.
const test = require('node:test');
const assert = require('node:assert/strict');
const { sayNow } = require('../../core/said.cjs');

test('an item for the agent and a line for the person with the same words each reach their own reader', () => {
  const said = sayNow(new Map(), [{ text: 'off' }, { text: 'no', reason: true }, { text: 'off', person: true }]);
  assert.deepEqual([said.texts, said.plain, said.reasons, said.n], [['off'], ['off'], ['no'], { items: 3, said: 3, short: 0 }]);
});
