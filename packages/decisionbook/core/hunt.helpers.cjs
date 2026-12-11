// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/hunt's and core/seam's helper module: how many times each word stands in a list, the needs of a row's rules that do not
// hold, a pattern of the seams' data compiled, and a bug hunt's FINDING row read by its fields.

// THE one reading of a file:line, for every row of an answer and every record that names one: the name may hold a space, and a drive
// before it (a Windows path); a line, or a range of lines. AT_SOURCE: the same reading inside a longer pattern (a reach's `from:`)
const AT_SOURCE = '(?:[A-Za-z]:)?[^|:]*[^\\s|:]:\\d+(?:-\\d+)?';
const AT = new RegExp(`^${AT_SOURCE}$`, 'u');

/** Each word of `list` with how many times it stands there. -> { [word]: n } */
const tallyOf = (list) => list.reduce((n, word) => ({ ...n, [word]: (n[word] ?? 0) + 1 }), {});
/** What a row lacks: the need of each of its rules ([holds, need]) that does not hold. -> [need] */
const needsUnmet = (rules) => rules.filter(([holds]) => !holds).map(([, need]) => need);
/** The need of a row of `n` fields, said with what a row of another count most often is: a bare `|` inside a field. -> [holds, need] */
const fieldsNeed = (n, c) => [c.length === n, `${n} fields (this row has ${c.length}: a "|" inside a field splits it, write it "\\|")`];
/** A pattern the data names (its source text), compiled; none named: null. */
const patternOf = (source) => (source ? new RegExp(source, 'u') : null);
/** A bug hunt's FINDING row as its 9 fields, each a text (a missing one empty): severity, class, kind, file:line, reach, input -> output,
 * proof, found-by, verified. */
const findingFields = (c) => Array.from({ length: 9 }, (_, i) => c[i] ?? '');
/** Whether a FINDING row is a product finding (class product-bug or product-question). */
const productRow = (c) => ['product-bug', 'product-question'].includes(c[1]);
/** Whether a product finding names no reachable input (reach none: no code passes it, no entry takes it). */
const unreached = (c) => productRow(c) && c[4] === 'none';

module.exports = { AT, AT_SOURCE, tallyOf, needsUnmet, fieldsNeed, patternOf, findingFields, productRow, unreached };
