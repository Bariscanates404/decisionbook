// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: how a row of text/shell.json reads a command's words: its options the getopt way, each option's argument
// (glued or the next word), its operands, the files its `out` names and which operands it writes (`when`, `unless`, `into`, `script`);
// an old-style first word (tar xzf) is a bundle of options; a script's #! line is read by env's row where env runs its program.
const win = require('./shell-win.cjs');
const { commands: { env: ENV } } = require('./shell.json');
const { programOf } = require('../base/paths.cjs');

const TAKES = ['takes', 'out', 'chdir', 'into']; // a row's fields whose option takes an argument
const NAMES = [...TAKES, 'glued', 'script', 'when', 'unless', 'whole', 'only', 'valued']; // every option a row names

/** THE reader of a row's option field: whether `word` is one of the options (or words) the row lists under `field`. */
const optionIs = (row, field, word) => Array.isArray(row[field]) && row[field].includes(word);
const rowNames = (row, fields, name) => fields.some((field) => optionIs(row, field, name));

function unitsOf(text, row) {
  const equals = text.indexOf('=');
  if (text.startsWith('--') && equals !== 2) return [equals === -1 ? [text, undefined] : [text.slice(0, equals), text.slice(equals + 1)]];
  if (rowNames(row, NAMES, text)) return [[text, undefined]];
  return [...text.slice(1)].map((letter, k) => [`-${letter}`, text.slice(k + 2) || undefined]);
}

function optionAt(parts, args, i, row) {
  for (const [name, rest] of unitsOf(args[i].word, row)) {
    const takes = rowNames(row, ['glued'], name) ? 'glued' : rowNames(row, TAKES, name);
    const arg = takes && rest !== undefined ? { ...args[i], word: rest } : undefined;
    parts.opts.push({ name, arg: arg || (takes === true ? args[(i += 1)] : undefined) });
    if (takes) break;
  }
  return i;
}

function rowWordsOf(args, row) {
  const parts = { opts: [], files: [], at: [] };
  const ends = row.sub !== undefined || typeof row.runs === 'number' || row.names === true;
  const operand = (w, i, dashed) => {
    parts.at.push(i);
    parts.files.push(row.maybe && !dashed && !parts.files.length ? { ...w, maybe: true } : w);
    return dashed || ends;
  };
  for (let i = 0, dashed = false; i < args.length; i += 1) {
    const w = args[i];
    if (!dashed && w.word === '--') dashed = !row.expression;
    else if (!dashed && w.word.length > 1 && w.word.startsWith('-')) i = optionAt(parts, args, i, row);
    else if (w.word) dashed = operand(w, i, dashed);
  }
  return parts;
}

function outsOf(row, { opts, files }) {
  const named = opts.filter(({ name }) => optionIs(row, 'out', name)).map(({ arg }) => arg);
  const glued = files.filter((w) => row.outs && w.word.length > row.outs.length && w.word.startsWith(row.outs));
  return [...named, ...glued.map((w) => ({ ...w, word: w.word.slice(row.outs.length) }))].filter(Boolean);
}

// The script operand is set aside only where no long option is one the row does not name (getopt_long takes abbreviations).
function rowFiles(row, { opts, files }) {
  const has = (field) => opts.some(({ name }) => optionIs(row, field, name));
  if (!has('when') && (row.unless === undefined ? row.when !== undefined : has('unless'))) return null;
  const into = opts.find(({ name, arg }) => arg && optionIs(row, 'into', name));
  const all = into ? [...files, win.asFolder(into.arg)] : files;
  const unknown = opts.some(({ name }) => name.startsWith('--') && !rowNames(row, NAMES, name));
  return row.script && !has('script') && !unknown ? all.slice(1) : all;
}

const oldStyle = (row, words) => (row.bundle && /^[A-Za-z]+$/.test(words[0]?.word ?? '') ? [{ ...words[0], word: `-${words[0].word}` }, ...words.slice(1)] : words);

// where a command a row runs ends: at the first word from `start` on that is one of its `until`, else at the end of its words
function runEnd(row, args, start) {
  let end = start;
  while (end < args.length && !optionIs(row, 'until', args[end].word)) end += 1;
  return end;
}
// env's own reading of the words before the command it runs (a row that `assigns`): each that holds a `=` sets a variable, of any name
const holdsEquals = ({ word }) => word.includes('=');
function assignedBy(row, words) {
  const end = row.assigns ? words.findIndex((w) => !holdsEquals(w)) : 0;
  return words.slice(0, end === -1 ? words.length : end);
}

// the commands a row runs, each [start, end) of its words: from its operand n on (a number), or after each word that is one of `runs`,
// the next looked for after this one ends (find's -exec runs up to its `;` or `+`; an -exec inside that command is that command's own)
function commandsRun(row, args, at) {
  const start = at[row.runs] === undefined ? undefined : at[row.runs] + assignedBy(row, args.slice(at[row.runs])).length;
  if (typeof row.runs === 'number') return start === undefined || start === args.length ? [] : [[start, runEnd(row, args, start)]];
  const spans = [];
  for (let word = 0; word < args.length; word += 1) {
    if (optionIs(row, 'runs', args[word].word)) {
      spans.push([word + 1, runEnd(row, args, word + 1)]);
      word = spans.at(-1)[1];
    }
  }
  return spans;
}

/** The program a script's #! line runs, as a command's name is read: its interpreter, or the one env runs, env's words read by its own
 * row (an option's argument passed, `-S`'s text split as env splits it: `#!/usr/bin/env -S bash -e`, a NAME=value passed), '' where
 * env names none (it runs nothing of the script); null where the text has no #! line, or an empty one (a shell reads it). */
function interpreterOf(text) {
  const [interpreter, ...words] = (/^#!([^\n]*)/.exec(text)?.[1] ?? '').trim().split(/[ \t]+/);
  if (programOf(interpreter) !== 'env') return programOf(interpreter) || null;
  const { opts, files } = rowWordsOf(words.map((word) => ({ word, literal: true })), ENV);
  const said = [...opts.filter(({ name, arg }) => arg && optionIs(ENV, 'text', name)).map(({ arg }) => arg), ...files];
  return programOf(said.find((w) => !holdsEquals(w))?.word);
}

module.exports = { unitsOf, commandsRun, assignedBy, optionIs, rowWordsOf, outsOf, rowFiles, oldStyle, interpreterOf };
