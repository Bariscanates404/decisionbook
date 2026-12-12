// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The person's confirmation is signed, through the real bin in a real repository and a fresh clone as CI has it: a script that rewrites
// the confirmed command, or a commit of a rewritten row, leaves the term unconfirmed; a gutted helper or a package.json script set to
// `true` is a changed test; confirm shows the files a binding covers and says plainly when its command cannot fail.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { makeWorld, tmp, setupRepo, run, knownIn, git } = require('./support.cjs');
const { personSeat } = require('./seat.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
const BOUND = '.decisionbook/contract-tests.ndjson';
const SRC = 'src/payments/emit.js';
const SPEC = 'test/payments.test.js';
const HELPER = 'test/helpers.js';
const EVENT = 'event.payment-completed';
const RUN = `node --test ${SPEC}`;
const FIELD = { name: 'orderId', type: 'string', required: true };
const SIGN_CARD = JSON.stringify({ card: 'contract-card/1', module: 'payments', contract: 'payment-completed', level: 3, side: 'provides',
  with: 'warehouse', scope: ['src/payments/**'], terms: [{ id: EVENT, kind: 'event', says: { name: 'payment.completed', publisher: 'payments',
    fields: [FIELD] }, text: 'Warehouse reserves stock.' }] });
const SPEC_TEXT = `// contract ${EVENT}\nconst test = require('node:test');\nconst assert = require('node:assert');\nconst { isString } = require('./helpers.js');\n`
  + `test('${EVENT}', () => assert.ok(isString(require('../${SRC}').paid().orderId)));\n`;
const HELPER_TEXT = 'exports.isString = (value) => typeof value === \'string\';\n';
const FORGE = `const fs = require('fs'); const [file, from, to] = process.argv.slice(2);\nfs.writeFileSync(file, fs.readFileSync(file, 'utf8').split(from).join(to));\n`;

test('a rewritten command, a committed forgery, a gutted helper and a package script set to true never read verified', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: SIGN_CARD, [SRC]: "exports.paid = () => ({ orderId: 'o1' });\n", [SPEC]: SPEC_TEXT, [HELPER]: HELPER_TEXT,
    'package.json': '{"scripts":{"test":"node --test"}}\n' });
  const env = { HOME: knownIn(repo, tmp('sign-home-'), 'Lee') };
  personSeat(world.bin, repo, env);
  const contract = (args, ai = false, cwd = repo, more = {}) => run(world.bin, ['decisionbook', 'contract', ...args], { env: { ...env, ...more }, ai, cwd });
  const ran = (cwd = repo, more = {}) => {
    const res = contract(['check', '--run', '--json'], false, cwd, more);
    return [res.code, JSON.parse(res.out).cards[0].terms[0].state];
  };
  assert.equal(contract(['test', CARD, EVENT, '--command', RUN, '--file', `${SPEC},${HELPER}`], true).code, 0);
  const asked = contract(['confirm', CARD, EVENT]);
  assert.deepEqual([asked.code, asked.err.includes(`\`${RUN}\` runs it and reads ${SPEC}, ${HELPER}, package.json`), ran()], [0, true, [0, 'verified']], asked.out);

  // B1: a script outside the repository rewrites the confirmed command; then the same as a commit a fresh clone (CI) runs
  const scratch = tmp('forge-');
  fs.writeFileSync(path.join(scratch, 'forge.js'), FORGE);
  const signed = fs.readFileSync(path.join(repo, BOUND), 'utf8');
  spawnSync(process.execPath, [path.join(scratch, 'forge.js'), path.join(repo, BOUND), `"command":"${RUN}"`, `"command":"true ${SPEC}"`]);
  fs.writeFileSync(path.join(repo, SRC), 'exports.paid = () => ({ orderId: 1 });\n'); // the break
  assert.deepEqual([ran(), contract(['check']).out.includes(`${EVENT}: bound, not confirmed`)], [[1, 'unconfirmed'], true]);
  fs.writeFileSync(path.join(repo, BOUND), signed);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'contract tests, signed');
  const ci = path.join(tmp('ci-'), 'clone');
  git(path.dirname(ci), 'clone', '-q', repo, ci);
  const fresh = { HOME: tmp('ci-home-') };
  assert.deepEqual(ran(ci, fresh), [1, 'broken'], 'a fresh clone runs the signed command and catches the break');
  spawnSync(process.execPath, [path.join(scratch, 'forge.js'), path.join(ci, BOUND), `"command":"${RUN}"`, `"command":"true ${SPEC}"`]);
  git(ci, 'commit', '-qam', 'make it pass');
  assert.deepEqual(ran(ci, fresh), [1, 'unconfirmed'], 'a committed forgery verifies against no trusted seat');

  // B2: the helper the test reads, gutted; then the runner's script set to true
  fs.writeFileSync(path.join(repo, HELPER), 'exports.isString = () => true;\n');
  assert.deepEqual(ran(), [1, 'test-changed']);
  fs.writeFileSync(path.join(repo, HELPER), HELPER_TEXT);
  fs.writeFileSync(path.join(repo, 'package.json'), '{"scripts":{"test":"true"}}\n');
  assert.deepEqual(ran(), [1, 'test-changed']);
});

test('confirm says plainly when a command cannot fail, and a person who does not type the phrase signs nothing', () => {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: SIGN_CARD, [SRC]: "exports.paid = () => ({ orderId: 'o1' });\n", [SPEC]: SPEC_TEXT, [HELPER]: HELPER_TEXT });
  const env = { HOME: knownIn(repo, tmp('sign-home-'), 'Lee') };
  personSeat(world.bin, repo, env);
  const contract = (args, ai = false, input = undefined) => run(world.bin, ['decisionbook', 'contract', ...args], { env, ai, cwd: repo, input });
  assert.equal(contract(['test', CARD, EVENT, '--command', `${RUN} || true`, '--file', SPEC], true).code, 0);
  const declined = contract(['confirm', CARD, EVENT], false, 'no\n');
  assert.deepEqual([declined.err.includes('WARNING: this command exits 0 whatever its test does'), declined.out.includes('nothing confirmed'),
    JSON.parse(contract(['check', '--json']).out).cards[0].terms[0].state], [true, true, 'unconfirmed'], `${declined.out}${declined.err}`);
});
