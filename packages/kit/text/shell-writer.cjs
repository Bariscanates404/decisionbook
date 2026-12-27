// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: which command of a shell line may write a file its guard guards. A line passes only as its parts
// (text/shell-parts) would, each typed alone. The part that names the file, and every part it hands the folder, a variable or an unknown
// place to, must provably only read (text/shell-readers). A part beside it is a line of its own: it is free where nothing of the shell
// passes between the two (shell.json `apart`), it changes nothing the readers of the line run, and no word of it may still lead to the
// file: what the shell expands from nowhere, a text another program runs, a write over the guarded root or the home. Where that cannot be
// told it is held. A Windows shell's line is one part. Named limit: what a free part does typed alone (code that holds the path).
const { commandTokens, namedWords, assigned, movesFolder } = require('./shell-words.cjs');
const { calledAs, commandReads, commandLooks, commandPrints } = require('./shell-readers.cjs');
const { wordShows } = require('./shell-proofs.cjs');
const { computes, sumsText, holdsName } = require('./shell-values.cjs');
const { valuesOf } = require('./shell-given.cjs');
const { toNothing } = require('./shell-line.cjs');
const { shellParts } = require('./shell-parts.cjs');
const { EXPANDS, expandsFrom, spelledOf, opensAt, slashed } = require('./shell-reads.cjs');
const { writtenBy, isCodeOption } = require('./shell.cjs');
const { apart: APART, shells: SHELLS, redirects: REDIRECTS, reads: READERS, commands: COMMANDS,
  code: { rows: CODE_ROWS } } = require('./shell.json');
const { programOf, resolveFrom, nameOf } = require('../base/paths.cjs');

const SUM_OPENS = '(('; // a sum as a command of its own (`((x))`), whose names the tokenizer takes for commands
const FEEDS = ['<<', '<<-', '<<<'];
const TEXT_MARKS = [' ', '\t', '\n', '(', '>', '|', ';', '&', '<', '`']; // what a quoted word that is a program's text holds
const CODE_MARKS = [...TEXT_MARKS, '"', "'", '=', '+', '$', '{', '[', '*', '%']; // what inline code cannot act without (`-p .` hands none)
const ODD_NAME = ['=', '!', '^', ...EXPANDS]; // a command name that sets an array's entry, asks the history or expands

const holdsOne = (text, marks) => [...text].some((char) => marks.includes(char));
const handsCode = (words) => words.some((w, i) => isCodeOption(w.word)
  && [w, words[i + 1]].some((one) => one && holdsOne(one.word, CODE_MARKS)));
const quotedWhole = ({ raw, literal }) => literal && ['"', "'"].includes(raw[0]) && raw.at(-1) === raw[0]
  && !raw.slice(1, -1).includes(raw[0]);
const tilded = ({ raw }) => ['!', '~'].includes(raw[0]) && raw.length > 1 && raw[1] !== '/'; // its history, a folder it names (`~+`)

// whether an expanding word may come from anywhere, or be any dot folder: by its start, and by what follows its last `=`
const fromAnywhere = (raw, at) => [raw, raw.slice(raw.lastIndexOf('=') + 1)].flatMap((word) => expandsFrom(word, at).slice(0, 1))
  .some((start) => start === null || start.endsWith('/.'));
/** Whether a word of the command `name` may lead where its text does not show: handed by another command, expanded from anywhere, back
 * through a `..` or after a cd (`moved`), or a quoted text with something in it to expand, which the program may run. */
function leadsAstray(w, name, { at, moved }) {
  if (w.raw === undefined || tilded(w)) return true;
  const plain = spelledOf(w.raw, at.home);
  const expands = opensAt(plain);
  if (expands === plain.length) return false;
  if (quotedWhole(w)) return Object.hasOwn(SHELLS, name) || holdsOne(plain, TEXT_MARKS);
  return moved || plain.slice(expands).includes('..') || fromAnywhere(w.raw, at);
}

const setsProgram = ({ sets }) => sets.some((name) => APART.variables.names.includes(name)
  || APART.variables.starts.some((start) => name.startsWith(start)));
// whether a word of export hands every program behind it a variable no reader looks at (shell.json `exported`)
const isHarmless = (w) => APART.variables.exported.includes(w.word.split('=')[0]);
// whether a command that does not only read may still reach the file from a part of its own
const strays = (name, words, where) => APART.shell.includes(name) || APART.tree.includes(name)
  || (name === 'export' && !words.every(isHarmless))
  || (!Object.hasOwn(SHELLS, name) && handsCode(words)) || words.some((w) => leadsAstray(w, name, where) || turnsReader(w.word, where));

