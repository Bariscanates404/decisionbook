// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: what a guard of a file asks of a shell line. Whether the line only reads, by shell.json's one list of
// programs that do (`readsOnly`): a program the list does not hold may write (ed, sponge, awk -i, a script, git push's --receive-pack),
// so an unknown program is never taken as one that writes nothing. And where a word the shell expands (a glob, a brace, a bracket, a
// variable) may lead: the path its literal start names, which every path it may expand to begins with.
const { namedWords, assigned, movesFolder, readWords } = require('./shell-words.cjs');
const TABLE = require('./shell.json');
const { programOf, resolveFrom } = require('../base/paths.cjs');

const HOME_SPELLINGS = ['${HOME%/}', '${HOME}', '$HOME', '~']; // the longest first, so `${HOME}` is not read as `$HOME` and `{}`
const QUOTES = ['"', "'", '\\'];
const EXPANDS = ['*', '?', '[', '{', '$', '`']; // where a word's text stops being the path the shell opens

/** Whether a command, as readWords gives it, only reads by its name: only assignments, a move of the folder (cd), or a program on the
 * list with no variable set before it (one may make it run another: GIT_EXTERNAL_DIFF, LESSOPEN, GIT_CONFIG_*); git by its subcommand
 * (past `-C <folder>` or `--no-pager`). What its options and redirections write is the line reader's to say (lineReadsOnly). */
function readsOnly({ words }) {
  const [name, ...rest] = namedWords(words, 'sh').map((one) => one.word);
  const program = name === undefined ? null : programOf(name);
  const sub = rest[0] === '-C' ? rest[2] : rest.find((one) => !one.startsWith('-'));
  return name === undefined || movesFolder(program, 'sh')
    || (!assigned(words, 'sh').length && TABLE.readsOnly.includes(program === 'git' ? `git ${sub}` : program));
}

/** Whether a shell `line` only reads: its reader (`read`, writtenBy's answer) places no write (a redirection, an output option) and meets
 * none it cannot place (git -c), and every command of it, one it runs first ($( ), <( )) too, only reads by its name. */
const lineReadsOnly = (line, read) => !read.writes.length && !read.unplaced && readWords(line).every(readsOnly);

/** A text as a shell opens it: the home's spellings expanded (`home` null: none is known), quotes and backslashes dropped, `//` and
 * `/./` collapsed. */
function spelledOf(text, home) {
  const unquoted = QUOTES.reduce((line, mark) => line.split(mark).join(''), String(text));
  let plain = home === null ? unquoted : HOME_SPELLINGS.reduce((line, spelling) => line.split(spelling).join(home), unquoted);
  while (plain.includes('//') || plain.includes('/./')) plain = plain.split('//').join('/').split('/./').join('/');
  return plain;
}

/** Where a `word` the shell expands may lead: its literal start read from `cwd` (absolute); null for a word that does not expand, or
 * whose literal start is nothing or only `cwd` (`$MSG`, `*.js`): such a word would lead everywhere, and a guard asks of no such word. */
function expandsFrom(word, { home, cwd }) {
  const spelled = spelledOf(word, home);
  const at = Math.min(...EXPANDS.map((char) => spelled.indexOf(char)).filter((index) => index !== -1));
  if (!Number.isFinite(at) || at === 0) return null;
  const start = spelled.slice(0, at);
  const from = resolveFrom(cwd, start);
  return from.toLowerCase() === cwd.toLowerCase() ? null : `${from}${start.endsWith('/') ? '/' : ''}`;
}

/** Whether a word or a redirection's target of the shell `line` may expand to `path` (absolute, case folded) or into it (expandsFrom). */
const expandsTo = (line, path, at) => readWords(line).some((one) => [...one.words, ...one.redirs]
  .map((word) => expandsFrom(word.word ?? '', at)?.toLowerCase()).some((from) => from && (path.startsWith(from) || from.startsWith(`${path}/`))));

module.exports = { lineReadsOnly, spelledOf, expandsFrom, expandsTo };
