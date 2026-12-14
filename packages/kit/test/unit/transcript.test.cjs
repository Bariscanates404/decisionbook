// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// kit's one reading of a host's transcript: one thread's assistant rows (no synthetic model), each with its model, its usage as
// numbers, its time, its text and the tools it called; a torn line, a cut first line and any other row are no row. The main thread is
// the rows of no side chain; a subagent's own transcript is its side chain alone.
const test = require('node:test');
const assert = require('node:assert/strict');
const { transcript: { mainTurns, agentTurns } } = require('@atlasbound/kit');

test('the main thread\'s assistant rows with model, usage, time and text; a sidechain, a synthetic or a torn row are none', () => {
  const rows = ['ype":"assistant","message":{"model":"cut"}}', // the cut first line of a tail read
    JSON.stringify({ type: 'user', message: { content: 'hello' } }),
    JSON.stringify({ type: 'assistant', timestamp: '2026-11-01T09:00:00.000Z', effort: 'high', message: { model: 'claude-opus-5-5',
      usage: { input_tokens: 3, cache_read_input_tokens: 40, output_tokens: '7', cache_creation_input_tokens: 9, speed: 'fast',
        inference_geo: 'us', cache_creation: { ephemeral_1h_input_tokens: 9, ephemeral_5m_input_tokens: 0 } },
      content: [{ type: 'text', text: 'done' },
        { type: 'tool_use', name: 'Edit' }] } }),
    JSON.stringify({ type: 'assistant', isSidechain: true, message: { model: 'claude-haiku-5', content: [] } }),
    JSON.stringify({ type: 'assistant', message: { model: '<synthetic>', content: [{ type: 'text', text: 'no' }] } }),
    '{"type":"assistant", torn'];
  assert.deepEqual(mainTurns(rows.join('\n')), [{ model: 'claude-opus-5-5', at: '2026-11-01T09:00:00.000Z', texts: ['done'],
    tools: [{ name: 'Edit', input: {} }], speed: 'fast', geo: 'us', effort: 'high',
    usage: { input_tokens: 3, output_tokens: 7, cache_read_input_tokens: 40, cache_creation_input_tokens: 9, cache_creation_1h_input_tokens: 9 } }]);
  assert.deepEqual(mainTurns(''), []);
  assert.deepEqual(mainTurns(JSON.stringify({ type: 'assistant', message: { content: 'plain' } })),
    [{ model: null, usage: null, speed: null, geo: null, effort: null, at: null, texts: [], tools: [] }], 'a row of no model and no usage says so, never a guess');
});

test('a subagent\'s own transcript: its side-chain rows and the Skill call that loaded a skill; the main thread reads none', () => {
  // the shape of a subagent's transcript as the host writes it: every row a side chain of its agent
  const row = (content) => JSON.stringify({ type: 'assistant', isSidechain: true, agentId: 'a1', timestamp: '2026-11-01T09:00:00.000Z',
    message: { model: 'claude-opus-5-5', content } });
  const text = [JSON.stringify({ type: 'user', isSidechain: true, agentId: 'a1', message: { content: 'review' } }),
    row([{ type: 'tool_use', name: 'Skill', input: { skill: 'bug-hunt' } }]), row([{ type: 'text', text: 'VERDICT: PASS' }])].join('\n');
  assert.deepEqual(agentTurns(text).map((turn) => [turn.model, turn.tools, turn.texts]), [
    ['claude-opus-5-5', [{ name: 'Skill', input: { skill: 'bug-hunt' } }], []], ['claude-opus-5-5', [], ['VERDICT: PASS']]]);
  assert.deepEqual(mainTurns(text), [], 'a side chain is no main-thread row');
  assert.deepEqual(agentTurns(JSON.stringify({ type: 'assistant', message: { model: 'claude-opus-5-5', content: [] } })), [],
    'a main-thread row is no row of an agent');
});
