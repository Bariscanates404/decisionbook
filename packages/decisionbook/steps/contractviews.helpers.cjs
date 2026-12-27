// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/contractviews' helper module: a card's name, how it stands against the contract file its module provides in this work tree,
// and the pins of this repository that rely on it. All read the files alone.
const treaty = require('@atlasbound/treaty');
const { person: { typedFor } } = require('@atlasbound/kit');
const { VERIFIED } = require('../contracts/reading.cjs');
const { ruleOf } = require('../contracts/codes.cjs');
const { providedFile } = require('../contracts/signing.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { AS_DATA } = require('./relied.cjs');
const { anchorHere } = require('./trustlist.cjs');

const { READ } = treaty;
const cardName = (card) => `${card.module}/${card.contract}`;
/** The address a revision signed from `card` would have: what its terms mean, as treaty addresses a revision's. */
const cardMeaning = ({ contract, terms }) => treaty.revisionMeaning({ signed: { contract, body: { terms, decisions: [] } } }).address;

/** How a card stands against the contract file its module provides in this work tree -> { state, revision?, digest?, code? }: `expects`
 * (never published), `draft` (no file, or no revision accepted in it), `published` (the accepted revision says exactly the card's
 * terms and level), `changed` (it says other terms or another level), `unread` with its code and what to do. */
function cardStanding(io, card) {
  if (card.side === 'expects') return { state: 'expects' };
  const read = orRefused(() => {
    const text = io.fs.readText(providedFile(card), AS_DATA);
    return text === null ? { code: READ.absent } : treaty.fileReading(Buffer.from(text, 'utf8'), anchorHere(io), { contract: card.contract });
  }, ({ code, routes }) => ({ code, next: routes?.[0] }));
  if (read.code === READ.absent) return { state: 'draft' };
  if (read.code !== VERIFIED) return { state: 'unread', code: read.code, next: read.next ?? ruleOf(read.code, typedFor(io)) };
  const same = read.revision === cardMeaning(card) && read.level === card.level;
  return { state: same ? 'published' : 'changed', revision: read.revision, digest: read.digest };
}
/** One card file as these verbs say it: where it lies, the card, how it stands; a file that is no card with its refusal. */
const cardSeen = (io, one) => (one.card ? { file: one.file, card: one.card, ...cardStanding(io, one.card) }
  : { file: one.file, card: null, ...one.refusal });
/** Does `pin` rely on `card`: its provider is the card's module in this repository, on the card's contract. */
const pinRelies = (pin, card) => pin.provider.repository === null && pin.provider.module === card.module && pin.contract === card.contract;
/** The pins of this repository that rely on `card` -> [{ name, consumer, terms }]. */
const pinsOn = (pins, card) => pins.filter(({ pin }) => pin && pinRelies(pin, card))
  .map(({ name, pin }) => ({ name, consumer: pin.consumer.module, terms: pin.terms }));

module.exports = { cardName, cardSeen, pinRelies, pinsOn };
