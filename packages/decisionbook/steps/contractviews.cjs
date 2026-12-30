// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `decisionbook contract` and `contract show`, the two verbs that look at cards and pins together. The list says what this repository
// holds by level, from its files alone: each card with how it stands against the contract file its module provides, each pin at the
// level of its provider's card where that card is here. Show reads pins as it always did and says a reading's level, and for a card
// (named <module>/<contract>, or crossed by a plan's paths) how it stands and which pins of this repository rely on it. Neither writes.
const treaty = require('@atlasbound/treaty');
const { errors: { fail }, source: { FORMS } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { SAID: shown } = require('../contracts/reading.cjs');
const { scopeOf } = require('../core/fold.cjs');
const store = require('./store.cjs');
const { pinsHere, placeAsked, readingsCounted, isOffline } = require('./relied.cjs');
const { readerOf, pinsRead } = require('./contract.cjs');
const { cardSeen, pinRelies, pinsOn } = require('./contractviews.helpers.cjs');
const { cardName } = require('../contracts/contracttests.cjs');
const { cardFileOf } = require('./cardfile.cjs');
const { cardsHere, cardsCrossed } = require('./contractcards.cjs');

const { READ } = treaty;

async function contractList(_args, io) {
  const cards = cardsHere(io).map((one) => cardSeen(io, one));
  // a pin's level, from the files alone: its provider's card, where that card is in this repository (null: not said here)
  const levelOf = (pin) => cards.find((one) => one.card && pinRelies(pin, one.card))?.card.level ?? null;
  const pins = pinsHere(io).map(({ name, pin, key }) => (pin ? { ...pin, name, key, level: levelOf(pin) }
    : { name, key, code: READ.pinInvalid }));
  const out = { code: 'contracts-listed', depth: 'direct', offline: isOffline(io), pins, cards };
  return { out, code: out.code, n: { pins: pins.length, cards: cards.length } };
}

/** The cards a show was asked for: each named <module>/<contract> (none here: contract-card-unknown), then each a plan's paths cross,
 * with how it stands and the pins here that rely on it. */
function cardsAsked(io, names, plan) {
  const files = cardsHere(io);
  const here = files.filter((one) => one.card);
  const unknown = names.find((name) => !here.some((one) => cardName(one.card) === name));
  const broken = files.find((one) => !one.card && one.file === cardFileOf(unknown)); // a file there that is no card says why it is none
  if (broken) throw fail(broken.refusal.code, broken.refusal.detail ?? undefined);
  if (unknown !== undefined) throw fail('contract-card-unknown', shown.name(unknown));
  const crossed = plan ? cardsCrossed(io, scopeOf(store.readPlan(io, plan))).map((one) => one.file) : [];
  const pins = pinsHere(io);
  return here.filter((one) => names.includes(cardName(one.card)) || crossed.includes(one.file))
    .map((one) => ({ ...cardSeen(io, one), pins: pinsOn(pins, one.card) }));
}

async function contractShow(args, io) {
  const { rest, flags } = args;
  const loose = Boolean(flags.source || flags.local);
  if (loose ? !FORMS.name.test(String(flags.contract)) : !rest.length && !flags.plan) throw fail('plan-args', WORDS.usage.contractShow);
  const cardNames = rest.filter((word) => word.includes('/')); // a pin's name holds no slash: <module>/<contract> names a card here
  const pinNames = rest.filter((word) => !cardNames.includes(word));
  const cards = loose ? [] : cardsAsked(io, cardNames, flags.plan);
  const asksPins = pinNames.length > 0 || Boolean(flags.plan);
  const read = (loose && [await readerOf(io, flags).loose(placeAsked(flags), flags.contract)])
    || (asksPins ? await pinsRead(io, { ...args, rest: pinNames }) : []);
  const readings = read.map((made) => made.shown);
  return { out: { code: 'contract-shown', readings, cards }, code: 'contract-shown', ...readingsCounted(readings) };
}

module.exports = { contractList, contractShow };
