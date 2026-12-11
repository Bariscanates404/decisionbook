// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/knownred's helpers: a line of test code as its tokens, the chain of names a token starts, and whether tokens hold a
// form whole: what the reading of a test's mark is made of (core/knownred), never a piece of the line's text.

const TOKEN = /[\p{L}_$][\p{L}\p{N}_$]*|\p{N}+|\S/gu; // a name, a number, or one sign
const NAME = /^[\p{L}_$]/u;
const CALLS = ['(', '`']; // a call, or a tagged template (test.skip`title`)

/** A line of code as its tokens: each name and number whole, every other sign on its own. */
const codeTokens = (text) => String(text ?? '').match(TOKEN) ?? [];
const isNameToken = (token) => NAME.test(token ?? '');

// the chain of names that starts at token `i` (a.b.c) and the token after it
function chainAt(tokens, i) {
  const names = [tokens[i]];
  let end = i + 1;
  while (tokens[end] === '.' && isNameToken(tokens[end + 1])) {
    names.push(tokens[end + 1]);
    end += 2;
  }
  return { names, end, called: CALLS.includes(tokens[end]), spelled: `${names.join('.')}${tokens[end] ?? ''}` };
}

/** Whether `tokens` hold the tokens of `form` whole and in a row: a form inside a longer name is none. */
function holdsForm(tokens, form) {
  const want = codeTokens(form);
  return want.length > 0 && tokens.some((_, i) => want.every((token, k) => tokens[i + k] === token));
}

module.exports = { codeTokens, isNameToken, chainAt, holdsForm };
