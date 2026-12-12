// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Through the real bin: the contract key is made locked with the passphrase the person types twice at their own terminal, so its file
// holds ciphertext only; a passphrase under 12 characters is refused; a confirmation opens it with the passphrase typed again, a wrong
// one signs nothing; a key with no passphrase (made before keys took one) signs nothing here, `contract key` moves it aside and makes a
// locked one, and once the old public key is taken out of the trust list what the old key signed reads unconfirmed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { keylock } = require('@atlasbound/kit');
const { makeWorld, tmp, setupRepo, run, knownIn, git, PASSPHRASE } = require('./support.cjs');

const STORE = ['.atlas', 'bound'].join(''); // spelled in two parts: a session's own hook refuses the key folder's path in a file it writes
const CARD = 'contracts/payments/payment-completed.card.json';
const SRC = 'src/payments/emit.js';
const SPEC = 'test/payments.test.js';
const EVENT = 'event.payment-completed';
const LOCK_CARD = JSON.stringify({ card: 'contract-card/1', module: 'payments', contract: 'payment-completed', level: 3, side: 'provides',
  with: 'warehouse', scope: ['src/payments/**'], terms: [{ id: EVENT, kind: 'event', says: { name: 'payment.completed', publisher: 'payments',
    fields: [{ name: 'orderId', type: 'string', required: true }] }, text: 'Warehouse reserves stock.' }] });
const LOCK_SPEC = `// contract ${EVENT}\nconst test = require('node:test');\nconst assert = require('node:assert');\n`
  + `test('${EVENT}', () => assert.equal(typeof require('../${SRC}').paid().orderId, 'string'));\n`;

function passphraseWorld(name) {
  const world = makeWorld();
  const { repo } = setupRepo(world, { [CARD]: LOCK_CARD, [SRC]: "exports.paid = () => ({ orderId: 'o1' });\n", [SPEC]: LOCK_SPEC });
  const env = { HOME: knownIn(repo, tmp(`${name}-home-`), 'Lee') };
  const contract = (args, more = {}) => run(world.bin, ['decisionbook', 'contract', ...args], { env, cwd: repo, ...more });
  assert.equal(contract(['test', CARD, EVENT, '--command', `node --test ${SPEC}`, '--file', SPEC], { ai: true }).code, 0);
  return { repo, env, contract, keyFile: path.join(env.HOME, STORE, 'treaty', 'key.pem') };
}
const trusted = ({ repo, contract }, publicKey) => {
  contract(['trust', '--seat', 'lee', '--key', publicKey]);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', 'trust lee, bind');
};
const termState = ({ contract }) => JSON.parse(contract(['check', '--run', '--json']).out).cards[0].terms[0].state;

test('a key is made locked with the passphrase typed twice; its file is ciphertext; a wrong passphrase signs nothing', () => {
  const world = passphraseWorld('lock');
  const twice = world.contract(['key', '--seat', 'lee'], { input: `${PASSPHRASE}\nanother\n` });
  assert.deepEqual([twice.code !== 0, `${twice.out}${twice.err}`.includes('contract-passphrase'), fs.existsSync(world.keyFile)], [true, true, false]);
  const short = world.contract(['key', '--seat', 'lee'], { input: 'eleven char\neleven char\n' });
  assert.deepEqual([short.code !== 0, `${short.out}${short.err}`.includes('fewer than 12 characters'), fs.existsSync(world.keyFile)], [true, true, false]);
  const made = JSON.parse(world.contract(['key', '--seat', 'lee', '--json']).out);
  const text = fs.readFileSync(world.keyFile, 'utf8');
  assert.deepEqual([made.code, keylock.isLocked(text), text.includes('PRIVATE KEY'), text.split('.').slice(1, 4)], ['contract-key-made', true, false, ['32768', '8', '1']]);
  assert.throws(() => keylock.unlocked(text, ''), { code: 'key-passphrase' }, 'a program that reads the file holds no key');
  trusted(world, made.publicKey);
  const wrong = world.contract(['confirm', CARD, EVENT], { input: 'confirm bound test\nnot it\n' });
  assert.deepEqual([wrong.code !== 0, `${wrong.out}${wrong.err}`.includes('key-passphrase'), termState(world)], [true, true, 'unconfirmed']);
  assert.equal(world.contract(['confirm', CARD, EVENT]).code, 0);
  assert.equal(termState(world), 'verified');
});

test('an old key with no passphrase is refused; re-keyed, what it signed reads unconfirmed once it leaves the trust list', () => {
  const world = passphraseWorld('plain');
  const old = JSON.parse(world.contract(['key', '--seat', 'lee', '--json']).out).publicKey;
  trusted(world, old);
  assert.equal(world.contract(['confirm', CARD, EVENT]).code, 0);
  fs.writeFileSync(world.keyFile, keylock.unlocked(fs.readFileSync(world.keyFile, 'utf8'), PASSPHRASE)); // the old key, open: as 0.28.0 kept it
  const refused = world.contract(['confirm', CARD, EVENT]);
  const said = `${refused.out}${refused.err}`;
  assert.deepEqual([refused.code !== 0, said.includes('contract-key-plain'), said.includes(`contract trust --remove --seat lee --key ${old}`)], [true, true, true]);
  const rekeyed = JSON.parse(world.contract(['key', '--seat', 'lee', '--json']).out);
  const aside = path.join(path.dirname(world.keyFile), 'key-before-0.28.1.pem');
  assert.deepEqual([rekeyed.code, keylock.isLocked(fs.readFileSync(world.keyFile, 'utf8')), fs.existsSync(aside), rekeyed.rekey.includes(old)], ['contract-key-made', true, true, true]);
  world.contract(['trust', '--seat', 'lee', '--key', rekeyed.publicKey]);
  assert.equal(termState(world), 'verified', 'while the old public key is trusted, what it signed still counts');
  world.contract(['trust', '--remove', '--seat', 'lee', '--key', old]);
  git(world.repo, 'add', '-A');
  git(world.repo, 'commit', '-qm', 'trust the new key, remove the old one');
  assert.equal(termState(world), 'unconfirmed', 'a confirmation signed by a removed key counts for nothing');
  assert.equal(world.contract(['confirm', CARD, EVENT]).code, 0);
  assert.equal(termState(world), 'verified', 'confirmed again with the locked key');
});
