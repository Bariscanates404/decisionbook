// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one reader of contract cards over a repository's files in memory: every card file with its path, a file that is no card with its
// refusal, and nothing for a repository that holds none.
const test = require('node:test');
const assert = require('node:assert/strict');
const { errors } = require('@atlasbound/kit');
const { cardsHere } = require('../../steps/contractcards.cjs');
const { bookWorld } = require('../../contract/world.cjs');
const { contractCardOf } = require('../../contract/pinned.cjs');

const CARD = 'contracts/payments/payment-completed.card.json';
test('the reader hands every card file of a repository with its path, and a file that is no card with its refusal', () => {
  const stock = contractCardOf({ module: 'warehouse', contract: 'stock-reserved', scope: ['src/warehouse/**', 'db/stock.sql'] });
  const io = bookWorld({ files: { [CARD]: JSON.stringify(contractCardOf()), 'contracts/warehouse/stock-reserved.card.json': JSON.stringify(stock),
    'contracts/warehouse/broken.card.json': JSON.stringify(contractCardOf({ side: 'both' })), 'contracts/warehouse/elsewhere.card.json': JSON.stringify(stock),
    'contracts/warehouse/notes.md': 'no card', 'contracts/README.md': 'cards' } });
  assert.deepEqual(cardsHere(io).map((one) => [one.file, one.module, one.card?.contract ?? null, one.refusal ?? null]), [
    [CARD, 'payments', 'payment-completed', null],
    ['contracts/warehouse/broken.card.json', 'warehouse', null, { code: 'card-malformed', detail: 'Card.side' }],
    ['contracts/warehouse/elsewhere.card.json', 'warehouse', null, { code: 'card-misplaced', detail: 'contracts/warehouse/stock-reserved.card.json' }],
    ['contracts/warehouse/stock-reserved.card.json', 'warehouse', 'stock-reserved', null]]);
  assert.deepEqual(cardsHere(bookWorld()), []);
});

test('a contracts folder the disk refuses to list is said as one entry that is no card, never as a repository that holds none', () => {
  const io = bookWorld({ files: { [CARD]: JSON.stringify(contractCardOf()) } });
  const list = io.fs.list;
  io.fs.list = (folder) => {
    if (folder === 'contracts/payments') throw errors.fail('io-read-not-utf8', folder);
    return list(folder);
  };
  assert.deepEqual(cardsHere(io), [{ file: 'contracts/payments', module: null, card: null, refusal: { code: 'io-read-not-utf8', detail: null } }]);
});
