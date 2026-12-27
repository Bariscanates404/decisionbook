// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: what is proved of the words of a sh command, by their text alone: that one is one word whose text shows, and
// that a script handed to sed, awk, printf or test does no more than print or compare.
const { spelled } = require('./shell-words.cjs');
const { EXPANDS } = require('./shell-reads.cjs');
const { COUNTS, holdsName } = require('./shell-values.cjs');

const AWK_WRITES = ['>', '|', '(', '@']; // without one of these an awk program writes no file, runs no command and loads nothing
const PRINT_MARKS = '0123456789,$;!~+ \npdq='; // a sed script outside its patterns: line numbers and the commands that only print
const FORMAT_MARKS = '0123456789.*#+- \'lhLjzt'; // what may stand between a printf format's % and the letter of what it does
const PERCENT = '%'.codePointAt(0);
const TEXT_MARKS = 'sbcq%'; // the letters of a printf format that print a text; any other computes its argument in zsh
const COMPARES = ['=', '==', '!=', '-nt', '-ot', '-ef']; // test's words between two texts

// where the quoted text that begins at `from` ends
function quoteEnd(raw, from) {
  let i = from + 1;
  while (i < raw.length && raw[i] !== raw[from]) i += raw[from] === '"' && raw[i] === '\\' ? 2 : 1;
  return i;
}
/** What of a word as written stands outside its quotes: where a glob or a brace still expands. */
function unquoted(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === '\\') i += 1;
    else if (['"', "'"].includes(raw[i])) i = quoteEnd(raw, i);
    else out += raw[i];
  }
  return out;
}
/** Whether a word as written is one double-quoted text: whatever it holds, it stays one word. */
const quotedOne = (raw) => raw[0] === '"' && raw.length > 1 && quoteEnd(raw, 0) === raw.length - 1;

const PLACES = ['~/', '$HOME/', '${HOME}/', '$PWD/', '${PWD}/']; // where a word begins as a path no option looks like
/** What of a word as written may still expand past the place it begins at, nothing where it is quoted whole; null: it begins at none. */
function pastPlace(raw) {
  if (quotedOne(raw)) return PLACES.some((one) => raw.startsWith(one, 1)) ? '' : null;
  const place = PLACES.find((one) => raw.startsWith(one));
  return place ? raw.slice(place.length) : null;
}
/** Whether a word is one word whose text shows: nothing of it expands but the person's home or the folder it begins with. */
function wordShows(w) {
  const text = w.literal ? spelled(w) : pastPlace(spelled(w));
  return text !== null && !EXPANDS.some((mark) => unquoted(text).includes(mark));
}

/** Whether a word holds a brace that makes more words of it: what each begins with, its text shows. */
const wordBraced = (w) => unquoted(spelled(w)).split('${').join('').includes('{');

// where the pattern that begins at `from` ends in a sed script; the script's end where it is left open or holds a line break
function patternEnd(script, from) {
  let i = from + 1;
  while (i < script.length && !['/', '\n'].includes(script[i])) i += script[i] === '\\' ? 2 : 1;
  return script[i] === '/' ? i : script.length;
}
function printsOnly(script) {
  let i = 0;
  while (i < script.length && (script[i] === '/' || PRINT_MARKS.includes(script[i]))) {
    i = (script[i] === '/' ? patternEnd(script, i) : i) + 1;
  }
  return script !== '' && i === script.length;
}
const isWrittenNumber = (w) => [...w.word].every((char) => '0123456789.-'.includes(char));
const letterOf = (piece) => [...piece].find((char) => !FORMAT_MARKS.includes(char));
// zsh reads `\u0025` in a format as a percent sign
const escapesPercent = (format) => [['\\u', 4], ['\\U', 8]].some(([mark, digits]) => format.split(mark).slice(1)
  .some((behind) => parseInt(behind.slice(0, digits), 16) === PERCENT));
// a number's argument is a sum in zsh: it is written out, as is every other argument, for a width may be one (`*`); %n sets a variable
function formatsOnly(format, args) {
  if (escapesPercent(format)) return false;
  const letters = format.split('%%').join('').split('%').slice(1).map((piece) => ({ letter: letterOf(piece), piece }));
  if (letters.every(({ letter, piece }) => TEXT_MARKS.includes(letter ?? 'n') && !piece.split(letter)[0].includes('*'))) return true;
  return args.every(isWrittenNumber) && letters.every(({ letter }) => (letter ?? 'n') !== 'n');
}
/** By a row's `check`: whether the script it is given, whole, only prints (shell.json `reads`); `args`: the words behind it. */
const PROVES = {
  sed: printsOnly,
  awk: (program) => program !== '' && !AWK_WRITES.some((mark) => program.includes(mark)),
  printf: formatsOnly,
};

// whether the words of one test are one, whatever a variable among them holds: a word, `-f x`, `x = y`
const TESTS = {
  1: ([value]) => value.literal || quotedOne(spelled(value)),
  2: ([sign]) => sign.literal && sign.word.startsWith('-'),
  3: ([, sign]) => sign.literal && [...COMPARES, ...COUNTS].includes(sign.word),
};
/** The same of several, each behind a `!` or not, joined by `-a` or `-o`. */
function comparesWords(words) {
  const joint = words.findIndex((w) => w.literal && ['-a', '-o'].includes(w.word));
  if (joint > 0) return comparesWords(words.slice(0, joint)) && comparesWords(words.slice(joint + 1));
  const test = words[0]?.raw === '!' ? words.slice(1) : words;
  return Object.hasOwn(TESTS, test.length) && TESTS[test.length](test);
}
/** Whether test's words only compare: bash runs a command that stands in a subscript (`-v 'a[$(x)]'`), so a word written out has none; a
 * word that expands stands where a test takes any value, and a number is of no variable that shows more (`values.runs`). */
function testReads(args, { runs }) {
  const words = args.at(-1)?.word === ']' ? args.slice(0, -1) : args;
  const formed = comparesWords(words);
  const counts = words.some((w) => w.literal && COUNTS.includes(w.word));
  return words.every((w) => {
    if (w.literal) return w.word !== '-v' && !w.word.includes('[');
    const quoted = quotedOne(spelled(w));
    if ((counts || !quoted) && holdsName(spelled(w), runs)) return false;
    return formed;
  });
}

module.exports = { wordShows, wordBraced, quotedOne, testReads, PROVES };