const finalName = (path) => path.split('/').filter(Boolean).at(-1) ?? '';
const liesOver = (folder, path) => `${folder}/`.startsWith(`${path}/`.replace('//', '/'));
/** Whether a placed write lands on the guarded root, the home or a folder over one, wherever the cds before it really led. */
function landsOver({ path, cd }, { at, moved }) {
  const guarded = [at.root, at.home].filter(Boolean).map((dir) => slashed(dir).toLowerCase());
  const host = slashed(resolveFrom(at.cwd, path)).toLowerCase();
  return guarded.some((dir) => liesOver(dir, host))
    || ((moved || cd.length > 0) && ['', '.', '..', ...guarded.flatMap((dir) => dir.split('/'))].includes(finalName(path).toLowerCase()));
}
// whether a name, or a glob or a brace it holds, may be that of a reader of the line
function mayBeReader(name, readers) {
  const start = name.slice(0, opensAt(name));
  const mayBe = (one) => name.includes(one) || (start !== '' && one.startsWith(start));
  return readers.includes(name) || (start.length < name.length && readers.some(mayBe));
}
/** Whether a path a command is given may change what a reader of the line runs: a program of its name (`~/bin/sort`), or, where the line
 * runs git, git's own settings, which may name one. */
function turnsReader(path, { moved, readers }) {
  const place = `/${path.slice(path.lastIndexOf('=') + 1)}/`.toLowerCase();
  return ((moved || path.includes('/')) && mayBeReader(nameOf(path), readers))
    || (readers.includes('git') && APART.gitFiles.some((file) => place.includes(`/${file}/`)));
}

const NO_COMMAND = { words: [], redirs: [] }; // what is held is no command of the line: a redirection, a variable
const asTyped = (name) => ({ word: name, raw: name, literal: true });

/** The first command that does not only read in a part that names the file, or comes after it; null: the part only reads. */
function writerHeld({ commands, read }, { values }, looks) {
  const command = commands.find((one) => !commandReads(one, values) && !looks(one.words));
  if (command) return command;
  return read.writes.length || setsProgram(read) ? NO_COMMAND : null;
}

// whether a command as typed may reach the file: a redirection's target, a name that expands, what it is fed, its words
function typedStrays(command, where, looks) {
  const { words, redirs } = command;
  const targets = redirs.filter(({ op, target }) => target && REDIRECTS.includes(op)).map(({ target }) => target);
  const mayRun = where.ahead ? computes : sumsText; // before a reader, what it may set counts too
  if (targets.some((w) => leadsAstray(w, '', where)) || mayRun(command, where.values)) return true;
  if (commandLooks(words) || commandReads(command, where.values) || looks(words)) return false;
  const [name, ...args] = namedWords(words, 'sh');
  return holdsOne(name.word, ODD_NAME) || redirs.some(({ op }) => FEEDS.includes(op))
    || strays(programOf(name.word), args, where);
}
/** The first command of a part beside the one that names the file that may still reach it: as typed, as read behind a wrapper
 * or in a command string, or by where it writes; null: the part is free. */
function writerBeside({ text, commands, read }, where, looks) {
  if (text.split(`$${SUM_OPENS}`).some((piece) => piece.includes(SUM_OPENS)) && holdsName(text, where.values.runs)) return NO_COMMAND;
  const typed = commands.find((one) => typedStrays(one, where, looks));
  if (typed) return typed;
  const inner = read.commands.map(({ name, words }) => ({ name, words: [asTyped(name), ...words], redirs: [] }))
    .find((one) => !commandLooks(one.words) && !commandReads(one, where.values) && strays(one.name, one.words.slice(1), where));
  if (inner) return inner;
  const over = read.writes.find((write) => landsOver(write, where) || turnsReader(write.path, where));
  if (over && !REDIRECTS.includes(over.by)) return { words: [asTyped(over.by)], redirs: [] };
  return over || (where.ahead && setsProgram(read)) ? NO_COMMAND : null; // a variable counts where a reader stands ahead
}

const cdsOf = ({ read }) => read.commands.filter(({ name }) => movesFolder(name, 'sh'));
const CD_OPTIONS = ['--', '-P', '-L'];
/** The folder a cd's words name for sure, as written, or null: home, the last folder, a stack's entry (`+1`), a word that expands (a glob
 * is one: `.[c]laude`), zsh's cd of two words. */
