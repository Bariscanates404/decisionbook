// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/screen's helper module, the pieces more than one of its judgements reads: the one JSON object a screen runner's answer
// is, a list it holds, and why it is no answer of the one form.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { bound } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { finding: { runnerLines: LINES } } = require('../contracts/bounds.json');

const W = WORDS.bug.gate;

// an answer's lines, the first and the last of a code fence around them left out
const unfenced = (lines) => lines.filter((line, i) => !(i === 0 && ['```', '```json'].includes(line.trimEnd()))
  && !(i > 0 && i === lines.length - 1 && line === '```'));
/** The one JSON object an answer is, a code fence around it aside; any other text, a second object or more than LINES lines: null. */
function runnerSaid(message) {
  const lines = unfenced(String(message ?? '').trim().split('\n'));
  const text = lines.join('\n');
  const read = text.startsWith('{') && lines.length <= LINES ? bound.jsonOrNull(text) : null;
  return read !== null && typeof read === 'object' && !Array.isArray(read) ? read : null;
}
/** The list an answer `said` holds at `key`; any other value there: none. */
const saidList = (said, key) => (Array.isArray(said[key]) ? said[key] : []);
// how many errors an answer lists: its console errors, its HTTP errors, its checks that did not pass
const errorsListed = (said) => saidList(said, 'console_errors').length + saidList(said, 'http_errors').length
  + saidList(said, 'checks').filter((one) => one?.pass !== true).length;

/** Why `said` is no answer of the one form, in words; [] where it is one: an object with `pass` said, ONE capture named, and no pass
 * beside an error. */
function formProblems(said) {
  if (said === null || typeof said.pass !== 'boolean') return [W.answerForm];
  if (typeof said.capture !== 'string' || said.capture === '') return [W.answerCaptures];
  const n = said.pass ? errorsListed(said) : 0;
  return n ? [filled(W.answerErrors, { n })] : [];
}

module.exports = { runnerSaid, saidList, formProblems };
