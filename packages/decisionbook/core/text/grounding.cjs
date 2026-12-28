// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The block a task is given of the sources its team named: those this work must look in, each with where, how to search it and how
// this machine reaches it; the others in a line each; how a look is made and recorded. A card's words are data, cut to a bound.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { sources: W, tell: TELL }, shortOf, SHOWN: { sources: shown } } = require('../../contracts/codes.cjs');
const { reachSaid, dutySaid } = require('./sources.cjs');
const { boundedLines } = require('./budget.cjs');
const { says: { sources: { bytes: LIST_BYTES } } } = require('../../contracts/bounds.json');

/** A card as the block says it: one this work must look in with where it is, how to search it, when to doubt it and how this machine
 * reaches it; any other in a line, which says for what work it is a must: a plan that grows into that work must look there too. */
const cardSaid = (words) => (card) => filled(words, { id: card.id, name: shown.name(card.name), product: card.product,
  holds: shown.holds(card.holds), where: shown.where(card.where), here: shown.here(reachSaid(card)),
  search: card.search ? filled(W.searchFor, { search: shown.search(card.search) }) : '',
  trust: card.trust ? filled(W.trusted, { trust: shown.trust(card.trust) }) : '',
  due: card.when || card.always ? filled(W.otherDue, { duty: shown.duty(dutySaid(card)) }) : '' });

/** The block's text, null where the team named no source. */
function groundingText({ duties, others, unreadable }) {
  if (unreadable) return `${TELL} ${shortOf('sources-unreadable')} (${unreadable}).`;
  const listed = [[W.duties, W.duty, duties], [W.others, W.other, others]].filter(([, , cards]) => cards.length);
  const lines = listed.flatMap(([heading, words, cards]) => boundedLines({ head: [heading], list: cards.map(cardSaid(words)), tail: [],
    max: LIST_BYTES, more: W.listCall }));
  return listed.length ? [...lines, W.how].join('\n') : null;
}

/** What a session's start has the AI tell a person whose team named sources this machine does not reach: each with the team's own line on
 * how to get there. null: it reaches every one. */
function unreachedText(cards) {
  const away = cards.filter((card) => !card.via).map(({ id, name, product, setup }) => filled(W.unreachedCard,
    { id, name: shown.name(name), product, setup: setup ? `: ${shown.search(setup)}` : '' }));
  return away.length ? boundedLines({ head: [W.unreached], list: away, tail: [], max: LIST_BYTES, more: W.listCall }).join('\n') : null;
}

/** Each source a write recorded as one it could not use, as the sentence the AI says to the person beside its questions. */
const unusedLines = (unused) => unused.map(({ name, state, setup }) => filled(W.tell, { name: shown.name(name), why: W.unusable[state],
  setup: setup ? filled(W.access, { setup: shown.search(setup) }) : '' }));

/** Each source a plan still owes: one with no look yet, with how this machine reaches it; one that could not be used and still waits for
 * the person's word. */
const owedLines = (owed = []) => owed.map(({ card, look }) => filled(look ? W.owedWord : W.owedLook,
  { id: card.id, name: shown.name(card.name), state: look?.state, here: shown.here(reachSaid(card)) }));

module.exports = { owedLines, groundingText, unreachedText, unusedLines };