function cdTarget(words) {
  const [to, more] = words.filter((w) => !CD_OPTIONS.includes(w.word));
  const named = to !== undefined && more === undefined && to.literal && wordShows(to);
  return named && !['-', '+'].includes(to.word[0]) ? to.word : null;
}
/** Where a part's cds, behind a wrapper too, lead: `lost` (a place no text shows), or `moved` (not the folder the line starts in). */
function cdsLead(part, { cwd }) {
  const folders = cdsOf(part).map(({ name, words }) => (name === 'popd' ? null : cdTarget(words)));
  return { lost: folders.includes(null), moved: folders.some((dir) => dir !== null && resolveFrom(cwd, dir) !== resolveFrom(cwd, '.')) };
}
const changesShell = (part) => part.read.sets.length > 0 || cdsOf(part).length > 0;

/** Whether a heredoc or a here-string is the code `program` runs, as the reader takes it (text/shell codeRun): a program with no row
 * and no reader's, or one of shell.json `code` rows, that is handed no script and no other operand. */
const runsItsFeed = (program, args, redirs) => redirs.some(({ op }) => FEEDS.includes(op))
  && (CODE_ROWS.includes(program) || ![COMMANDS, READERS].some((rows) => Object.hasOwn(rows, program))) && args.every(({ word }) => word.startsWith('-'));

/** A held command as its caller says it: git by its subcommand, any other by its name; null: none. */
function commandHeld({ words, redirs }, apart) {
  const [name, ...args] = namedWords(words, 'sh');
  if (!name) return { command: null, apart, code: false };
  const { program } = calledAs(name, args);
  return { command: program.startsWith('git ') ? program : nameOf(name.word), apart,
    code: handsCode(words) || runsItsFeed(program, args, redirs) };
}

const untold = ({ unplaced, unread, unseen }, past) => unplaced || unread || unseen || past();
function readParts(line, read, { lang }, past) {
  const parts = lang === 'sh' ? shellParts(line) : [line];
  return parts.map((text) => ({ text, commands: commandTokens(text), read: parts.length === 1 ? read : writtenBy(text, past) }));
}

/** The programs the line's readers run, by their bare names (the shell's own words are none a file can stand in for). */
const OF_THE_SHELL = ['test', '[', 'echo', 'printf', 'pwd', 'true', 'command'];
const readersOn = (parts) => parts.flatMap(({ commands }) => commands.map(({ words }) => namedWords(words, 'sh')[0]))
  .filter((name) => name !== undefined).map((name) => calledAs(name, []).program)
  .filter((name) => !OF_THE_SHELL.includes(name) && (name === 'git' || Object.hasOwn(READERS, name)));

// whether a command whose output a variable keeps only reads, and writes no file by a redirection
const printsByRead = (command, values) => command.redirs.every((one) => !REDIRECTS.includes(one.op) || toNothing(one))
  && commandReads(command, values);

/** What of the shell `line` may write the file its guard guards, or null: nothing may. `read`: the line's own reading (writtenBy);
 * `names(text)`: whether a text names the file; `looks(words)`: a command its caller knows only looks, by its plain words (one with a
 * variable set before it does not); `at`: { home, cwd, root, lang }; `past`: the caller's time. -> { command: the one that is held, null
 * where it is none (a redirection, a script), `apart`: it stands in another part than the one that names the file, `code`: it is handed
 * code as text }. */
function writerOf(line, read, { names, looks, at, past }) {
  const plainLooks = (words) => !assigned(words, 'sh').length && looks(namedWords(words, 'sh').map((w) => w.word));
  const parts = readParts(line, read, at, past).map((part) => ({ ...part, naming: past() || names(part.text) }));
  let held = !parts.some(({ naming }) => naming); // a name no part holds alone: every part is held
  const readers = readersOn(parts);
  const valuesIn = valuesOf(parts.map(({ commands }) => commands), { isRead: printsByRead, isKnown: commandPrints });
  const last = parts.findLastIndex(({ naming }) => naming);
  let moved = false;
  for (const [i, part] of parts.entries()) {
    const led = cdsLead(part, at);
    moved = moved || led.moved;
    const reader = held || part.naming || led.lost;
    const where = { at, readers, values: valuesIn(part.commands), moved, ahead: i < last };
    const writer = reader ? writerHeld(part, where, plainLooks) : writerBeside(part, where, plainLooks);
    if (writer) return commandHeld(writer, !reader);
    held = held || (reader && changesShell(part)); // what it leaves to the parts after it: the folder, a variable
  }
  return untold(read, past) ? commandHeld(NO_COMMAND, false) : null;
}

module.exports = { writerOf };
