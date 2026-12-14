// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The rows DecisionBook keeps in the person's home, where two processes write at once or a plan's close has let sentences go.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bookWorld } = require('../../contract/world.cjs');
const { countTurns, spentOf } = require('../../steps/usage.cjs');
const { keepPrompt, promptsOf, sessionAdd, sessionRows } = require('../../steps/here.cjs');
const { letGo } = require('../../steps/closing.cjs');

const spentTurn = (at, tokens) => ({ at, model: 'claude-sonnet-5-5', speed: null, geo: null,
  usage: { input_tokens: tokens, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation_1h_input_tokens: 0 } });

test('two agents of one plan that end at once are both counted, and a turn counted before is counted once', () => {
  const io = bookWorld();
  const count = (source, phase, ...turns) => countTurns(io, 'p1', { source, phase, turns });
  const { readText } = io.home;
  io.home.readText = (key, opts) => { // the second agent ends between the first one's read of the file and its write
    const text = readText(key, opts);
    io.home.readText = readText;
    count('lens-2', 'review', spentTurn('2026-11-02T08:00:00.000Z', 30));
    return text;
  };
  count('lens-1', 'review', spentTurn('2026-11-02T08:00:00.000Z', 10));
  assert.equal(spentOf(io, 'p1', ['review']).in, 40);
  count('lens-1', 'review', spentTurn('2026-11-02T08:00:00.000Z', 10), spentTurn('2026-11-02T08:05:00.000Z', 5));
  count('s1', 'build', spentTurn('2026-11-02T09:00:00.000Z', 100));
  assert.deepEqual([spentOf(io, 'p1', ['review']).in, spentOf(io, 'p1', ['build', 'review']).in, spentOf(io, 'p1', ['plan']).in, spentOf(io, 'p2', ['plan'])],
    [45, 145, 0, {}], 'a phase that spent nothing is 0, a plan with nothing kept has no number');
});

test('a prompt whose sentences a close let go reads as one with none, and every other row of its session stays whole', async () => {
  const io = bookWorld();
  io.session = 's1';
  await keepPrompt(io, 's1', { as: 'task', text: 'The total is wrong. Keep the rows in order.' });
  sessionAdd(io, 's1', { t: 'phase', id: 'p1', phase: 'ready', said: 'kept' });
  assert.equal(promptsOf(io)[0].said.length, 2);
  letGo(io, 'p1');
  assert.deepEqual(promptsOf(io).map((row) => [row.as, row.said]), [['task', []]]);
  sessionAdd(io, 's1', { t: 'prompt', as: 'other' }); // a row an earlier version let go: it holds no list at all
  assert.deepEqual(promptsOf(io).at(-1).said, []);
  assert.equal(sessionRows(io, 's1').find((row) => row.phase === 'ready').said, 'kept');
});
