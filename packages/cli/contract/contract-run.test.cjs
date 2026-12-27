// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// CI catches a break with no AI session and no run kept on its machine, through the real bin in a real repository: `contract check
// --run` runs each bound command the person confirmed and fails on a red one, on a binding never confirmed (the check's last line counts
// them, run or not) and on a typed term of a level-1 card with no test; inside an AI session it is refused.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeWorld, tmp, setupRepo, run, knownIn } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
const CLI_CARD = 'contracts/warehouse/ship-order.card.json';
const SRC = 'src/payments/emit.js';
const SPEC = 'test/payments.test.js';
const EVENT = 'event.payment-completed';
const RUN = `node --test ${SPEC}`;
const FIELD = { name: 'orderId', type: 'string', required: true };
const runCardText = (level, module, contract, term) => JSON.stringify({ card: 'contract-card/1', module, contract, level, side: 'provides',
  with: 'the other side', scope: [`src/${module}/**`], terms: [term] });
const UNSIGNED = '1 bound term is not confirmed (contract check --run fails on it) and protects nothing until the person signs it in their own terminal: '
  + 'atlasbound decisionbook contract confirm <card|pin> --all (if it is not found there: ';
const PAID = { id: EVENT, kind: 'event', says: { name: 'payment.completed', publisher: 'payments', fields: [FIELD] }, text: 'Warehouse reserves stock.' };
const SHIP = { id: 'cli.ship-order', kind: 'cli', says: { command: 'ship-order', args: ['<orderId>', '--tracking <number>'], format: 'json',
  output: [FIELD], exits: [0, 2] }, text: 'The ops team ships an order from the shell.' };
const TEST_TEXT = `// contract ${EVENT}\nconst test = require('node:test');\nconst assert = require('node:assert');\n`
  + `test('${EVENT}', () => assert.equal(typeof require('../${SRC}').paid().orderId, 'string'));\n`;

test('check --run fails CI on a break, on a binding never confirmed and on an untested level-1 term; a session is refused', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: runCardText(3, 'payments', 'payment-completed', PAID), [SRC]: "exports.paid = () => ({ orderId: 'o1' });\n",
    [SPEC]: TEST_TEXT });
  const env = { HOME: knownIn(repo, tmp('run-home-'), 'Lee') };
  personSeat(world.bin, repo, env); // the person's key, trusted as their seat: what a confirmation is signed with
  const contract = (args, ai = false, more = {}) => run(world.bin, ['decisionbook', 'contract', ...args], { env: { ...env, ...more }, ai, cwd: repo });
  const ran = (more = {}) => {
    const res = contract(['check', '--run', '--json'], false, more);
    const out = res.out ? JSON.parse(res.out) : null;
    return [res.code, out?.code ?? res.err.split('\n')[0], out?.cards?.map((card) => card.terms.map((term) => [term.id, term.state])) ?? null];
  };

  assert.equal(contract(['test', CARD, EVENT, '--command', RUN, '--file', SPEC], true).code, 0);
  const last = (args) => contract(args).out.trim().split('\n').pop();
  assert.deepEqual([ran(), contract(['check']).code, ...[last(['check']), last(['check', '--run'])].map((line) => line.slice(0, UNSIGNED.length))],
    [[1, 'contracts-broken', [[[EVENT, 'unconfirmed']]]], 0, UNSIGNED, UNSIGNED], 'never confirmed: not run, CI fails, the last line says why');
  assert.equal(contract(['confirm', CARD, EVENT]).code, 0, 'the person reads the binding and types the phrase');
  assert.deepEqual(ran(), [0, 'contracts-checked', [[[EVENT, 'verified']]]]);
  fs.writeFileSync(path.join(repo, SRC), 'exports.paid = () => ({ orderId: 1 });\n'); // the break
  assert.deepEqual([ran(), contract(['check']).code], [[1, 'contracts-broken', [[[EVENT, 'broken']]]], 0], 'the plain check kept no run here');
  assert.equal(ran({ CLAUDECODE: '1' }).join().slice(0, 88), '1,atlasbound: contract-run-session: contract check --run runs the bound commands itself,');
  fs.writeFileSync(path.join(repo, SRC), "exports.paid = () => ({ orderId: 'o1' });\n");
  fs.mkdirSync(path.join(repo, 'contracts/warehouse'));
  fs.writeFileSync(path.join(repo, CLI_CARD), runCardText(1, 'warehouse', 'ship-order', SHIP));
  assert.deepEqual(ran(), [1, 'contracts-broken', [[[EVENT, 'verified']], [['cli.ship-order', 'no-test']]]], 'a level-1 promise nobody tests fails CI');
});
