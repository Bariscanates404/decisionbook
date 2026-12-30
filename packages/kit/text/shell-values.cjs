// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: what the shell runs or sets while it makes a word, before any program gets it. A sum (`$((…))`, `$[…]`, the
// offset of `${x:n}`, a subscript) sets the variables it assigns and runs the text a variable holds; `${!x}`, `${x@P}` and zsh's `${(e)x}`
// and `$x[…]` run or name by a value.
const { assigned, spelled } = require('./shell-words.cjs');
const { isDigits } = require('../base/text.cjs');
const { longest: LONGEST, many: MANY } = require('./shell.json').expansions;

const MODES = ['#', '=', '~', '^', '+']; // what may stand between a `$` or `${` and the name
const SPECIAL = ['@', '*']; // a name of one sign, and an index that is no sum
const PLAIN_COLON = ['-', '+', '?', '=']; // `${x:-y}` and its like are no offset
const CHANGES = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '++', '--']; // behind a name in a sum: it is assigned
const SUM_SIGNS = ' \t\n+-*/%()<>!=&|?:,$#{}~^."\'`[]'; // beside names and numbers, all a sum holds whose text shows
const COMPARED = ['=', '!']; // before a `=`: a comparison
const COUNTS = ['-eq', '-ne', '-gt', '-ge', '-lt', '-le']; // test's words between two numbers
const HIDDEN = '\0'; // in place of a quoted text the shell would read in a sum

const inName = (char) => char !== undefined && (char === '_' || isDigits(char) || char.toLowerCase() !== char.toUpperCase());
function nameEnd(text, from) {
  let end = from;
  while (inName(text[end])) end += 1;
  return end;
}
/** Each name in a text, with where it begins and ends. */
function variableNames(text) {
  const names = [];
  for (let at = 0; at < text.length; at += 1) {
    const end = nameEnd(text, at);
    if (end > at && !isDigits(text[at])) names.push({ name: text.slice(at, end), at, end });
    at = Math.max(at, end);
  }
  return names;
}
const holdsName = (text, names) => variableNames(text).some(({ name }) => names.has(name));
const isMany = (text) => text.split('$', MANY + 2).length > MANY + 1;
/** Where the bracket that opens at `at` is closed; the text's end where it is not, or too far. */
function closeOf(text, at, [open, close]) {
  let depth = 0;
  for (let i = at; i < Math.min(text.length, at + LONGEST); i += 1) {
    depth += Number(text[i] === open) - Number(text[i] === close);
    if (depth === 0) return i;
  }
  return text.length;
}

/** A word as written without each command it runs first (`subs`): that is read as a command of its own. */
function withoutCommands(w) {
  const raw = spelled(w);
  let out = '';
  let from = 0;
  for (const sub of w.subs ?? []) {
    const at = raw.indexOf(sub, from);
    if (at !== -1) [out, from] = [out + raw.slice(from, at), at + sub.length];
  }
  return out + raw.slice(from);
}
const indexOrEnd = (text, char, from) => (text.includes(char, from) ? text.indexOf(char, from) : text.length);
const isExpanded = (text) => text.includes('$') || text.includes('`');
/** What of a word the shell expands, '' for one with no `$`; HIDDEN: a '…' whose text would expand, a character behind a backslash. */
function expandedText(w) {
  const raw = withoutCommands(w);
  if (!raw.includes('$')) return '';
  let out = '';
  let double = false;
  for (let i = 0; i < raw.length; i += 1) {
    const end = raw[i] === "'" && !double ? indexOrEnd(raw, "'", i + 1) : i;
    double = double !== (raw[i] === '"');
    if (raw[i] === '\\') out += HIDDEN;
    else out += isExpanded(raw.slice(i, end)) ? HIDDEN : raw.slice(i, end + 1);
    i = raw[i] === '\\' ? i + 1 : end;
  }
  return out;
}
// of a heredoc: its text is not expanded
const isPlainText = (delimiter) => ["'", '"', '\\'].some((mark) => delimiter?.raw.includes(mark));
const expandedWords = ({ words, redirs }) => [...words, ...redirs.flatMap(({ target }) => target ?? [])];
/** Every text of a command the shell expands, with the word that holds its commands: its words', its redirections' targets' and what a
 * heredoc feeds it. */
const textsWith = (command) => expandedWords(command).map((w) => ({ text: expandedText(w), w }))
  .concat(command.redirs.filter(({ target, body }) => body !== undefined && !isPlainText(target))
    .map(({ body, target }) => ({ text: body, w: target })));
const textsOf = (command) => textsWith(command).map(({ text }) => text);

