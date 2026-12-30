// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: what one command line holds for its whole reading: the commands read so far (`reads`, text/shell's
// bound), the scripts it runs from a file and the files it writes from a heredoc. A script a shell runs whose file the same line
// writes anywhere (before it, after it, beside it in the background or a pipe, in any case of its name, or a folder over it) holds
// what the reader cannot know when it runs; so does a program's operand the line wrote from a heredoc (`python3 f.py`).
const { startup: STARTUP, sources: SOURCES } = require('./shell.json');
const { commandTokens, assigned, spelled } = require('./shell-words.cjs');
const { shellParts } = require('./shell-parts.cjs');
const { commandReads } = require('./shell-readers.cjs');
const { resolveFrom, folderAfter, dirOf, nameOf } = require('../base/paths.cjs');
const { isDigits } = require('../base/text.cjs');

const LINKER = 'ln';
const ROOT = '/\0'; // where the line starts, as a folder no disk holds: every place below is a path under it

/** A line's record, shared by every text read inside it (a command string, a script, a command a wrapper runs). */
const lineRecord = (text) => ({ text, reads: 0, runs: [], fed: [] });

const isStartup = (raw) => ['~', '$HOME', '${HOME}'].some((home) => STARTUP.some((name) => raw.split('"').join('') === `${home}/${name}`));
const toNothing = ({ target }) => target?.word === '/dev/null' || isDigits(target?.word ?? '');
const isSourcing = ({ words, redirs }) => words.length === 2 && redirs.every(toNothing) && SOURCES.includes(words[0].word)
  && isStartup(spelled(words[1]));
const quiet = (command) => command.redirs.every(toNothing) && !assigned(command.words, 'sh').length && commandReads(command);
// whether no command of a line before the last such file it sources, or beside it in its part, does more than read
function startsQuiet(text) {
  const parts = shellParts(text).map((part) => commandTokens(part));
  const last = parts.findLastIndex((commands) => commands.some(isSourcing));
  const isQuiet = (i) => (one) => quiet(one) || (i === last && isSourcing(one));
  return last !== -1 && parts.slice(0, last + 1).every((commands, i) => commands.every(isQuiet(i)));
}
/** Whether `line` sources, by the word `raw`, a file of the person's home their shell runs as it starts (shell.json `startup`), and
 * nothing before it may have written the file. */
function sourcesStartup(line, raw) {
  if (!isStartup(raw)) return false;
  line.startsQuiet ??= startsQuiet(line.text); // read once, however often the line sources one
  return line.startsQuiet;
}

/** A script the line runs from the file `path`, read where the cds `cd` leave it, by `by`: `kind` `shell` (a shell runs it), `path` (run
 * by its path) or `program` (a program's operand, which counts only where the line wrote it from what a command was fed). */
const scriptRan = (line, run) => line.runs.push(run);
/** A file the line writes from what a command was fed (a heredoc, a here-string, a file); `text`: what it was fed, where it is a text. */
const fedWrote = (line, cd, path, text) => line.fed.push({ cd, path, text });

// where the cds `cd` lead under ROOT, no folder of the disk
const folderFrom = (cd, past) => folderAfter(cd, ROOT, { past, isFolder: () => true });

/** The scripts `line` ran whose file one of `writes` (text/shell rows, the whole line's; for a program's operand, the line's fed
 * writes) reaches: the same place in any case, or a folder above it; a place that cannot be told (past the time or the path limit)
 * reaches every one. -> [{ run, texts }]: `texts`, what the line fed into that very file (read for more to judge, never trusted). */
function scriptsRewritten(line, writes, past) {
  if (!line.runs.length) return [];
  const dirs = new Map();
  const placeOf = ({ cd, path }) => {
    if (!dirs.has(cd)) dirs.set(cd, folderFrom(cd, past));
    return dirs.get(cd) === null ? null : resolveFrom(dirs.get(cd), path).toLowerCase();
  };
  const reaches = (places) => (place) => {
    for (let up = place; up !== null && up.length >= ROOT.length; up = dirOf(up)) if (places.has(up)) return true;
    return places.has(null) || place === null;
  };
  const byAny = reaches(new Set(writes.map(placeOf)));
  const byFed = reaches(new Set(line.fed.map(placeOf)));
  const rewritten = (run) => (run.kind === 'program' ? line.fed.length > 0 && byFed(placeOf(run)) : writes.length > 0 && byAny(placeOf(run)));
  const textsOf = (run) => line.fed.filter((fed) => typeof fed.text === 'string' && placeOf(fed) === placeOf(run)).map((fed) => fed.text);
  return line.runs.filter(rewritten).map((run) => ({ run, texts: textsOf(run) }));
}

/** Of `writes`, those whose place lies at or under a link the same line makes (`ln`): it is where the link leads, which no text places. */
function behindLinks(writes, past) {
  const placeOf = ({ cd, path }) => {
    const dir = folderFrom(cd, past);
    return dir === null ? null : resolveFrom(dir, path).toLowerCase();
  };
  const linked = writes.filter(({ by }) => by === LINKER);
  const links = linked.flatMap((one) => [placeOf(one), ...(one.from ?? []).map((source) => placeOf({ ...one, path: `${one.path}/${nameOf(source)}` }))]);
  const isBehind = (place) => links.some((link) => link !== null && place !== null && `${place}/`.startsWith(`${link}/`));
  return linked.length ? writes.filter((one) => one.by !== LINKER && isBehind(placeOf(one))) : [];
}

/** What a command is fed by its input redirections `ins`, in order: a heredoc's body or a here-string's word ({ text }), a file
 * ({ file }); a descriptor is no text. */
const fedOf = (ins) => ins.map((r) => (r.op === '<<<' ? { text: r.target?.literal ? r.target.word : null }
  : (r.op === '<' && r.target ? { file: r.target } : { text: r.op === '<&' ? null : r.body ?? '' })));

module.exports = { lineRecord, sourcesStartup, scriptRan, fedWrote, fedOf, scriptsRewritten, behindLinks, toNothing };
