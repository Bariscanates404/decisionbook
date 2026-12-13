// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The one reader of an agent's tagged answer (the bug hunt's, core/hunt; a review step's, core/review): a row is its tag, a colon and
// its fields, read too behind a list mark (`- `, `1. `) and inside bold or backticks, as answers write lists; any other line is no answer.
// A tag the answer says once (its verdict, its tree) said again is named, never the last one kept: a retraction in a last line would pass.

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

module.exports = { answerRows };