function pastModes(text, from) {
  let at = from;
  while (MODES.includes(text[at])) at += 1;
  return at;
}
/** The name a `$` or `${` is of, from `from` on -> its end: a name, a number or one sign. */
function namedTo(text, from) {
  const at = pastModes(text, from);
  return SPECIAL.includes(text[at]) ? at + 1 : nameEnd(text, at);
}
/** What a `${` at `at` begins -> { runs, sums }: its subscript and its offset are sums. */
function bracedAt(text, at) {
  const close = closeOf(text, at + 1, '{}');
  if (['!', '('].includes(text[at + 2])) return { runs: true, sums: [] };
  const named = namedTo(text, at + 2);
  const end = text[named] === '[' ? closeOf(text, named, '[]') : named;
  const index = text.slice(named + 1, end);
  const behind = end === named ? named : end + 1;
  const offset = text[behind] === ':' && !PLAIN_COLON.includes(text[behind + 1]) ? [text.slice(behind + 1, close)] : [];
  const runs = text[behind] === '@' || ['[', '$('].some((mark) => index.includes(mark));
  return { runs, sums: [...(SPECIAL.includes(index) ? [] : [index]), ...offset] };
}
/** The same of any `$`; a subscript with no braces is zsh's alone, and only a number or a sign is none that runs. */
function expansionAt(text, at) {
  if (text.startsWith('$((', at)) return { runs: false, sums: [text.slice(at + 3, closeOf(text, at + 1, '()') - 1)] };
  if (text[at + 1] === '[') return { runs: false, sums: [text.slice(at + 2, closeOf(text, at + 1, '[]'))] };
  if (text[at + 1] === '{') return bracedAt(text, at);
  const end = namedTo(text, at + 1);
  const index = text.slice(end + 1, closeOf(text, end, '[]'));
  return { runs: end > at + 1 && text[end] === '[' && !SPECIAL.includes(index) && !isDigits(index), sums: [] };
}
/** A text's expansions -> { runs: one runs or names by a value, sums: the text of each sum }. */
function expansionsIn(text) {
  if (isMany(text)) return { runs: true, sums: [] };
  const found = [];
  for (let at = text.indexOf('$'); at !== -1; at = text.indexOf('$', at + 1)) found.push(expansionAt(text, at));
  return { runs: found.some(({ runs }) => runs), sums: found.flatMap(({ sums }) => sums) };
}

const isWrittenName = (sum, end) => {
  const before = sum.slice(0, end).trimEnd();
  let at = before.length;
  while (inName(before[at - 1])) at -= 1;
  return at < before.length && !isDigits(before[at]) && !['$', '}', '"', "'", ']', ')', '`', '#'].includes(before[at - 1]);
};
/** Where the sign of the `=` at `at` begins (`<<=`), or null: it compares. */
function assignsFrom(sum, at) {
  if (sum[at + 1] === '=' || COMPARED.includes(sum[at - 1])) return null;
  if (['<', '>'].includes(sum[at - 1])) return sum[at - 2] === sum[at - 1] ? at - 2 : null;
  return '+-*/%&|^'.includes(sum[at - 1] ?? ' ') ? at - 1 : at;
}
function countsPlain(sum, at) {
  const behind = sum.slice(at + 2).trimStart()[0];
  return isWrittenName(sum, at) || (inName(behind) && !isDigits(behind));
}
/** Whether a sum's text shows all it does: names, numbers and signs, one subscript deep, and each name it assigns written out. */
function sumShows(sum) {
  if (sum.length > LONGEST || ![...sum].every((char) => inName(char) || SUM_SIGNS.includes(char))) return false;
  return [...sum].every((char, at) => {
    if (char === '[') return !sum.slice(at + 1, closeOf(sum, at, '[]')).includes('[');
    if (char === '=') return assignsFrom(sum, at) === null || isWrittenName(sum, assignsFrom(sum, at));
    return !['++', '--'].includes(sum.slice(at, at + 2)) || countsPlain(sum, at);
  });
}

/** Whether a text a command prints may be a sum that assigns or runs: it holds `NAME=`, or a subscript. */
const printsSum = (text) => text.includes('[') || variableNames(text)
  .some(({ at, end }) => text[end] === '=' && text[end + 1] !== '=' && text[at - 1] !== '-');
const sumsOf = (command) => textsOf(command).flatMap((text) => expansionsIn(text).sums);
// whether a text holds a sum, and `prints(w)` says of its word that a command in it may print one that assigns or runs
const sumsPrinted = (command, prints) => textsWith(command).some(({ text, w }) => w && expansionsIn(text).sums.length > 0 && prints(w));
/** Whether a command holds a sum of a variable that shows more than a value (`runs`, text/shell-given), or a sum or a number of a test,
 * which is a sum in zsh, of an output that may be one (`isUnsure`). */
const sumsText = (command, { runs, isUnsure }) => sumsOf(command).some((sum) => holdsName(sum, runs)) || sumsPrinted(command, isUnsure)
  || (command.words.some(({ word }) => COUNTS.includes(word)) && command.words.some(isUnsure));
/** Whether a command holds an expansion that may run or assign what no text shows. */
const computes = (command, values) => textsOf(command).some((text) => expansionsIn(text).runs) || !sumsOf(command).every(sumShows)
  || sumsPrinted(command, ({ subs }) => (subs ?? []).some(printsSum)) || sumsText(command, values);

const isChanged = (sum) => ({ at, end }) => {
  const behind = sum.slice(end).trimStart();
  const before = sum.slice(0, at).trimEnd();
  return (CHANGES.some((mark) => behind.startsWith(mark)) && !behind.startsWith('==')) || before.endsWith('++') || before.endsWith('--');
};
// whether a command can hold a sum at all: every command of a long line is asked, and few hold a `$`
const maySum = ({ words, redirs }) => redirs.length > 0 || words.some((w) => spelled(w).includes('$'));
/** The variables a command in `lang` sets: by its assignment words, and in sh by its sums. */
function variablesSet(command, lang) {
  const names = assigned(command.words, lang);
  if (lang !== 'sh' || !maySum(command)) return names;
  return [...names, ...sumsOf(command).flatMap((sum) => variableNames(sum).filter(isChanged(sum)).map(({ name }) => name))];
}

module.exports = { COUNTS, inName, nameEnd, computes, sumsText, variablesSet, holdsName, printsSum, withoutCommands, isMany, closeOf,
  pastModes, namedTo };
