// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A command-line tool is a typed kind (its command, its arguments as typed, its output format and fields, its exit codes), and a call
// to another service says what it sends and reads back, the headers it must send and how a retry is told apart.
const test = require('node:test');
const assert = require('node:assert/strict');
const { treaty } = require('./world.cjs');

const FIELD = { name: 'orderId', type: 'string', required: true };
const SHIP = { command: 'ship-order', args: ['<orderId>', '--carrier <name>', '--tracking <number>'], format: 'json', output: [FIELD], exits: [0, 2] };
const REFUND = { service: 'stripe', operation: 'POST /v1/refunds', request: [FIELD], response: [{ name: 'id', type: 'string', required: true }],
  headers: ['Idempotency-Key'], idempotency: 'one key per refund attempt, the order id and the attempt' };
const cardOf = (kind, says) => ({ card: 'contract-card/1', module: 'warehouse', contract: 'ship-order', level: 1, side: 'provides', with: 'the ops team',
  scope: ['bin/**'], terms: [{ id: `tm-${kind}`, kind, says, text: `what the ${kind} term promises` }] });
const kindRefusal = (kind, says) => {
  try {
    return treaty.contractCard(cardOf(kind, says)) && null;
  } catch (err) {
    return err.message;
  }
};

test('a command line and a full call are typed terms; each refuses a key it lacks or a form that is not its own', () => {
  assert.deepEqual([kindRefusal('cli', SHIP), kindRefusal('cli', { ...SHIP, format: 'text', output: [] }), kindRefusal('http-call', REFUND)], [null, null, null]);
  assert.deepEqual([kindRefusal('cli', { ...SHIP, exits: undefined }), kindRefusal('cli', { ...SHIP, format: 'yaml' }), kindRefusal('cli', { ...SHIP, output: undefined }),
    kindRefusal('cli', { ...SHIP, exits: ['ok'] }), kindRefusal('http-call', { ...REFUND, response: undefined }), kindRefusal('http-call', { ...REFUND, headers: 'X-Api-Key' })],
  ['term-malformed: tm-cli: cli-term.exits', 'term-malformed: tm-cli: cli-term.format', 'term-malformed: tm-cli: cli-term.output',
    'term-malformed: tm-cli: cli-term.exits', 'term-malformed: tm-http-call: http-call-term.response', 'term-malformed: tm-http-call: http-call-term.headers']);
});
