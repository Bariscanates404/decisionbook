// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A contract card and its terms as a person reads them: a term in one line whatever its kind says (a field as name:type, `?`
// after one that is not required), a card with its level in words, its size against what a person reads at a glance, and the address
// of each schema file it names. Every value goes through the ONE scrub of contract texts (contracts/reading SAID).
const treaty = require('@atlasbound/treaty'); // its vocabulary loads at its first use: a process that shows no card loads none
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { contract: W } } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');

const isField = (value) => value !== null && typeof value === 'object';
const termFieldSaid = (value) => (isField(value) ? `${shown.says(value.name)}:${shown.says(value.type)}${value.required ? '' : '?'}`
  : shown.says(value));
/** One key of what a term says: a list in brackets, any other value after `=`. */
const termKeySaid = ([key, value]) => (Array.isArray(value) ? `${shown.says(key)}(${value.map(termFieldSaid).join(', ')})`
  : `${shown.says(key)}=${shown.says(value)}`);
/** A term in one line: its id, its kind, what it says (a key left out or null is not said), the schema file it names, its text. */
const termLine = ({ id, kind, says, text, schema }) => filled(W.term, { id: shown.id(id), kind: shown.id(kind), text: shown.text(text),
  says: [...Object.entries(says).filter(([, value]) => value !== null).map(termKeySaid),
    ...(schema ? [filled(W.schema.named, { path: shown.says(schema.path) })] : [])].join(' ') });

/** A level as a heading says it: `level 1: promises to the outside`; a revision that says none has its own words. */
const levelSaid = (level) => (level === null ? W.levels.none : filled(W.level, { level, says: W.levels[level] }));
/** A card's head in one line: whose contract, its level, its side, who is on the other side. */
const contractCardLine = ({ module, contract, level, side, with: others }) => filled(W.card, { module: shown.name(module),
  contract: shown.name(contract), level: levelSaid(level), side: W.sides[side], with: shown.text(others) || W.noTerms });

/** How a card stands against its module's contract file, in words: draft, published with its revision and digest, changed since,
 * expected of another party, or its file not read. */
const cardStandingSaid = (seen) => filled(W.cardStates[seen.state], seen);
/** A card as a person reads it: its head, its scope, each term in one line. */
const contractCardLines = (card) => [contractCardLine(card), filled(W.cardScope, { scope: card.scope.map(shown.says).join(', ') }),
  ...card.terms.map(termLine)];

/** What draft says of one scope glob: how many tracked files it matches now, a warning where none, and where it is broad. */
const scopeLines = ({ glob, files, broad }, said = { glob: shown.says(glob), files }) => [filled(files ? W.scopeFiles : W.scopeNone, said),
  ...(broad ? [filled(W.scopeBroad, said)] : [])];

/** What `contract draft` says: the card, its lines, bytes and terms counted by what they are, what each scope glob matches, each schema
 * file with the address of its bytes (the card says the same, or draft refused), and a warning where the card or its module outgrew
 * its room. */
function draftText(o) {
  const { card, room } = o;
  const wire = card.terms.filter((term) => treaty.ENUMS.wireKind.includes(term.kind)).length;
  const decisions = card.terms.filter((term) => term.kind === 'decision').length;
  return [...contractCardLines(card),
    filled(W.cardCounted, { file: o.file === null ? W.cardOutside : shown.text(o.file), lines: o.lines, bytes: o.bytes,
      terms: card.terms.length, wire, decisions, other: card.terms.length - wire - decisions }),
    ...o.scope.flatMap((one) => scopeLines(one)),
    ...o.schemas.map((one) => filled(W.schema.same, { path: shown.says(one.path), term: shown.id(one.term), digest: one.digest })),
    ...(o.long ? [filled(W.cardLong, { lines: o.lines, bytes: o.bytes, room: room.lines, roomBytes: room.bytes })] : []),
    ...(o.crowded ? [filled(W.cardCrowded, { module: shown.name(card.module), cards: o.cards, room: room.cards })] : []),
    W.drafted].join('\n');
}

module.exports = { termLine, levelSaid, contractCardLines, cardStandingSaid, draftText };
