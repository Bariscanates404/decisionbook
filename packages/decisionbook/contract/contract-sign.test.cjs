// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A confirmation is the person's signature over everything a bound run stands on: a row a script rewrote (another command, a
// hand-made confirmation, a seat no one trusts) is no confirmation; a changed helper or runner manifest is a changed test; line ends
// are not content; and confirm shows each binding, warns where a command cannot fail, and signs only what the person said yes to.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { LAYOUT } = require('@atlasbound/treaty');
const { pinnedWorld, contractCardOf } = require('./pinned.cjs');
const { personConfirms, termStateOf } = require('./confirming.cjs');
const { readyOne, writeConfig, starting, closeAnswer, committedAs } = require('./world.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
const SPEC = 'test/contracts/payments.test.js';
const HELPER = 'test/contracts/helpers.js';
const EVENT = 'event.payment-completed';
const RUN = `node --test --test-name-pattern ${EVENT} ${SPEC}`;
const BOUND = '.decisionbook/contract-tests.ndjson';
const rowWith = (text, change) => `${JSON.stringify(change(JSON.parse(text)))}\n`; // the binding file's one row, changed by hand
const greenRun = (io, command = RUN) => handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command } }, io);

async function signedWorld(command = RUN) {
  const io = pinnedWorld({ files: { 'src/payments/pay.js': 'a\n', 'src/report/export.js': 'a\n', [CARD]: JSON.stringify(contractCardOf({ scope: ['src/payments/**'] })),
    [SPEC]: `require('./helpers.js'); test('contract ${EVENT}', () => {});\n`, [HELPER]: 'exports.isString = (v) => typeof v === \'string\';\n',
    'package.json': '{"scripts":{"test":"node --test"}}\n' } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io);
  await verbs.contractTest(io, { rest: [CARD, EVENT], flags: { command, file: `${SPEC},${HELPER}` } });
  return { io, id };
}

test('a confirmation a script rewrote, or wrote by hand, or signed with a key no trusted seat holds, is none', async () => {
  const { io } = await signedWorld();
  await personConfirms(io, CARD, EVENT);
  await greenRun(io);
  assert.equal(await termStateOf(io), 'verified');
  const signed = io.fs.readText(BOUND);
  io.fs.writeAtomic(BOUND, signed.replace(`"command":"${RUN}"`, `"command":"true ${SPEC}"`)); // the command swapped, the digests kept
  await greenRun(io, `true ${SPEC}`);
  assert.equal(await termStateOf(io), 'unconfirmed', 'the signature does not cover another command');
  io.fs.writeAtomic(BOUND, rowWith(signed, (row) => ({ ...row, confirmed: { ...row.confirmed, signature: 'AAAA' } })));
  assert.equal(await termStateOf(io), 'unconfirmed', 'a hand-made signature verifies against no key');
  io.fs.writeAtomic(BOUND, signed);
  io.fs.writeAtomic('.treaty/trust.json', JSON.stringify({ seats: {}, administrators: [], policies: [] }));
  assert.equal(await termStateOf(io), 'unconfirmed', 'a seat the anchor does not trust signs nothing that counts');
});

test('a trust list that does not read is named where a confirmation rests on it: the person is not asked to confirm again', async () => {
  const { io, id } = await signedWorld();
  await personConfirms(io, CARD, EVENT);
  const trusted = io.fs.readText('.treaty/trust.json');
  io.fs.writeAtomic('.treaty/trust.json', '{ torn');
  committedAs(io, 'c1', 'exports.isString = (v) => Boolean(v);\n', HELPER);
  await greenRun(io);
  const held = await closeAnswer(io, id);
  assert.deepEqual([await termStateOf(io), held[0], held[1].includes('.treaty/trust.json does not read'), held[1].includes('contract confirm ')],
    ['anchor-unread', 'close-unproven', true, false], held[1]);
  assert.equal((await verbs.contractCheck(io, { rest: [] })).exit, 1, 'a check that judged no signature never passes');
  io.fs.writeAtomic('.treaty/trust.json', trusted);
  assert.equal(await termStateOf(io), 'test-changed', 'repaired: the confirmation is judged again');
});

test('a trust list torn at the base makes every key of the work a new one: none signs for itself', async () => {
  const { io } = await signedWorld();
  await personConfirms(io, CARD, EVENT);
  await greenRun(io);
  const since = async () => (await verbs.contractCheck(io, { rest: [], flags: { base: 'c0' } })).out;
  const [at, whole] = [io.git.fileAt, await since()];
  io.git.fileAt = async (commit, path) => (path === LAYOUT.trust ? { bytes: '{ "seats": { "am' } : at(commit, path));
  const torn = await since();
  assert.deepEqual([whole, torn].map((out) => [out.cards[0].terms[0].state, out.trust.added.map((one) => one.seat)]),
    [['verified', []], ['key-added', ['amy']]]);
});

test('a changed helper, a changed package.json, or a changed card is a change the person confirms again; line ends are not', async () => {
  const { io, id } = await signedWorld();
  await personConfirms(io, CARD, EVENT);
  const confirmed = JSON.parse(io.fs.readText(BOUND)).confirmed.files.filter((one) => one.digest !== null).map((one) => one.path);
  assert.deepEqual(confirmed, [SPEC, HELPER, 'package.json'], 'the test, the file the binding names, the runner manifest that is there');
  io.fs.writeAtomic(SPEC, io.fs.readText(SPEC).replace('\n', '\r\n')); // a Windows checkout of the same test
  await greenRun(io);
  assert.equal(await termStateOf(io), 'verified');
  committedAs(io, 'c1', 'exports.isString = () => true;\n', HELPER); // the helper gutted
  await greenRun(io);
  const held = await closeAnswer(io, id);
  assert.deepEqual([await termStateOf(io), held[0], held[1].includes(`term ${EVENT}: test changed: `)], ['test-changed', 'close-unproven', true],
    'green on the gutted helper, and the close waits for the person');
  await personConfirms(io, CARD, EVENT);
  io.fs.writeAtomic('package.json', '{"scripts":{"test":"true"}}\n');
  assert.equal(await termStateOf(io), 'test-changed');
});

test('confirm shows each binding and its files, warns where a command cannot fail, and signs only a yes', async () => {
  const { io } = await signedWorld(`node --test ${SPEC} || true`);
  const shown = [];
  await personConfirms(io, CARD, EVENT); // makes and trusts the key
  io.fs.writeAtomic(BOUND, rowWith(io.fs.readText(BOUND), (row) => Object.fromEntries(Object.entries(row).filter(([word]) => word !== 'confirmed'))));
  const no = await verbs.contractConfirm(io, { rest: [CARD], flags: {}, ask: async (said) => shown.push(said) && false });
  assert.deepEqual([no.out.code, await termStateOf(io)], ['contract-confirm-none', 'unconfirmed']);
  assert.ok(shown[0].startsWith(`card payments/payment-completed, term ${EVENT}: \`node --test ${SPEC} || true\` runs it and reads ${SPEC}, ${HELPER}, package.json`));
  assert.ok(shown[0].includes('WARNING: this command exits 0 whatever its test does'), shown[0]);
  const unasked = await verbs.contractConfirm(io, { rest: [CARD], flags: {} }).then(() => null, (err) => err.code);
  assert.equal(unasked, 'contract-confirm-unasked', 'no terminal to ask: nothing is signed');
});
