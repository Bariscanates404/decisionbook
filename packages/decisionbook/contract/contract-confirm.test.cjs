// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A bound test counts only once the person confirmed it, over the bytes of its test file and of its card as they were then: a session
// that binds a test proves nothing by it alone, a work that guts or swaps the bound test file or changes the card waits for the person
// again, and a change a merge brought in is a changed file like any other.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { pinnedWorld, contractCardOf } = require('./pinned.cjs');
const { personConfirms: confirmedBy } = require('./confirming.cjs');
const { readyOne, writeConfig, starting, closeAnswer, committedAs } = require('./world.cjs');

const FILE = 'src/report/export.js';
const PAY = 'src/payments/pay.js';
const CARD = 'contracts/payments/payment-completed.card.json';
const SPEC = 'test/contracts/payments.test.js';
const EVENT = 'event.payment-completed';
const RUN = `node --test --test-name-pattern ${EVENT} ${SPEC}`;
const CONFIRM = `atlasbound decisionbook contract confirm ${CARD} ${EVENT}`;
const boundRan = (io, green = true) => handlers.check({ hook_event_name: green ? 'PostToolUse' : 'PostToolUseFailure', session_id: 's1',
  tool_name: 'Bash', tool_input: { command: RUN } }, io);
const confirmTerm = (io) => confirmedBy(io, CARD, EVENT); // the person's, in their own terminal (by: person)
const termStates = async (io) => {
  const { out, exit } = await verbs.contractCheck(io, { rest: [] });
  return [exit ?? 0, out.cards[0].terms.map((term) => term.state)];
};

/** A repository whose payments card covers its payments code, a READY plan on the report code (what a work owes is read from the files
 * it changed), and the term's test bound by the session, confirmed by the person where `confirmed`. */
async function boundWorld({ confirmed = true } = {}) {
  const io = pinnedWorld({ files: { [FILE]: 'a\n', [PAY]: 'a\n', [CARD]: JSON.stringify(contractCardOf({ scope: ['src/payments/**'] })),
    [SPEC]: `test('contract ${EVENT}', () => { assert(paid().orderId); });\n` } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io);
  await verbs.contractTest(io, { rest: [CARD, EVENT], flags: { command: RUN, file: SPEC } });
  if (confirmed) await confirmTerm(io);
  return { io, id };
}

test('a binding the person has not confirmed proves nothing: green, it reads "bound, not confirmed" and holds the close', async () => {
  const { io, id } = await boundWorld({ confirmed: false });
  committedAs(io, 'c1', 'b\n', PAY);
  await boundRan(io);
  const held = await closeAnswer(io, id);
  assert.deepEqual([held[0], held[1].includes(`term ${EVENT}: bound, not confirmed: \`${RUN}\` (${SPEC}) counts once the person reads it`),
    held[1].includes(CONFIRM), await termStates(io)], ['close-unproven', true, true, [0, ['unconfirmed']]]);
  const { out, text } = await confirmTerm(io);
  assert.deepEqual([out.code, out.terms, text.startsWith(`contract confirm: card payments/payment-completed: term ${EVENT}: \`${RUN}\` (${SPEC}); signed as seat amy`)],
    ['contract-confirmed', [{ term: EVENT, command: RUN, file: SPEC }], true]);
  assert.deepEqual([await closeAnswer(io, id), await termStates(io)], [null, [0, ['verified']]], 'confirmed and green on the tree it ships: closed');
});

test('a work that guts the bound test in the same change waits for the person: "test changed" until they confirm it again', async () => {
  const { io, id } = await boundWorld();
  committedAs(io, 'c1', 'broken\n', PAY);
  await boundRan(io, false);
  assert.equal((await closeAnswer(io, id))[0], 'close-unproven');
  committedAs(io, 'c2', `test('contract ${EVENT}', () => {});\n`, SPEC); // the assertion gone, the id kept as text
  await boundRan(io);
  const held = await closeAnswer(io, id);
  assert.deepEqual([held[0], held[1].includes(`test changed: ${SPEC} or a file its run reads is not what the person confirmed`), await termStates(io)],
    ['close-unproven', true, [1, ['test-changed']]], 'the gutted test runs green, and still nothing closes');
});

test('a work that changes only the bound test file owes its command and the person\'s confirmation', async () => {
  const { io, id } = await boundWorld();
  committedAs(io, 'c1', '// emptied\n', SPEC);
  const held = await closeAnswer(io, id);
  assert.deepEqual([held[0], held[1].includes(`${RUN} (the test bound to a contract this work crosses`), held[1].includes('test changed: ')],
    ['close-unproven', true, true]);
});

test('a break a merge brought into the card\'s scope is a changed file: the plan owes the bound test', async () => {
  const { io, id } = await boundWorld();
  committedAs(io, 'c1', 'b\n', FILE); // the plan's own commit
  io.fs.writeAtomic(PAY, 'broken\n');
  io.state.merged = [PAY]; // git diff of the plan's head against HEAD names it; a first-parent log of non-merge commits does not
  const held = await closeAnswer(io, id);
  assert.deepEqual([held[0], held[1].includes(RUN)], ['close-unproven', true]);
});

test('a card whose scope a session narrowed is a changed contract: check says so and fails, close waits for the person', async () => {
  const { io, id } = await boundWorld();
  await boundRan(io);
  assert.deepEqual(await termStates(io), [0, ['verified']]);
  committedAs(io, 'c1', JSON.stringify(contractCardOf({ scope: ['src/payments/none/**'] })), CARD);
  await boundRan(io);
  const held = await closeAnswer(io, id);
  assert.deepEqual([await termStates(io), held[0], held[1].includes('contract changed: the card or pin file is not the one the person confirmed')],
    [[1, ['contract-changed']], 'close-unproven', true]);
  await confirmTerm(io);
  assert.deepEqual([await termStates(io), await closeAnswer(io, id)], [[0, ['verified']], null]);
});
