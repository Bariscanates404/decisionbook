// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Through the real bin and its hooks, in a git repository with nothing protected: a contract finding writes its cards and changes no
// code, until the session opens the plan of the contract tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, run, setupRepo, tmp, fire, portRow, hookDecisionOf } = require('./support.cjs');

const WORLD = makeWorld();
const SERVER = "app.get('/cart/:id', (req, res) => res.json(cart));\n";
const PLAN = JSON.stringify({ title: 'contract tests for cart', why: 'a card on paper catches nothing', success: 'each typed term has a test',
  kind: 'refactor', level: 'micro', records: [{ t: 'research', tool: 'read', asked: 'the cart', answer: 'one route', source: 'cart/server.js:1' }] });

function cartRepo() {
  const { repo } = setupRepo(WORLD, { 'cart/server.js': SERVER });
  const HOME = tmp('finding-home-');
  const said = (event, value, payload, session = 'finds') => fire(repo, portRow(repo, event, value),
    { session_id: session, cwd: repo, hook_event_name: event, ...payload }, { HOME });
  const asks = (tool, input, session) => hookDecisionOf(said('PreToolUse', tool, { tool_name: tool, tool_input: input }, session));
  const writes = (file, session) => asks('Write', { file_path: path.join(repo, file), content: '{}\n' }, session);
  return { repo, HOME, said, asks, writes };
}

test('a yes to a proposed answer writes the cards and changes no code; the plan of the contract tests opens the code again', () => {
  const { repo, HOME, said, asks, writes } = cartRepo();
  const server = path.join(repo, 'cart/server.js');
  /** The AI's Edit of the server as the host makes it: the file changes only where the gate did not refuse. */
  const edits = () => {
    const answer = asks('Edit', { file_path: server, old_string: 'cart)', new_string: 'cart.total)' });
    if (answer.permissionDecision !== 'deny') fs.writeFileSync(server, SERVER.replace('cart)', 'cart.total)'));
    return answer;
  };
  said('SessionStart', '', { source: 'startup' });
  said('PostToolUse', 'Skill', { tool_name: 'Skill', tool_input: { skill: 'decisionbook-contracts', args: 'contracts cart' } });
  said('UserPromptSubmit', '', { prompt: 'take the answer you proposed' });
  const refused = edits();
  assert.deepEqual([refused.permissionDecision, fs.readFileSync(server, 'utf8')], ['deny', SERVER]);
  for (const words of ['contract-finding-code: cart/server.js: ', 'only contract cards', 'atlasbound decisionbook new', 'a new session']) {
    assert.ok(refused.permissionDecisionReason.includes(words), words);
  }
  for (const command of ["sed -i '' s/cart/basket/ cart/server.js", 'echo x >> cart/server.js', 'rm cart/server.js']) {
    assert.equal(asks('Bash', { command }).permissionDecision, 'deny', command);
  }
  for (const file of ['contracts/cart/read.card.json', '.atlasbound/drafts/read.card.json']) assert.deepEqual(writes(file), writes(file, 'other'), file);

  assert.equal(run(WORLD.bin, ['decisionbook', 'new', PLAN, '--target', repo], { env: { CLAUDE_CODE_SESSION_ID: 'finds', HOME } }).code, 0);
  assert.deepEqual([writes('cart/server.test.js'), edits()], [{}, {}], 'the test file, and the break of its red proof');
});

test('a contracts skill the person types begins the finding too', () => {
  const { said, writes } = cartRepo();
  assert.deepEqual(writes('web.js'), {});
  said('UserPromptSubmit', '', { prompt: '/decisionbook-contracts cart' }); // the host runs no Skill tool for a typed skill
  assert.equal(writes('web.js').permissionDecision, 'deny');
});
