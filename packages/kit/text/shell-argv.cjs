// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: inline code's own arguments. `node -e '<code>' a b` hands the code a and b (process.argv[1] and [2]), so an
// argument term (shell.json `code.argv`: its spelling and the index of the first word) is valued as the word the command line gives
// there. A word that expands, a missing one, or any option after the code (a runtime may take it, or drop a `--`) tells nothing.
const { code: { argv: FIRST_INDEX } } = require('./shell.json');

const DIGITS = '0123456789';

/** The words after the code text as the code's arguments: each literal word's text, or null for all when one is an option. */
const argumentsOf = (words) => (words.some((w) => w.word.startsWith('-')) ? words.map(() => null) : words.map((w) => (w.literal ? w.word : null)));

/** The values of `text` when it is one argument term, in text/shell-code's form ([[word]], or [null] when the word is not told);
 * undefined when it is no argument term. */
function argumentTerm(text, given) {
  const term = text.trim();
  const spelling = Object.keys(FIRST_INDEX).find((name) => term.startsWith(`${name}[`) && term.endsWith(']'));
  const index = spelling ? term.slice(spelling.length + 1, -1) : '';
  if (!index || [...index].some((digit) => !DIGITS.includes(digit))) return undefined;
  const word = given[Number(index) - FIRST_INDEX[spelling]];
  return [typeof word === 'string' ? [word] : null];
}

module.exports = { argumentsOf, argumentTerm };
