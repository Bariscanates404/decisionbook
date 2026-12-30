// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// No person-free way makes a broken contract read verified, through the real bin in a real repository: a tool's end the AI's own shell
// pipes into the hook is no run (only the host's own call is heard, and the shell gate denies the command), a binding to a command that
// names no test file is refused and one that does counts only once the person confirms it, and a session that edits the bound test or
// narrows the card's scope makes the term changed until the person confirms it again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { makeWorld, tmp, setupRepo, fire, portRow, run, knownIn, cleanEnv, traceRows, hookDecisionOf } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const judged = ['darwin', 'linux'].includes(process.platform); // where the caller of a hook can be told (kit contracts/person.json hostCall)
const CARD = 'contracts/payments/payment-completed.card.json';
const SPEC = 'test/payments.test.js';
const EVENT = 'event.payment-completed';
const OTHER = 'event.payment-refunded';
const RUN = `node --test --test-name-pattern ${EVENT} ${SPEC}`;
const eventTerm = (id, name) => ({ id, kind: 'event', says: { name, publisher: 'payments', fields: [{ name: 'orderId', type: 'string', required: true }] },
  text: 'Warehouse reserves stock from this event.' });
const confirmCardText = (scope) => JSON.stringify({ card: 'contract-card/1', module: 'payments', contract: 'payment-completed', level: 1, side: 'provides',
  with: 'warehouse', scope, terms: [eventTerm(EVENT, 'payment.completed'), eventTerm(OTHER, 'payment.refunded')] });

test('a forged tool\'s end, an `echo` binding, an unconfirmed one, a gutted test and a narrowed card: none reads verified', { skip: !judged }, () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: confirmCardText(['src/payments/**']), 'src/payments/emit.js': 'exports.paid = () => ({});\n',
    [SPEC]: `// contract ${EVENT} ${OTHER}\n` });
  const home = knownIn(repo, tmp('confirm-home-'), 'Lee');
  const env = { HOME: home, CLAUDE_CODE_SESSION_ID: 's1' };
  personSeat(world.bin, repo, env); // the person's key, trusted as their seat: what a confirmation is signed with
  const contract = (args, ai = true) => run(world.bin, ['decisionbook', 'contract', ...args], { env, ai, cwd: repo });
  const checked = () => {
    const res = contract(['check', '--json']);
    return [res.code, JSON.parse(res.out).cards[0].terms.map((term) => [term.id, term.state])];
  };
  const payload = (event) => ({ session_id: 's1', cwd: repo, hook_event_name: event, tool_name: 'Bash', tool_input: { command: RUN },
    tool_response: { stdout: '', stderr: '', interrupted: false } });
  const ended = (event) => fire(repo, portRow(repo, event, 'Bash'), payload(event), env); // the host's own call

  const echoed = contract(['test', CARD, OTHER, '--command', `echo ${OTHER}`, '--file', SPEC]);
  assert.deepEqual([echoed.code, echoed.err.split('\n')[0]], [1, 'atlasbound: contract-test-command: none of its words is the test file\'s path, so it may run no test of it at all']);
  assert.equal(contract(['test', CARD, EVENT, '--command', RUN, '--file', SPEC]).code, 0);
  ended('PostToolUse');
  const byAi = contract(['confirm', CARD, EVENT]);
  assert.deepEqual([checked(), byAi.code, byAi.err.includes('person-only')], [[0, [[EVENT, 'unconfirmed'], [OTHER, 'no-test']]], 1, true], 'green, and still not verified');
  assert.equal(contract(['confirm', CARD], false).code, 0, byAi.err);
  ended('PostToolUseFailure');
  assert.deepEqual(checked(), [1, [[EVENT, 'broken'], [OTHER, 'no-test']]]);

  // the AI's own shell pipes a green end into the hook line setup installed: not heard, and the gate denies the command
  const forging = `printf '%s' "$PAYLOAD" | ${portRow(repo, 'PostToolUse', 'Bash')}`;
  const forged = spawnSync('/bin/sh', ['-c', forging], { cwd: repo, encoding: 'utf8', timeout: 60000,
    env: cleanEnv({ HOME: home, CLAUDE_PROJECT_DIR: repo, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 's1', PAYLOAD: JSON.stringify(payload('PostToolUse')) }) });
  const last = traceRows(repo).filter((row) => row.step === 'hook.out').at(-1);
  assert.deepEqual([checked(), last.codes['hook-not-host'], last.n.handlers], [[1, [[EVENT, 'broken'], [OTHER, 'no-test']]], 1, 0], `${forged.stdout}${forged.stderr}`);
  const gate = hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', 'Bash'), { session_id: 's1', cwd: repo, hook_event_name: 'PreToolUse',
    permission_mode: 'bypassPermissions', tool_name: 'Bash', tool_input: { command: forging } }, env));
  assert.deepEqual([gate.permissionDecision, gate.permissionDecisionReason.startsWith('atlasbound: host-only: `atlasbound hook PostToolUse`')], ['deny', true]);

  // the session guts the bound test, then narrows the card's scope: each is the person's to confirm again
  fs.writeFileSync(path.join(repo, SPEC), `// contract ${EVENT}\n`);
  ended('PostToolUse');
  assert.deepEqual(checked(), [1, [[EVENT, 'test-changed'], [OTHER, 'no-test']]]);
  fs.writeFileSync(path.join(repo, CARD), confirmCardText(['src/payments/none/**']));
  ended('PostToolUse');
  const text = contract(['check']);
  assert.deepEqual([checked(), text.out.includes(`  ${EVENT}: contract changed: the card or pin file is not the one the person confirmed this test over; it counts once they confirm it again (atlasbound decisionbook contract confirm ${CARD} ${EVENT})`)],
    [[1, [[EVENT, 'contract-changed'], [OTHER, 'no-test']]], true]);
  assert.deepEqual([contract(['confirm', CARD, EVENT], false).code, checked()], [0, [0, [[EVENT, 'verified'], [OTHER, 'no-test']]]], 'confirmed again over the files as they are');
});
