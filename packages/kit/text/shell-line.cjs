// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: what one command line holds for its whole reading: the commands read so far (`reads`, text/shell's
// bound), the scripts it runs from a file and the files it writes from a heredoc. A script a shell runs whose file the same line
// writes anywhere (before it, after it, beside it in the background or a pipe, in any case of its name, or a folder over it) holds
// what the reader cannot know when it runs; so does a program's operand the line wrote from a heredoc (`python3 f.py`).
const { resolveFrom, folderAfter, dirOf } = require('../base/paths.cjs');

const ROOT = '/\0'; // where the line starts, as a folder no disk holds: every place below is a path under it

/** A line's record, shared by every text read inside it (a command string, a script, a command a wrapper runs). */
const lineRecord = () => ({ reads: 0, runs: [], fed: [] });

/** A script the line runs from the file `path`, read where the cds `cd` leave it, by `by`: `kind` `shell` (a shell runs it), `path` (run
 * by its path) or `program` (a program's operand, which counts only where the line wrote it from what a command was fed). */
const scriptRan = (line, run) => line.runs.push(run);
/** A file the line writes from what a command was fed (a heredoc, a here-string, a file); `text`: what it was fed, where it is a text. */
const fedWrote = (line, cd, path, text) => line.fed.push({ cd, path, text });

/** The scripts `line` ran whose file one of `writes` (text/shell rows, the whole line's; for a program's operand, the line's fed
 * writes) reaches: the same place in any case, or a folder above it; a place that cannot be told (past the time or the path limit)
 * reaches every one. -> [{ run, texts }]: `texts`, what the line fed into that very file (read for more to judge, never trusted). */
function scriptsRewritten(line, writes, past) {
  if (!line.runs.length) return [];
  const dirs = new Map();
  const placeOf = ({ cd, path }) => {
    if (!dirs.has(cd)) dirs.set(cd, folderAfter(cd, ROOT, past));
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

/** What a command is fed by its input redirections `ins`, in order: a heredoc's body or a here-string's word ({ text }), a file
 * ({ file }); a descriptor is no text. */
const fedOf = (ins) => ins.map((r) => (r.op === '<<<' ? { text: r.target?.literal ? r.target.word : null }
  : (r.op === '<' && r.target ? { file: r.target } : { text: r.op === '<&' ? null : r.body ?? '' })));

module.exports = { lineRecord, scriptRan, fedWrote, fedOf, scriptsRewritten };
