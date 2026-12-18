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

const HOME_SPELLINGS = { sh: ['${HOME%/}', '${HOME}', '$HOME', '~'], // the longest first, so `${HOME}` is not read as `$HOME` and `{}`
  powershell: ['${env:USERPROFILE}', '$env:USERPROFILE', '${env:HOME}', '$env:HOME', '${HOME}', '$HOME', '~'] };
const QUOTES = { sh: ['"', "'", '\\'], powershell: ['"', "'", '`'] }; // each shell's quotes and its escape
const EXPANDS = ['*', '?', '[', '{', '$', '`']; // where a word's text stops being the path the shell opens
const SPANS = ['**', '$', '`']; // what may stand for several folders
const WILD_DOT = ['.', '*', '?', '[']; // how a name that may begin with a dot begins where a wildcard matches a leading dot
const MAY_DOT = { sh: ['.'], powershell: WILD_DOT }; // by the shell: sh's globs match none
const DOT_OPTIONS = ['dotglob', 'globdots']; // bash's and zsh's option that lets a glob match a leading dot (zsh: any case, with `_`)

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
 * none it cannot place (git -c), and every command of it, one it runs first ($( ), <( )) too, only reads by its name, or (`looks`) is one
 * its caller knows reads only, by its plain words, with no variable set before it. */
const looksBy = (looks) => ({ words }) => !assigned(words, 'sh').length && looks(namedWords(words, 'sh').map((one) => one.word));
const lineReadsOnly = (line, read, looks = () => false) => !read.writes.length && !read.unplaced && readWords(line)
  .every((command) => readsOnly(command) || looksBy(looks)(command));

/** A text as its shell `lang` opens it: a Windows shell's `\` a folder's `/`, the shell's quotes and escape dropped, its spellings of the
 * home expanded (`home` null: none is known), `//` and `/./` collapsed. */
function spelledOf(text, home, lang = 'sh') {
  const unquoted = QUOTES[lang].reduce((line, mark) => line.split(mark).join(''), lang === 'sh' ? String(text) : slashed(String(text)));
  let plain = home === null ? unquoted : HOME_SPELLINGS[lang].reduce((line, spelling) => line.split(spelling).join(home), unquoted);
  while (plain.includes('//') || plain.includes('/./')) plain = plain.split('//').join('/').split('/./').join('/');
  return plain;
}

const opensAt = (text) => Math.min(...EXPANDS.map((char) => text.indexOf(char)).filter((index) => index !== -1), text.length);
const slashed = (dir) => dir.split('\\').join('/');
/** How many folders of `way` the names so far may be (`met`: each count), once `name` is read too: one that expands may be the next folder
 * where its literal beginning begins that folder's name, and the marks of SPANS several folders, or none. */
function metBy(name, met, way) {
  const head = name.slice(0, opensAt(name)).toLowerCase();
  const next = met.filter((n) => n < way.length && (head.length === name.length ? way[n] === head : way[n].startsWith(head)));
  if (!SPANS.some((mark) => name.includes(mark))) return next.map((n) => n + 1);
  const none = head === '' ? met : []; // it may stand for no folder, in the root too
  return [...new Set([...none, ...(next.length ? way.map((_, n) => n + 1).filter((n) => n > next[0]) : [])])];
}
/** A written `path` (absolute) as the shell may open it, each reading: where a glob may make its first names the folder `root`, the rest
 * of it under `root` (`../s*<rest>` in `shop`; a `**` goes on in the rest, and a name after it may end the way too); else the path. */
function backIn(path, root) {
  const names = slashed(path).split('/');
  const way = slashed(root).toLowerCase().split('/');
  const back = [];
  for (let i = 0, met = [0]; i < names.length && met.length; i += 1) {
    met = metBy(names[i], met, way);
    const globbed = names.slice(0, i + 1).some((one) => opensAt(one) < one.length);
    const rest = names.slice(names[i].includes('**') && names[i + 1] ? i : i + 1);
    if (met.includes(way.length)) back.push(globbed ? [root, ...rest].join('/') : path);
  }
  return back.length ? back : [path];
}

/** The literal starts of an expanding `path` (absolute): its own first, then that of the rest read from `top` (the guard's root, `/` last)
 * wherever the names before may be the folders down to it, up to what expands in it: a rest that may begin with a dot (`dots`). */
