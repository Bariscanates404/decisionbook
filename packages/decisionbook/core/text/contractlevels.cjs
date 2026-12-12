// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `contract` and `contract show` say of cards and pins together: the list grouped by level (a card with how it stands, a
// pin with what it relies on; what the files alone give no level for under its own heading), and for show each reading with its
// level, revision and digest in one plain line after its frame, and each card with the pins of this repository that rely on it.
const treaty = require('@atlasbound/treaty'); // its rules load at their first use: a process that lists nothing loads none
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS: { contract: W } } = require('../../contracts/codes.cjs');
const { SAID: shown } = require('../../contracts/reading.cjs');
const { whichOf } = require('./contract.helpers.cjs');
const { levelSaid, contractCardLines, cardStandingSaid } = require('./contractcard.cjs');
const { readingLines } = require('./contract.cjs');

const cardListed = (seen) => filled(W.cardListed, { module: shown.name(seen.card.module), contract: shown.name(seen.card.contract),
  state: cardStandingSaid(seen), side: W.sides[seen.card.side], terms: seen.card.terms.length, file: seen.file });
/** A file under contracts/ that is no card, in one line: where it lies and why it is none. */
const cardNone = (seen) => filled(W.cardNone, { file: shown.text(seen.file), code: seen.code, detail: shown.text(seen.detail ?? '') });
/** A pin in one line: whose contract it holds at which commit and the terms relied on, or that its file is no pin. */
const pinListed = (pin) => filled(W.pin, { name: shown.name(pin.name),
  held: pin.source ? `${whichOf(pin)}${filled(W.relies, { terms: pin.terms.join(', ') || W.noTerms })}` : `${W.notRead} (${pin.code})` });

/** What `contract` says: under each level that holds something its cards, then its pins; then the pins the files give no level for,
 * the files that are no card or no pin, and that dependencies are direct only. */
function listText({ pins, cards, offline }) {
  const rows = [
    ...cards.map((seen) => (seen.card ? { level: seen.card.level, line: cardListed(seen) } : { odd: true, line: cardNone(seen) })),
    ...pins.map((pin) => ({ level: pin.level, odd: !pin.source, line: pinListed(pin) }))];
  const held = rows.filter((row) => !row.odd);
  const groups = [...treaty.cardsByLevel(held).map((group) => ({ head: levelSaid(group.level), rows: group.held })),
    { head: W.levels.unread, rows: held.filter((row) => row.level === null) }];
  const lines = [...groups.filter((group) => group.rows.length).flatMap((group) => [group.head, ...group.rows.map((row) => `  ${row.line}`)]),
    ...rows.filter((row) => row.odd).map((row) => row.line)];
  return [...(lines.length ? lines : [W.none]), W.direct, ...(offline ? [W.offlineOn] : [])].join('\n');
}

/** A card as show says it: the card, how it stands, the pins of this repository that rely on it, and what cannot be seen from here. */
function contractCardShown(seen) {
  const relying = seen.pins.map((pin) => filled(W.cardPin, { name: shown.name(pin.name), consumer: shown.name(pin.consumer),
    terms: pin.terms.join(', ') || W.noTerms }));
  return [...contractCardLines(seen.card), filled(W.cardStands, { file: seen.file, state: cardStandingSaid(seen) }),
    relying.length ? filled(W.cardPins, { pins: relying.join('; ') }) : W.cardNoPins, W.elsewhere];
}
/** What `contract show` says: each reading as every verb says it, a verified one followed by its level, revision and digest in one
 * plain line; then each card asked for. */
function contractShownText({ readings, cards }) {
  const facts = (one) => filled(W.readingFacts, { name: shown.name(one.pin ?? W.unpinned), level: levelSaid(one.level ?? null),
    revision: one.revision, digest: one.source.digest });
  const lines = [...readings.flatMap((one) => [...readingLines(one), ...(one.state === 'verified' ? [facts(one)] : [])]),
    ...cards.flatMap(contractCardShown)];
  return (lines.length ? lines : [W.noneApply]).join('\n');
}

module.exports = { listText, contractShownText };
