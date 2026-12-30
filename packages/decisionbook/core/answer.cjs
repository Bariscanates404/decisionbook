// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The one reader of an agent's tagged answer (the bug hunt's, core/hunt; a review step's, core/review): a row is its tag, a colon and
// its fields, read too behind a list mark (`- `, `1. `) and inside bold or backticks, as answers write lists; any other line is no answer.
// A tag the answer says once (its verdict, its tree) said again is named, never the last one kept: a retraction in a last line would pass.
// And the small readings the judges of such rows share: what a row lacks, how many times a word stands, a FINDING row by its fields.
const { BUG } = require('../contracts/bug.cjs');

const LINE = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?[*_`]*([A-Z]+)[*_`]*\s*:[*_`]*\s*(.*?)[*_`\s]*$/u;
// a row's fields part at each `|`; one inside a field (a shell pipe, `||`) is written `\|`
const PIPE = /(?<!\\)\|/u;

/** answerRows(message, tags, once) -> { rows: [{ tag, fields, line }], twice: [{ tag, line }] }: the rows of `tags` in order (`line`: its
 * number), and each row of a tag in `once` after its first: the first is the one that counts. */
function answerRows(message, tags, once = []) {
  const rows = String(message ?? '').split('\n').map((raw, i) => [LINE.exec(raw), i + 1]).filter(([hit]) => hit && tags.includes(hit[1]))
    .map(([[, tag, rest], line]) => ({ tag, fields: rest.split(PIPE).map((one) => one.trim().replace(/\\\|/gu, '|')), line }));
  const firstOf = (tag) => rows.find((row) => row.tag === tag);
  return { rows: rows.filter((row) => !once.includes(row.tag) || firstOf(row.tag) === row),
    twice: rows.filter((row) => once.includes(row.tag) && firstOf(row.tag) !== row).map(({ tag, line }) => ({ tag, line })) };
}

const MUTANTS = ['killed', 'survived', 'equivalent']; // what may become of a planted change
/** Each word of `list` with how many times it stands there. -> { [word]: n } */
const tallyOf = (list) => list.reduce((n, word) => ({ ...n, [word]: (n[word] ?? 0) + 1 }), {});
/** What a row lacks: the need of each of its rules ([holds, need]) that does not hold. -> [need] */
const needsUnmet = (rules) => rules.filter(([holds]) => !holds).map(([, need]) => need);
/** The need of a row of `n` fields, said with what a row of another count most often is: a bare `|` inside a field. -> [holds, need] */
const fieldsNeed = (n, c) => [c.length === n, `${n} fields (this row has ${c.length}: a "|" inside a field splits it, write it "\\|")`];
/** A bug hunt's FINDING row as its 9 fields, each a text (a missing one empty): severity, class, kind, file:line, reach, input -> output,
 * proof, found-by, verified. */
const findingFields = (c) => Array.from({ length: 9 }, (_, i) => c[i] ?? '');
/** Whether a FINDING row is a product finding (class product-bug or product-question). */
const productRow = (c) => BUG.issued.includes(c[1]);
/** Whether a product finding names no reachable input (reach none: no code passes it, no entry takes it). */
const unreached = (c) => productRow(c) && c[4] === 'none';

module.exports = { answerRows, MUTANTS, tallyOf, needsUnmet, fieldsNeed, findingFields, productRow, unreached };
