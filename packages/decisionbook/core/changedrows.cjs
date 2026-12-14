// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The changed lines of a plan's work as rows { file, line, text }: of the text `git diff` prints (a file's two names from its
// `---` and `+++` lines, then each hunk by the counts of its `@@ -a,b +c,d @@` line: so many old and new lines follow, whatever a line's
// own text begins with), and of a whole file. A hunk short of its counts is `git-failed`; a line past them: no row. A quoted name stays so.
const { errors: { fail }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');

// the two lines that name a file, by their mark: the side each names, and git's own prefix of that side
const NAMES = { '--- ': { side: 'was', prefix: 'a/' }, '+++ ': { side: 'now', prefix: 'b/' } };
// the old and the new lines a hunk's line takes of the counts, by its first character (a space: an unchanged line)
const TAKES = { '-': [1, 0], '+': [0, 1], ' ': [1, 1] };

// one side of a hunk's header (`-3,2`, `+7`): its first line and how many follow (a count not written: 1)
const hunkSide = (said) => said.slice(1).split(',').concat('1').slice(0, 2).map(Number);

// a line outside a hunk: a file's name on one side (to the tab git ends a name holding a space with; `/dev/null`: no file), a hunk's
// header (one whose numbers are no whole numbers: null), or another line of git's, which moves nothing
function headLine(at, line) {
  const names = NAMES[line.slice(0, 4)];
  const name = line.slice(4).split('\t')[0];
  if (names && name === '/dev/null') return { ...at, [names.side]: null };
  if (names) return { ...at, [names.side]: name.startsWith(names.prefix) ? name.slice(names.prefix.length) : name };
  if (!line.startsWith('@@')) return at;
  const [[old, oldLeft] = [], [now, newLeft] = []] = line.split(' ').slice(1, 3).map(hunkSide);
  return [old, oldLeft, now, newLeft].every(Number.isInteger) ? { ...at, old, oldLeft, new: now, newLeft } : null;
}

// a line inside a hunk: it takes its share of the counts, and a removed or an added one is a row under its side's name and number;
// a line of no side, or of a side with no line left or no name: null
function hunkLine(at, line, rows) {
  if (line.startsWith('\\')) return at; // git's remark on the line before it: `\ No newline at end of file`
  const [old, now] = TAKES[line[0]] ?? [];
  const next = { ...at, old: at.old + old, oldLeft: at.oldLeft - old, new: at.new + now, newLeft: at.newLeft - now };
  const row = old ? { file: at.was, line: at.old, text: line.slice(1) } : { file: at.now, line: at.new, text: line.slice(1) };
  if (!(next.oldLeft >= 0 && next.newLeft >= 0) || row.file === null) return null;
  if (old + now === 1) rows.push(row);
  return next;
}

/** The changed lines of the text `git diff` prints: [{ file, line, text }] (an added line by its new number, a removed one by its old). */
function changedRows(diff) {
  const rows = [];
  let at = { was: null, now: null, old: 0, new: 0, oldLeft: 0, newLeft: 0 };
  // the empty line added after the last is a line of no hunk: a text that ends inside one is refused there
  [...String(diff ?? '').split('\n'), ''].forEach((line, i) => {
    at = at.oldLeft + at.newLeft > 0 ? hunkLine(at, line, rows) : headLine(at, line);
    if (!at) throw fail('git-failed', filled(WORDS.diffUnread, { line: i + 1 }));
  });
  return rows;
}

/** A whole file as rows, every line counted as changed (a new file, or a planned file before any work). */
const wholeRows = (file, text) => String(text ?? '').split('\n').map((line, i) => ({ file, line: i + 1, text: line }));

module.exports = { changedRows, wholeRows };
