// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A team's sources through the real bin and the hooks setup wires: an AI session's draft of the cards, a tool call's receipt, the look it
// lets the plan record; and a repository an earlier version wired, which hears of no tool call until it is updated.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { host: { draftsOf } } = require('@atlasbound/kit');
const { makeWorld, setupRepo, run, writeFiles, protect, fire, portRow, readSettings, textOrNone, SETTINGS } = require('./support.cjs');

const SAID = 'Our refund rules are in our Confluence, space PAY.';
const CARD = { id: 'payments-kb', name: 'Payments handbook', product: 'confluence', where: 'acme.example, space PAY', holds: 'refund rules', always: true, said: SAID, via: 'mcp:atlassian' };
const LOOK = { t: 'research', tool: 'source', source: 'payments-kb', state: 'found', asked: 'how a refund rounds', answer: 'half to even', ref: 'https://acme.example/1' };
const PLAN = { title: 'Refund rounding', why: 'a cent', kind: 'bug', success: 'half to even', level: 'normal',
  records: [{ t: 'research', tool: 'read', asked: 'the total', answer: 'one line', source: 'lib/refund.rb:1' }, LOOK] };

/** A repository setup wired, with an AI session `s1` in it: its verbs, its hooks and a draft it writes. */
function sourcesSession() {
  const world = makeWorld();
  const { repo } = setupRepo(world, { 'lib/refund.rb': 'x\n' });
  protect(repo);
  const verb = (...args) => run(world.bin, args, { cwd: repo, env: { CLAUDE_CODE_SESSION_ID: 's1' }, ai: true });
  const hook = (event, value, payload) => fire(repo, portRow(repo, event, value), { hook_event_name: event, session_id: 's1', cwd: repo, ...payload });
  const draft = (words, value) => {
    const folder = draftsOf('s1');
    writeFiles(repo, { [`${folder}draft.json`]: JSON.stringify(value) });
    return verb(...words, '--file', `${folder}draft.json`);
  };
  return { world, repo, verb, hook, draft };
}

test('a session names a source from a draft, the wired hook keeps a tool call\'s receipt, and the plan then takes the look', () => {
  const { repo, verb, hook, draft } = sourcesSession();
  hook('UserPromptSubmit', undefined, { prompt: SAID });
  const added = draft(['sources', 'add'], [CARD]);
  assert.equal(added.code, 0, added.err);
  assert.ok(added.out.includes('  here: through the MCP server atlassian\n'), added.out);
  assert.equal(textOrNone(repo, '.decisionbook/sources.json').includes('atlassian'), false);
  hook('PostToolUse', 'Read', { tool_name: 'Read', tool_input: { file_path: path.join(repo, 'lib/refund.rb') } });
  const early = draft(['decisionbook', 'new'], PLAN);
  assert.ok(early.code === 1 && early.err.includes('source-not-looked'), early.err);
  hook('PostToolUse', 'mcp__atlassian__search', { tool_name: 'mcp__atlassian__search', tool_input: {} });
  const made = draft(['decisionbook', 'new'], PLAN);
  assert.equal(made.code, 0, made.err);
  assert.ok(verb('doctor').out.includes('sources: payments-kb (through the MCP server atlassian)'));
});

test('a repository an earlier version wired hears no tool call of a source until update writes its rows again', () => {
  const { repo, verb } = sourcesSession();
  const rows = readSettings(repo);
  const heard = () => ['PostToolUse', 'PostToolUseFailure'].map((event) => Boolean(portRow(repo, event, 'mcp__atlassian__search')));
  assert.deepEqual(heard(), [true, true]);
  // the matchers 0.33.2 wrote: no MCP tool but a browser's, no WebFetch
  const older = (event) => rows.hooks[event].map((row) => ({ ...row, matcher: event === 'PostToolUse' ? 'Read|Edit|Write|MultiEdit|NotebookEdit|Bash|PowerShell' : 'Bash|PowerShell' }));
  fs.writeFileSync(path.join(repo, SETTINGS), JSON.stringify({ ...rows, hooks: { ...rows.hooks, PostToolUse: older('PostToolUse'), PostToolUseFailure: older('PostToolUseFailure') } }, null, 2));
  assert.deepEqual(heard(), [false, false]);
  assert.ok(verb('doctor').out.includes('fix: atlasbound update'));
  assert.equal(verb('update').code, 0);
  assert.deepEqual([heard(), readSettings(repo).hooks.PostToolUse.length], [[true, true], rows.hooks.PostToolUse.length], 'the older row is replaced, never doubled');
});
