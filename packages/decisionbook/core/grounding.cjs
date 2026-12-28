// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Which sources a work must look in (a card's `when` and `always`, contracts/sources.json): over the files it names, the words and
// the branch that ask for it, and its level; every other card is the catalogue, which the AI judges.
const { anyOverlap } = require('../base/glob.cjs');

const DIGITS = '0123456789';
const NAME_CHARACTERS = [...`${DIGITS}abcdefghijklmnopqrstuvwxyz`];
/** Whether `text` holds an id that starts with `prefix` (`PAY-` in "fix PAY-12", in the branch `pay-12-cap`): the prefix in any case, a
 * number after it, and no letter or digit of a longer word before it. */
function holdsId(text, prefix) {
  const held = String(text).toLowerCase();
  const start = prefix.toLowerCase();
  for (let at = held.indexOf(start); at >= 0; at = held.indexOf(start, at + 1)) {
    if (!NAME_CHARACTERS.includes(held[at - 1]) && DIGITS.includes(held[at + start.length] ?? ' ')) return true;
  }
  return false;
}
/** Whether a card is a duty of a work: `files` its paths and globs, `texts` the messages that ask for it and its branch, `level`: a small
 * fix takes only what its files or its words name. */
const isDuty = ({ when, always }, { files, texts, level }) => Boolean((when?.paths && anyOverlap(when.paths, files))
  || when?.prefixes?.some((prefix) => texts.some((text) => text && holdsId(text, prefix)))
  || (always && level !== 'micro'));
/** The cards of a work -> { duties: those it must look in, others }. */
function groundingOf(cards, work) {
  const { must = [], may = [] } = Object.groupBy(cards, (card) => (isDuty(card, work) ? 'must' : 'may'));
  return { duties: must, others: may };
}

module.exports = { groundingOf };
