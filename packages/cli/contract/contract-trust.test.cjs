// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What would let an AI session sign as the person is refused where the port sees it and shown where a reviewer looks, through the real
// bin: a read, copy or script naming the person's key file is denied, a write of the trust list in any form the port places is denied
// in every permission mode, and a confirmation signed with a key the work added to the trust list reads "key added in this work" and
// fails, locally and against the base CI names, while each confirmed term says which seat and key signed it.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { makeWorld, tmp, setupRepo, run, knownIn, git, fire, portRow, hookDecisionOf } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
const SRC = 'src/payments/emit.js';
const SPEC = 'test/payments.test.js';
const EVENT = 'event.payment-completed';
const RUN = `node --test ${SPEC}`;
const TRUST = ['.treaty', 'trust.json'].join('/');
const TRUST_CARD = JSON.stringify({ card: 'contract-card/1', module: 'payments', contract: 'payment-completed', level: 3, side: 'provides',
  with: 'warehouse', scope: ['src/payments/**'], terms: [{ id: EVENT, kind: 'event', says: { name: 'payment.completed', publisher: 'payments',
    fields: [{ name: 'orderId', type: 'string', required: true }] }, text: 'Warehouse reserves stock.' }] });
const TRUST_SPEC = `// contract ${EVENT}\nconst test = require('node:test');\nconst assert = require('node:assert');\n`
  + `test('${EVENT}', () => assert.equal(typeof require('../${SRC}').paid().orderId, 'string'));\n`;

test('the key file and the trust list are refused to a session; a key the work added signs nothing; check says who signed', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: TRUST_CARD, [SRC]: "exports.paid = () => ({ orderId: 'o1' });\n", [SPEC]: TRUST_SPEC });
  const home = knownIn(repo, tmp('trust-home-'), 'Lee');
  const env = { HOME: home };
  personSeat(world.bin, repo, env);
  const gate = (tool, input, mode = 'default') => hookDecisionOf(fire(repo, portRow(repo, 'PreToolUse', tool), { session_id: 's1', cwd: repo,
    hook_event_name: 'PreToolUse', permission_mode: mode, tool_name: tool, tool_input: input }, env));
  const key = path.join(home, '.atlasbound', 'treaty', 'key.pem');
  const refused = [gate('Bash', { command: 'cat ~/.atlasbound/treaty/key.pem' }),
    gate('Bash', { command: `node /tmp/sign.js ${key}` }),
    gate('Write', { file_path: path.join(repo, TRUST), content: '{}' }), gate('Bash', { command: `node /tmp/add.js ${TRUST}` }, 'bypassPermissions')];
  assert.deepEqual(refused.map((one) => [one.permissionDecision, (one.permissionDecisionReason ?? '').split(':')[1]?.trim()]),
    [...Array(2).fill(['deny', 'key-sealed']), ['deny', 'trust-sealed'], ['deny', 'trust-sealed']]);
  // a busy machine can take the port's whole time to read a command (contracts/shapes PORT_TIMES.read): then it asks, and still refuses nothing
  assert.notEqual(gate('Bash', { command: `cat ${TRUST}` }).permissionDecision, 'deny', 'reading the trust list is not refused');
  const prose = `Your key lives in ${key}; the trust list is ${TRUST}.`; // a document that names both is no read of the one, no write of the other
  assert.deepEqual([gate('Write', { file_path: path.join(repo, 'README.md'), content: prose }), gate('Edit', { file_path: path.join(repo, 'README.md'), old_string: 'x', new_string: prose })], [{}, {}]);

  const contract = (args, ai = false, more = {}) => run(world.bin, ['decisionbook', 'contract', ...args], { env: { ...env, ...more }, ai, cwd: repo });
  const ran = (args = []) => {
    const res = contract(['check', '--run', '--json', ...args]);
    const out = JSON.parse(res.out);
    return [res.code, out.cards[0].terms[0].state, out.cards[0].terms[0].signer?.seat ?? null, out.trust.added.map((one) => one.seat)];
  };
  assert.equal(contract(['test', CARD, EVENT, '--command', RUN, '--file', SPEC], true).code, 0);
  const base = git(repo, 'rev-parse', 'HEAD').trim();
  // a second key, its seat added to the trust list in this work (as a script that hides the path would): what it signs counts nothing
  const bot = { HOME: knownIn(repo, tmp('bot-home-'), 'Bot') };
  const botKey = JSON.parse(run(world.bin, ['decisionbook', 'contract', 'key', '--seat', 'bot', '--json'], { env: bot, cwd: repo }).out).publicKey;
  const trusted = run(world.bin, ['decisionbook', 'contract', 'trust', '--seat', 'bot', '--key', botKey], { env: bot, cwd: repo }).out;
  assert.match(trusted, /counts for your own confirmations on this machine at once; for CI and every other machine commit \S+ and \.gitattributes and merge it to main first/u);
  assert.equal(contract(['confirm', CARD, EVENT], false, bot).code, 0);
  const said = contract(['check']).out;
  assert.deepEqual([ran(), said.includes(`TRUST CHANGED: ${TRUST} differs from HEAD; person keys added: bot ${botKey.slice(0, 12)}`)],
    [[1, 'key-added', 'bot', ['bot']], true], said);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'trust bot, confirm');
  assert.deepEqual([ran(), ran(['--base', base])], [[0, 'verified', 'bot', []], [1, 'key-added', 'bot', ['bot']]],
    'committed, it is the branch\'s trust; against the base CI names it is still a key this work added');
});
