// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The first contract-test plan of a repository, in the GUIDE's order: the session binds a test inside a READY plan, then the person
// makes their key, trusts it and confirms. The trust list did not exist at the plan's start, yet the person's own key, trusted with
// their `contract trust` on this machine, counts: the plan closes. A key that reached the trust list any other way (another machine,
// a script) is still a key added in this work.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const kit = require('@atlasbound/kit');
const { pinnedWorld, contractCardOf } = require('./pinned.cjs');
const { termStateOf, typedSecret } = require('./confirming.cjs');
const { ROOT, readyOne, writeConfig, starting, closeAnswer, committedAs } = require('./world.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
const SPEC = 'test/contracts/payments.test.js';
const EVENT = 'event.payment-completed';
const RUN = `node --test --test-name-pattern ${EVENT} ${SPEC}`;
const YES = kit.paths.hereKey(ROOT, 'decisionbook', 'yes.jsonl');

test('the first plan closes once the person trusts their own key here and confirms; a key added another way still fails', async () => {
  const io = pinnedWorld({ files: { 'src/payments/pay.js': 'a\n', 'src/report/export.js': 'a\n', [SPEC]: `test('contract ${EVENT}', () => {});\n`,
    [CARD]: JSON.stringify(contractCardOf({ scope: ['src/payments/**'] })) } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io);
  await verbs.contractTest(io, { rest: [CARD, EVENT], flags: { command: RUN, file: SPEC } }); // the session binds, inside the plan
  const { out } = await verbs.contractKey(io, { rest: [], flags: { seat: 'amy' }, secret: typedSecret }); // then the person, in their own terminal
  await verbs.contractTrust(io, { rest: [], flags: { seat: 'amy', key: out.publicKey } });
  await verbs.contractConfirm(io, { rest: [CARD, EVENT], flags: {}, ask: async () => true, secret: typedSecret });
  committedAs(io, 'c1', 'b\n', 'src/payments/pay.js');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: RUN } }, io);
  const kept = io.home.readText(YES);
  io.home.writeAtomic(YES, kept.split('\n').filter((line) => line && !line.includes('"kind":"trust"')).map((line) => `${line}\n`).join(''));
  const elsewhere = await closeAnswer(io, id); // as on a machine where the person never ran trust: the key reached the list another way
  assert.deepEqual([await termStateOf(io), elsewhere[0], elsewhere[1].includes('unconfirmed (key added in this work)')], ['key-added', 'close-unproven', true]);
  io.home.writeAtomic(YES, kept);
  assert.equal(await closeAnswer(io, id), null, 'trusted by the person here, signed by them: the plan closes');
});
