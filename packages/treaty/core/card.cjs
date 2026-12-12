// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A contract CARD, pure: one contract of one module as a person reads and signs it, before any record exists (contracts/shapes Card).
// Its terms are judged as a revision's are, so a card that is one makes a revision that stands. A refusal names the field and, for a
// term, its id: a card is the repository's own file, read by the person and the session that wrote it.
const { errors: { fail } } = require('@atlasbound/kit');
const { ENUMS } = require('../contracts/shapes.cjs');
const { isRepositoryPath, termOwes } = require('../contracts/terms.cjs');
const { refusalOn, namedTwice } = require('../contracts/helpers.cjs');
const { misshapen, unnamedKeys } = require('../contracts/record.cjs');

// what a person reads at a glance and keeps apart: a card or a module over these is still one, and whoever shows it says so
// (a line holds 140 characters at most, so a card of one long line is as long as its bytes say)
const ROOM = Object.freeze({ lines: 40, bytes: 40 * 140, cards: 15 });

/** What one term says against its kind: the first field that is not its kind's, else the first key its kind does not name, else what
 * the term owes beyond its keys (contracts/terms). */
function termRefusal(term) {
  const shape = `${term.kind}-term`;
  const field = misshapen(shape, term.says, 'term-malformed')?.field ?? unnamedKeys(shape, term.says)[0] ?? termOwes(term);
  return field ? refusalOn('term-malformed', `${term.id}: ${field}`) : null;
}

const WILD = ['*', '?', '{', '}', '[', ']'];
/** Can a scope glob cross a plan's paths and no more: a path of the repository whose first step is a name (`**` and `*` alone cross
 * every plan, `./x`, `/x` and `x\y` cross none). */
const isScopeGlob = (glob) => isRepositoryPath(glob) && !WILD.some((mark) => glob.split('/')[0].includes(mark));

/** The first refusal of a card as { code, field }, or null: its shape, exactly its keys, a scope and a term at least, each scope glob
 * one that can cross a plan, each term id once, each term what its kind says. */
function cardRefusal(card) {
  const shaped = misshapen('Card', card, 'card-malformed');
  if (shaped) return shaped;
  const [stray] = unnamedKeys('Card', card);
  const empty = ['scope', 'terms'].find((list) => !card[list].length);
  if (stray || empty || !card.scope.every(isScopeGlob)) return refusalOn('card-malformed', stray ?? `Card.${empty ?? 'scope'}`);
  if (namedTwice(card.terms.map((term) => term.id))) return refusalOn('term-id-repeated', 'Card.terms');
  return card.terms.map(termRefusal).find(Boolean) ?? null;
}

/** contractCard(card) -> the card as given when it is one, else a coded refusal naming the field. */
function contractCard(card) {
  const refusal = cardRefusal(card);
  if (refusal) throw fail(refusal.code, refusal.field);
  return card;
}

/** cardSize(text, cards) -> { lines, bytes, long, crowded, room }: the lines and the bytes of a card's file as written, whether either
 * is more than `room` holds, and whether its module's `cards` (how many, this one counted) are. */
function cardSize(text, cards) {
  const lines = text.split('\n').length - Number(text.endsWith('\n'));
  const bytes = Buffer.byteLength(text, 'utf8');
  return { lines, bytes, long: lines > ROOM.lines || bytes > ROOM.bytes, crowded: cards > ROOM.cards, room: ROOM };
}

/** cardsByLevel(held) -> [{ level, held }] for level 1, 2, 3 in that order: of `held` (cards, or readings that say a `level`), the ones
 * at each. */
const cardsByLevel = (held) => ENUMS.level.map((level) => ({ level, held: held.filter((one) => one.level === level) }));

module.exports = { contractCard, cardSize, cardsByLevel };
