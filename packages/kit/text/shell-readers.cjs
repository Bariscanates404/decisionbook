// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: whether one command of a sh line provably only reads, by its row in shell.json `reads`: a list of what is
// accepted, never of what is refused. A program with no row may write (ed, sponge, a script, git push's --receive-pack), as may one with a
// row given an option, an operand or a word its row does not hold: neither is ever taken as a read.
const { namedWords, assigned, movesFolder, spelled } = require('./shell-words.cjs');
const { unitsOf, optionIs } = require('./shell-rows.cjs');
const { EXPANDS } = require('./shell-reads.cjs');
const { wordShows, wordBraced, quotedOne, testReads, PROVES } = require('./shell-proofs.cjs');
const { computes, inName } = require('./shell-values.cjs');
const { valuesOf } = require('./shell-given.cjs');
const TABLE = require('./shell.json');
const { programOf, nameOf, dirOf } = require('../base/paths.cjs');
const { isDigits } = require('../base/text.cjs');

const GLOBAL = { '-C': 2, '--no-pager': 1 }; // git's own options before its subcommand that a look is given, with the words each takes
const BLOCK_ENDS = ['done', 'fi', '}'];

const LISTS = ['only', 'valued', 'glued'];
// a row with its lists joined with those of the row it is `like`
function joinedRow({ like, ...own }) {
  const other = like ? joinedRow(TABLE.reads[like]) : {};
  return { ...other, ...own, ...Object.fromEntries(LISTS.map((list) => [list, [...(other[list] ?? []), ...(own[list] ?? [])]])) };
}
const ROWS = new Map(Object.entries(TABLE.reads).filter(([program]) => program !== '$comment')
  .map(([program, row]) => [program, joinedRow(row)]));

/** A command's name in the table and its words after it: git's name holds its subcommand (`git grep`), and `before` the words of its own
 * options; a name that ends in a digit of its own (md5) is taken whole, any other digit at the end is a version (python3). */
function calledAs(name, args) {
  const whole = nameOf(name.word);
  const program = ROWS.has(whole) ? whole : programOf(name.word);
  if (program !== 'git') return { program, args, before: [] };
  let at = 0;
  while (Object.hasOwn(GLOBAL, args[at]?.word)) at += GLOBAL[args[at].word];
  return { program: ['git', ...args.slice(at, at + 1).map((w) => w.word)].join(' '), args: args.slice(at + 1), before: args.slice(0, at) };
}

const looksLikeOption = (w) => w.word.length > 1 && w.word.startsWith('-');
// an option's name written out, whatever its quoted argument holds (`--since="$DAY"`): it stays one word, and that option
function namedOption(raw) {
  const [name, ...rest] = raw.split('=');
  return name.startsWith('--') && rest.length > 0 && quotedOne(rest.join('='));
}
// a word that looks like an option is one where the program's version takes the argument in the option's own word alone
const isArgument = (row, w) => w !== undefined && row.accepts(w) && (!looksLikeOption(w) || isDigits(w.word[1]));

const isListed = (row, name) => optionIs(row, 'only', name) || (row.digits === true && isDigits(name.slice(1)));
/** An option word by its row, `next` the word after it -> { given: [[option, its argument]], words: how many it takes }, or null: one it
 * holds is not accepted, or is given no argument that is surely one. */
function optionTaken(row, w, next) {
  if (!row.accepts(w) && !namedOption(spelled(w))) return null;
  const units = unitsOf(w.word, row);
  const at = units.findIndex(([name]) => !isListed(row, name));
  if (at === -1) return { given: [], words: 1 };
  const [name, rest] = units[at];
  const valued = optionIs(row, 'valued', name);
  if (!valued && !optionIs(row, 'glued', name)) return null;
  if (!valued || rest !== undefined) return { given: [[name, rest]], words: 1 };
  return isArgument(row, next) ? { given: [[name, next.word]], words: 2 } : null;
}

/** The words before a `--` read by their row -> { given: its options' arguments, files: its operands }, or null: an option is not
 * accepted, or stands where one manual's program takes it as a file (`leads`); a row of `texts` has none behind its first operand. */
function optionsRead(row, words) {
  const read = { given: [], files: [] };
  for (let i = 0; i < words.length; i += 1) {
    const begun = read.files.length > 0;
    if (looksLikeOption(words[i]) && !(begun && row.texts)) {
      const taken = begun && row.leads ? null : optionTaken(row, words[i], words[i + 1]);
      if (taken === null) return null;
      read.given.push(...taken.given);
      i += taken.words - 1;
    } else read.files.push({ w: words[i], ended: false });
  }
  return read;
}
/** A command's words, read by its row as optionsRead, those past a `--` operands (`ended`); null too where a `--` stands behind the one
 * file a program reads (`operands`): on macOS it is the file it writes. */
function wordsRead(row, args) {
  const ends = row.expression ? -1 : args.findIndex((w) => w.word === '--');
  if (ends === -1) return optionsRead(row, args.filter((w) => w.word !== '--'));
  const read = optionsRead(row, args.slice(0, ends));
  if (read === null || (row.operands !== undefined && read.files.length)) return null;
  return { ...read, files: [...read.files, ...args.slice(ends + 1).map((w) => ({ w, ended: true }))] };
}