function startsIn(path, top, dots) {
  const way = top.toLowerCase().split('/').slice(0, -1);
  const starts = [];
  let runs = ['']; // the literal text so far, till a name expands: from the disk's top first, then from the root
  let met = [0];
  for (const name of path.split('/')) {
    if (starts.length && dots.some((mark) => name.startsWith(mark)) && met.includes(way.length)) runs.push(top);
    const at = opensAt(name);
    runs = runs.map((run) => `${run}${name.slice(0, at)}${at === name.length ? '/' : ''}`);
    if (at < name.length) starts.push(...runs.splice(0));
    met = metBy(name, met, way);
  }
  return [...starts, ...runs.map((run) => run.slice(0, -1))];
}

/** Whether the literal start `own` of an expanding `path` leads everywhere, so no guard asks of it: the folder the line runs in (`cwd`),
 * the guard's root (`top`) or above (`$MSG`, `*.js`, `../*`, a bare `.??*` in the root); but for a dot at the root that a glob goes on
 * (no brace list), from a folder inside (`../.??*`) or with a rest behind the name (`.[t]x` and a file in it: a path in a dot folder). */
function leadsEverywhere(own, path, { cwd, top, braced }) {
  const from = slashed(resolveFrom(cwd, own)).toLowerCase();
  const dotted = own.toLowerCase() === `${top}.`.toLowerCase() && !braced;
  const here = from === slashed(cwd).toLowerCase() && !(dotted && path.slice(own.length).includes('/'));
  return here || (!dotted && top.toLowerCase().startsWith(from));
}

/** Where a `word` the shell expands may lead, read from `cwd` (absolute): its literal start, null where it leads everywhere; then, where
 * a guard has a `root`, each start of a rest that comes back into it (`../r*` in `repo`). [] for a word that does not expand. */
function expandsFrom(word, { home, cwd, root = null, lang = 'sh', dots = MAY_DOT[lang] }) {
  const spelled = spelledOf(word, home, lang);
  if (opensAt(spelled) === spelled.length) return [];
  const top = `${slashed(root ?? '')}/`;
  const path = slashed(resolveFrom(cwd, spelled));
  const [own, ...back] = startsIn(path, top, dots);
  const everywhere = leadsEverywhere(own, path, { cwd, top, braced: spelled[opensAt(spelled)] === '{' });
  return [everywhere ? null : own, ...(root === null ? [] : back)];
}

/** Every distinct word and redirection's target of the shell `line`, cut in its language `lang` (a Windows shell's `\` is a folder's `/`),
 * and what follows a word's last `=` (`of=`) where a name in it begins with a dot, as every guarded folder does. */
const pathsIn = (line, lang = 'sh') => [...new Set(readWords(line, lang).flatMap((one) => [...one.words, ...one.redirs])
  .map((one) => (lang === 'sh' ? one.word ?? '' : slashed(one.word ?? '')))
  .flatMap((word) => [word, word.slice(word.lastIndexOf('=') + 1)].filter((text, i) => !i || text.includes('/.'))))];

/** How a name that may begin with a dot begins in the shell `line`: by its shell, and as a wildcard too where a sh line lets a glob match
 * a leading dot, anywhere in it (`shopt -s dotglob`, zsh's `setopt GLOB_DOTS`, a word that sets GLOBIGNORE): more is judged. */
function dotsIn(line, lang = 'sh') {
  const words = readWords(line, lang).flatMap((one) => one.words).map((one) => spelledOf(one.word, null, lang));
  const opened = words.some((word) => DOT_OPTIONS.includes(word.toLowerCase().split('_').join('')) || word.startsWith('GLOBIGNORE'));
  return opened ? WILD_DOT : MAY_DOT[lang];
}

/** Where each word and redirection's target of the shell `line` (in `at.lang`) may lead (expandsFrom), by the line's rule of the dot. */
const leadsIn = (line, at, dots = dotsIn(line, at.lang)) => pathsIn(line, at.lang).map((word) => expandsFrom(word, { ...at, dots }));

/** Whether a word or a redirection's target of the shell `line` (in `at.lang`) may expand to `path` (absolute, case folded) or into it. */
const expandsTo = (line, path, at) => leadsIn(line, at).some((starts) => starts.filter(Boolean).map((start) => start.toLowerCase())
  .some((from) => slashed(path).startsWith(from) || from.startsWith(`${slashed(path)}/`)));

module.exports = { lineReadsOnly, spelledOf, expandsTo, leadsIn, backIn };
