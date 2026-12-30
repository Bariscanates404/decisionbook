// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: the files the script handed to awk or sed writes by a command of its own (`print > "f"`, `w f`, `s/a/b/w f`),
// and whether it runs a program or writes where its text does not show (`isUnplaced`). A script this reader does not follow to its end may
// do either. -> { paths, isUnplaced }

const BLANKS = [' ', '\t'];
const pastBlanks = (text, from) => {
  let i = from;
  while (BLANKS.includes(text[i])) i += 1;
  return i;
};
// where what began at `from` ends: at the first `char` no backslash escapes, or at the text's end
function endAt(text, from, char) {
  let i = from;
  while (i < text.length && text[i] !== char) i += text[i] === '\\' ? 2 : 1;
  return Math.min(i, text.length);
}

const AWK_ENDS = ['{', '}', ';', '\n']; // what begins a statement behind it
const PRINTS = ['print', 'printf'];
const isFigure = (char) => char >= '0' && char <= '9';
const isNameSign = (char = '') => char === '_' || char.toLowerCase() !== char.toUpperCase() || (char !== '' && isFigure(char));
const wordAt = (text, i) => {
  let end = i;
  while (isNameSign(text[end])) end += 1;
  return text.slice(i, end);
};
const VALUE_ENDS = [')', ']', '$']; // behind a value a `/` divides; anywhere else it opens a pattern
const RUNS = ['system', 'getline'];
// what may stand at a place of an awk program, the first that holds, and the place behind it. `at`: { isPrint, depth, last } the statement
// is a print's, how deep in parentheses, the sign before (blanks aside)
const AWK_STEPS = [
  [(text, i) => text[i] === '#', (text, i) => endAt(text, i, '\n')],
  [(text, i, at) => text[i] === '"' || (text[i] === '/' && !isNameSign(at.last) && !VALUE_ENDS.includes(at.last)), (text, i) => endAt(text, i + 1, text[i]) + 1],
  [(text, i) => isNameSign(text[i]), (text, i, at, found) => {
    const word = wordAt(text, i);
    at.isPrint ||= PRINTS.includes(word);
    found.isUnplaced ||= RUNS.includes(word);
    return i + word.length;
  }],
  [(text, i) => text.startsWith('||', i), (text, i) => i + '||'.length],
  [(text, i) => text[i] === '|', (text, i, at, found) => unplacedAt(found, i)],
  [(text, i, at) => text[i] === '>' && at.isPrint && at.depth === 0, (text, i, at, found) => targetAt(found, text, i)],
  [() => true, (text, i, at) => {
    if (AWK_ENDS.includes(text[i])) Object.assign(at, { isPrint: false, depth: 0 });
    at.depth += Number(text[i] === '(') - Number(text[i] === ')');
    return i + 1;
  }],
];
/** awk's: a string behind a print's `>` is the file; any other target, a pipe and system() are not placed. */
function awkWrites(text) {
  const found = { paths: [], isUnplaced: false };
  const at = { isPrint: false, depth: 0, last: '' };
  for (let i = 0; i < text.length;) {
    const char = text[i];
    i = AWK_STEPS.find(([isHere]) => isHere(text, i, at))[1](text, i, at, found);
    if (!BLANKS.includes(char)) at.last = char;
  }
  return found;
}
const unplacedAt = (found, i) => {
  found.isUnplaced = true;
  return i + 1;
};
// the target of a print's `>` or `>>`: a string alone up to the statement's end
function targetAt(found, text, i) {
  const from = pastBlanks(text, i + (text[i + 1] === '>' ? 2 : 1));
  const end = text[from] === '"' ? endAt(text, from + 1, '"') : -1;
  const behind = pastBlanks(text, end + 1);
  if (end === -1 || (behind < text.length && ![...AWK_ENDS, '#'].includes(text[behind]))) return unplacedAt(found, i);
  found.paths.push(text.slice(from + 1, end));
  return end + 1;
}

const SED_ENDS = [';', '\n', '}'];
const TEXTS = ['a', 'i', 'c', 'r', 'R', ':', 'b', 't', 'T']; // what stands behind them, to the line's end, is a text, a file read or a label
const ADDRESS = [...'0123456789$,+~! \t'];
/** sed's: `w` and `s///w` name the file to the line's end; GNU's `e` runs a command. */
function sedWrites(text) {
  const found = { paths: [], isUnplaced: false };
  for (let i = 0; i < text.length;) i = sedCommand(found, text, sedAddress(text, i));
  return found;
}
function sedAddress(text, from) {
  let i = from;
  for (;;) {
    if (text[i] === '/') i = endAt(text, i + 1, '/') + 1;
    else if (text[i] === '\\') i = endAt(text, i + 2, text[i + 1]) + 1;
    else if (ADDRESS.includes(text[i]) || [...SED_ENDS, '{'].includes(text[i]) || (text[i] === 'I' && text[i - 1] === '/')) i += 1;
    else return i;
  }
}
const breakAt = (text, from) => {
  const end = text.indexOf('\n', from);
  return end === -1 ? text.length : end;
};
function fileTaken(found, text, from) {
  const end = breakAt(text, from);
  const name = text.slice(from, end).trim();
  if (name === '') found.isUnplaced = true;
  else found.paths.push(name);
  return end;
}
function sedCommand(found, text, i) {
  const char = text[i];
  if (['w', 'W'].includes(char)) return fileTaken(found, text, i + 1);
  if (['s', 'y'].includes(char)) return sedFlags(found, text, endAt(text, endAt(text, i + 2, text[i + 1]) + 1, text[i + 1]) + 1);
  if (char === 'e') found.isUnplaced = true;
  if (!TEXTS.includes(char)) return i + 1;
  let end = breakAt(text, i + 1);
  while (text[end - 1] === '\\' && end < text.length) end = breakAt(text, end + 1); // a text goes on behind an escaped line break
  return end;
}
function sedFlags(found, text, from) {
  let i = from;
  for (; i < text.length && !SED_ENDS.includes(text[i]); i += 1) {
    if (text[i] === 'w') return fileTaken(found, text, i + 1);
    if (text[i] === 'e') found.isUnplaced = true;
  }
  return i;
}

module.exports = { WRITES_BY: { awk: awkWrites, gawk: awkWrites, sed: sedWrites } };
