// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The tests bound to contract terms through the real bin, in a real repository: a session binds a term once, the person confirms it, the
// host's hook keeps the bound command's run from the repository's root, `contract check` says the term's state with its exit code, and
// taking a binding out is the person's alone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, tmp, setupRepo, fire, portRow, run, knownIn } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
const SPEC = 'test/payments.test.js';
const BOUND = '.decisionbook/contract-tests.ndjson';
const EVENT = 'event.payment-completed';
const RUN = `node --test --test-name-pattern ${EVENT} ${SPEC}`;
const CARD_TEXT = JSON.stringify({ card: 'contract-card/1', module: 'payments', contract: 'payment-completed', level: 3, side: 'provides',
  with: 'warehouse', scope: ['src/payments/**'], terms: [{ id: EVENT, kind: 'event', says: { name: 'payment.completed', publisher: 'payments',
    fields: [{ name: 'orderId', type: 'string', required: true }] }, text: 'Warehouse reserves stock from this event.' }] });

test('a session binds a term once, the hook keeps its run, contract check says its state, and only the person unbinds', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: CARD_TEXT, 'src/payments/emit.js': 'exports.paid = () => ({});\n', [SPEC]: `// contract ${EVENT}\n` });
  const env = { HOME: knownIn(repo, tmp('bound-home-'), 'Lee'), CLAUDE_CODE_SESSION_ID: 's1' };
  personSeat(world.bin, repo, env); // the person's key, trusted as their seat: what a confirmation is signed with
  const contract = (args, ai = true) => run(world.bin, ['decisionbook', 'contract', ...args], { env, ai, cwd: repo });
  const bind = (command) => contract(['test', CARD, EVENT, '--command', command, '--file', SPEC]);
  const checked = () => {
    const res = contract(['check', '--json']);
    const out = JSON.parse(res.out);
    return [res.code, out.code, out.cards[0].terms.map((term) => [term.id, term.state])];
  };
  const ended = (event, cwd = repo) => fire(repo, portRow(repo, event, 'Bash'), { session_id: 's1', cwd, hook_event_name: event, tool_name: 'Bash',
    tool_input: { command: RUN }, tool_response: { stdout: '', stderr: '', interrupted: false } }, env); // the host's own call

  assert.deepEqual(checked(), [0, 'contracts-checked', [[EVENT, 'no-test']]]);
  const refused = bind('true');
  assert.deepEqual([refused.code, refused.err.split('\n')[0]],
    [1, 'atlasbound: contract-test-command: none of its words is the test file\'s path, so it may run no test of it at all']);
  const bound = bind(RUN);
  assert.deepEqual([bound.code, bound.out.startsWith(`contract test bound: card payments/payment-completed, term ${EVENT}: \`${RUN}\` is its test (${SPEC})`)], [0, true], bound.err);
  assert.deepEqual([fs.readFileSync(path.join(repo, BOUND), 'utf8'), fs.readFileSync(path.join(repo, '.gitattributes'), 'utf8').includes(`${BOUND} merge=union\n`)],
    [`${JSON.stringify({ schema: 'decisionbook-contract-test/1', card: 'payments/payment-completed', term: EVENT, command: RUN, file: SPEC })}\n`, true]);
  assert.deepEqual([checked(), contract(['confirm', CARD, EVENT], false).code, checked()], [[0, 'contracts-checked', [[EVENT, 'unconfirmed']]], 0, [0, 'contracts-checked', [[EVENT, 'not-run']]]], 'counts once the person confirmed it');
  ended('PostToolUse', path.join(repo, 'src')); // from another folder: another run of other tests
  assert.deepEqual(checked(), [0, 'contracts-checked', [[EVENT, 'not-run']]]);
  ended('PostToolUse');
  assert.deepEqual(checked(), [0, 'contracts-checked', [[EVENT, 'verified']]]);
  ended('PostToolUseFailure');
  const said = contract(['check']);
  assert.deepEqual([checked(), said.code, said.out.split('\n').slice(3, 5).map((line) => line.split(' (signed by')[0])], [[1, 'contracts-broken', [[EVENT, 'broken']]], 1,
    ['contract card payments/payment-completed (level 3: inside)', `  ${EVENT}: broken: ${RUN}`]]);

  const again = bind(`node --test ${SPEC}`); // a session with a red test binds no other command
  assert.deepEqual([again.code, again.err.split(' (if it is not found there: ')[0]], [1, `atlasbound: contract-test-taken: atlasbound decisionbook contract unbind ${CARD} ${EVENT}`]);
  const byAi = contract(['unbind', CARD, EVENT]);
  assert.deepEqual([byAi.code, byAi.err.includes('person-only'), checked()[2]], [1, true, [[EVENT, 'broken']]], 'an AI session is refused, and nothing moved');
  const byPerson = contract(['unbind', CARD, EVENT], false);
  assert.deepEqual([byPerson.code, byPerson.out, checked()], [0,
    `contract unbind: 1 binding(s) of term ${EVENT} taken out of ${BOUND}: commit it; the term can be bound again\n`, [0, 'contracts-checked', [[EVENT, 'no-test']]]], byPerson.err);
});