// an operand as the program is given it: the row accepts it; else, where any number is read, it begins as no option, or stands past `--`
const beginsPlain = (w) => w.literal && !EXPANDS.includes(w.raw[0]);
const isOperand = (row) => ({ w, ended }, i) => row.accepts(w) || (row.texts === true && i > 0)
  || (row.operands === undefined && (ended || beginsPlain(w)));

function scriptsProved(row, { given, files: [first, ...rest] }) {
  const scripts = given.filter(([name]) => optionIs(row, 'script', name)).map(([, text]) => text);
  if (scripts.length) return scripts.every((script) => PROVES[row.check](script));
  return first !== undefined && first.w.literal && wordShows(first.w) && PROVES[row.check](first.w.word, rest.map(({ w }) => w));
}
function readsByList(row, args) {
  const read = wordsRead(row, args);
  return read !== null && read.files.length <= (row.operands ?? Infinity) && read.files.every(isOperand(row))
    && (!row.check || scriptsProved(row, read));
}
function readsByRow(row, args, values) {
  if (row.any) return true;
  if (row.first) return row.first.includes(args[0]?.word);
  return row.check === 'test' ? testReads(args, values) : readsByList(row, args);
}
const takesGlob = (w) => wordShows(w) || !wordBraced(w); // any word but one a brace makes more of
/** Whether a reader that takes an expanding word (its row `expands`) reads whatever the variables among its words `args`
 * become by the line (`values`, text/shell-given): each reading of a word is judged with the first of every other, for no word it is given
 * is ever passed over. */
function readsAsGiven(row, args, values) {
  const isWritten = (w) => w.literal && !spelled(w).includes('$'); // `$=x` is a variable in zsh, and none to the tokenizer
  const readings = args.map((w) => (isWritten(w) ? [[w]] : values.becomes(w)));
  // where the options end is written out, never a variable's to say
  const isTold = (read, i) => read !== null && (isWritten(args[i]) || !read.flat().some(({ word }) => word === '--'));
  if (!readings.every(isTold)) return false;
  const first = readings.map(([words]) => words);
  return readings.every((read, i) => read.every((words) => readsByRow(row, first.with(i, words).flat(), values)));
}

// named bare or in a system folder: a program of another folder is another program of that name
const trusted = (name) => !name.word.includes('/') || TABLE.apart.readersIn.includes(dirOf(name.word));
// a move of the folder, a loop's head or a block's end: what stands inside is a command of its own
const headsOnly = (name) => (movesFolder(programOf(name.word), 'sh') && !TABLE.apart.shell.includes(programOf(name.word))) || name.raw === 'for' || BLOCK_ENDS.includes(name.raw);

/** Whether a command (its tokens `words`, text/shell-words) is, by its name and no variable set before it, one `accepts(called)` knows:
 * only assignments, a cd, a loop's head and a block's end are too. */
function commandIs(words, accepts) {
  const [name, ...rest] = namedWords(words, 'sh');
  if (name === undefined) return !words.some(({ isArray }) => isArray); // an array may be zsh's `path`
  return trusted(name) && (headsOnly(name) || (!assigned(words, 'sh').length && accepts(calledAs(name, rest))));
}
const takesExpanding = (program) => ROWS.get(program)?.expands === true;
/** Whether a command is, by its name alone, one that changes nothing beside it: one whose row takes a word that expands. */
const commandLooks = (words) => commandIs(words, ({ program }) => takesExpanding(program));
const printsPlain = ({ options, marks }) => ({ word, literal }) => literal && (word.startsWith('-') ? options.includes(word)
  : [...word].every((char) => inName(char) || marks.includes(char)));
/** Whether what a command prints is taken as a plain value: of such a program, or by its words (shell.json `prints`). */
const commandPrints = ({ words }) => commandLooks(words) || commandIs(words, ({ program, args }) => Object.hasOwn(TABLE.prints, program)
  && args.every(printsPlain(TABLE.prints[program])));
const NO_VALUES = valuesOf([], { isRead: () => false, isKnown: commandPrints })([]);

const BRACES = ['{', '}']; // zsh ends or opens a block at one, wherever it stands: `{ cat x } always { rm x }`
/** Whether a command ({ words, redirs }, text/shell-words) provably only reads, as its row accepts it: one whose row `expands` takes
 * a word that expands (readsAsGiven), any other only one whose text shows. `values`: what the variables of its line show
 * (text/shell-values). What its redirections write is the line reader's to say. */
function commandReads(command, values = NO_VALUES) {
  if (computes(command, values) || namedWords(command.words, 'sh').slice(1).some((w) => BRACES.includes(w.raw))) return false;
  return commandIs(command.words, ({ program, args, before }) => {
    if (!ROWS.has(program)) return false;
    const row = ROWS.get(program);
    const isGiven = takesExpanding(program) && row.only.length > 0;
    const isOne = (w) => !wordBraced(w) && Boolean(values.becomes(w)?.every((words) => words.length === 1));
    if (!before.every((w) => wordShows(w) || quotedOne(spelled(w)) || (isGiven && isOne(w)))) return false;
    return isGiven ? readsAsGiven({ ...row, accepts: takesGlob }, args, values) : readsByRow({ ...row, accepts: wordShows }, args, values);
  });
}

module.exports = { calledAs, commandReads, commandLooks, commandPrints };
