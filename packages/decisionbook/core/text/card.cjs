// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. One earlier plan as a card: which plan, why it is relevant to the work, what it decided and built, its links, what goes deeper.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { showCall } = require('./calls.cjs');
const { whoseOf, decidedAs, agedOf, replacedBy, lineAs } = require('./records.cjs');
const { WORDS, SHOWN: { card: shown }, shortCommit } = require('../../contracts/codes.cjs');
const { refOf } = require('../../contracts/shapes.cjs');
const { says: { card: { builtFiles: BUILT_FILES } } } = require('../../contracts/bounds.json');
const { dayHere } = require('../../base/time.cjs');

/** What the plan built: its first files, then its last own commit, or the range from its first to its last. */
function builtLine({ files, own }) {
  const named = shown.files(files.slice(0, BUILT_FILES).join(', '));
  const more = files.length > BUILT_FILES ? filled(WORDS.cardMoreFiles, { n: files.length - BUILT_FILES }) : '';
  const shas = own.map((commit) => shown.sha(shortCommit(commit.sha)));
  const range = shas.length > 1 ? filled(WORDS.cardRange, { first: shas[0], n: shas.length }) : '';
  return filled(WORDS.cardBuilt, { files: named, more, last: shas.at(-1), range });
}

/** A decision on a card (records lineAs; `day`: the card's own, not said again). */
const CARD_DECISION = {
  head: (d) => shown.key(d.key),
  line: (d, day) => filled(WORDS.cardDecision, { key: shown.key(d.key), value: decidedAs(d, shown), who: whoseOf(d), aged: agedOf(d, day),
    replaced: d.supersededBy ? filled(WORDS.cardReplaced, { by: replacedBy(d) }) : '' }),
};

/** The commands that show more of a card: its decisions, the history of the file it was found by, its first decision. */
function deeperLine(card) {
  const file = card.file ? [showCall(refOf('file', shown.file(card.file)))] : [];
  const decision = card.decisions.length ? [showCall(refOf('decision', shown.key(card.decisions[0].key)))] : [];
  return filled(WORDS.cardDeeper, { calls: [showCall(card.id, 'decisions'), ...file, ...decision].join(' | ') });
}

function cardText(card) {
  const day = card.at ? dayHere(card.at) : null;
  const replaced = card.replacedBy ? filled(WORDS.cardReplacedBy, { plan: shown.replacedBy(card.replacedBy) }) : '';
  // the decisions the card left out, and where they are
  const more = card.more ? filled(WORDS.cardMore, { n: card.more, call: showCall(card.id, 'decisions') }) : '';
  const said = card.decisions.map((d) => lineAs(d, CARD_DECISION, day)).join('; ');
  const decisions = card.decisions.length ? [filled(WORDS.cardDecisions, { said, more })] : [];
  const built = card.built && card.built.own.length ? [builtLine(card.built)] : [];
  const links = card.linked.map((l) => `${l.rel} ${l.id}: ${l.why}`).join('; ');
  const linked = card.linked.length ? [filled(WORDS.cardLinked, { links: shown.links(links) })] : [];
  const unverified = card.unverified ? ` ${WORDS.cardUnverified}` : '';
  return [`- ${card.id} ${card.state}${day ? ` (${day})` : ''}${unverified}${replaced}: ${shown.title(card.title)}`,
    filled(WORDS.cardWhyHere, { path: shown.path(card.path) }), ...decisions, ...built, ...linked, deeperLine(card)].join('\n');
}

module.exports = { cardText };
