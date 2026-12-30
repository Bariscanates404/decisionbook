// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: the code a command of a line is handed (`c`, its reading: text/shell), inline or by a heredoc: read by
// text/shell-code, its writes named and what no one can value unplaced. A PowerShell expression is read as code too.
const { runsTick } = require('./shell-blocks.cjs');
const { codeWrites } = require('./shell-code.cjs');
const { markUnplaced, cutShort, written } = require('./shell-found.cjs');
const { scriptRan, toNothing } = require('./shell-line.cjs');
const { spelled } = require('./shell-words.cjs');
const { WRITES_BY } = require('./shell-scripts.cjs');
const { optionIs } = require('./shell-rows.cjs');
const TABLE = require('./shell.json');

const { words: WORDS, letters: LETTERS, glued: GLUED } = TABLE.code.option;
const PIPES = ['|', '|&'];
const ASKS = ['--version', '-v', '-V', '--help', '-h']; // options that only answer
const SCRIPT_TEXTS = ['-e', '--expression']; // of awk's and sed's script options, those whose argument is the script; `-f` names a file
const isLetter = (char) => char.toLowerCase() >= 'a' && char.toLowerCase() <= 'z';
/** An option that hands a program code (`-c`, `-lane`, `--eval`), `code` where the text is glued to it (`-e'...'`, `--eval=...`); null:
 * none. */
function codeOption(word) {
  if (WORDS.includes(word)) return {};
  if (word.startsWith(GLUED)) return word === GLUED ? null : { code: word.slice(GLUED.length) };
  const letters = [...word.slice(1)];
  if (word[0] !== '-' || !letters.length) return null;
  if (letters.every(isLetter) && LETTERS.includes(letters.at(-1))) return {};
  const at = letters.findIndex((char) => LETTERS.includes(char) || !isLetter(char));
  return at !== -1 && LETTERS.includes(letters[at]) ? { code: word.slice(at + 2) } : null;
}
const isCodeOption = (word) => codeOption(word) !== null;

/** The text a command `c` runs: what is glued to its option (`optionOf(word)`: { code? } or null) or stands behind it, else what it is
 * fed. */
function runText(c, optionOf, inputs) {
  const at = c.args.findIndex((w) => optionOf(w.word) !== null);
  if (at === -1) return inputs[0] ?? null;
  const { code } = optionOf(c.args[at].word);
  return code === undefined ? c.args[at + 1] ?? null : { ...c.args[at], word: code };
}

const isNoOption = (w) => !w.word.startsWith('-');
const isItsInput = (w) => w.word === '-' || isCodeOption(w.word);
// whether what a command is handed may be code: a program no row describes (or one of `code.rows`), and no operand of it names what it
// runs (`python3 x.py`, `gh pr create -F -`), for then the rest is that one's input
function mayRunCode({ name, args = [] }) {
  const hasRow = [TABLE.commands, TABLE.reads].some((rows) => Object.hasOwn(rows, name)) && !TABLE.code.rows.includes(name);
  const isScripted = args.some(isNoOption) && (isNoOption(args[0]) || !args.some(isItsInput));
  return !hasRow && !isScripted && !TABLE.code.filters.includes(name);
}
function codeIn(c, text, words = []) {
  const { paths, unplaced, unread } = codeWrites(text, c.at.past, words);
  paths.forEach((path) => written(c, { word: path, literal: true, code: true })); // `code`: a program's code writes it, no word of the line
  const isElsewhere = TABLE.code.elsewhere.some((way) => text.includes(way)) || (!TABLE.code.ticks.includes(c.name) && runsTick(text));
  if (unread) cutShort(c.found);
  else if (unplaced || (isElsewhere && mayRunCode(c))) markUnplaced(c.found, 'shell-code-path', c.name);
}

const isPipedText = (c, text) => !text && PIPES.includes(c.at.beside.before); // what it runs comes by a pipe
// whether a program with no row that says otherwise is given its code by a pipe or a file, no text of the line: no one reads it here. A
// PowerShell name with a `-` is a cmdlet, which is handed objects (Invoke-Expression, which runs them, has a row); /dev/null holds none.
function isFedCode(c) {
  if (c.at.lang === 'powershell' && c.name.includes('-')) return false;
  const isFed = isPipedText(c) || c.ins.some((r, i) => c.fed[i].file && !toNothing(r)); // each counts: zsh hands on all of them
  return isFed && mayRunCode(c) && !c.args.some((w) => isCodeOption(w.word) || ASKS.includes(w.word));
}
/** What the script handed to awk or sed (`row`'s command) writes itself: each of its script options' text, else its first operand. */
function scriptWrites(c, row, { opts, files }) {
  if (!Object.hasOwn(WRITES_BY, c.name)) return;
  const given = opts.filter(({ name, arg }) => arg && SCRIPT_TEXTS.includes(name)).map(({ arg }) => arg);
  const isInFile = opts.some(({ name }) => optionIs(row, 'script', name) && !SCRIPT_TEXTS.includes(name));
  (given.length || isInFile ? given : files.slice(0, 1)).map((w) => WRITES_BY[c.name](w.word)).forEach(({ paths, isUnplaced }) => {
    paths.forEach((path) => written(c, { word: path, literal: true, code: true }));
    if (isUnplaced) markUnplaced(c.found, 'shell-code-path', c.name);
  });
}

// An expanded word is not read (grep -e "$x" is no code; an interpreter's is, and unplaced), so it sets nothing. A program with no row may
// run its first operand as a script of its own (`python3 x.py`; a reader whose row `expands` does not): not read, but unplaced where the
// line wrote it from a heredoc.
const isRunner = ({ name, args }) => !Object.hasOwn(TABLE.commands, name) && !TABLE.reads[name]?.expands
  && !args.some((w) => isCodeOption(w.word));
function codeRun(c) {
  const script = isRunner(c) && c.args.find((w) => !w.word.startsWith('-'));
  if (script?.literal) scriptRan(c.at.line, { cd: c.at.cd, firm: c.at.firm, path: script.word, kind: 'program', by: c.name });
  if (isFedCode(c)) markUnplaced(c.found, 'shell-code-path', c.name);
  const text = runText(c, codeOption, c.wrote ? [] : c.inputs);
  if (text?.literal) codeIn(c, text.word, c.args.includes(text) ? c.args.slice(c.args.indexOf(text) + 1) : []);
  else if (text) expandedCode(c, text);
}
const expandedCode = (c, text) => mayRunCode(c) && markUnplaced(c.found, 'shell-word-expands', spelled(text));

module.exports = { isCodeOption, runText, codeIn, codeRun, scriptWrites, isPipedText };
