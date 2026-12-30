// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// part of text/shell, PURE: the record of what is read of a line (`found`) and the only ways it changes: a write named, a target no one can
// place, a reading cut short, what stands behind a cd to no folder, the reading of a text inside it merged.
const { spelled, writeMarks } = require('./shell-words.cjs');
const { devices: DEVICES, windows: { devices: WIN_DEVICES }, redirects: REDIRECTS } = require('./shell.json');
const { isDigits } = require('../base/text.cjs');

const MARKS = ['unread', 'unseen', 'lost', 'unnamed']; // beside `unplaced`: why no one can tell what the line writes

const emptyFound = () => ({ writes: [], sets: [], unplaced: false, ...Object.fromEntries(MARKS.map((mark) => [mark, false])), why: [],
  commands: [] });
// `why`: each cause once, a code of contracts/codes and the word that caused it
const markUnplaced = (found, code, word = null) => Object.assign(found, {
  unplaced: true, why: found.why.some((u) => u.code === code && u.word === word) ? found.why : [...found.why, { code, word }] });
const cutShort = (found) => Object.assign(markUnplaced(found, 'shell-cut-short'), { unread: true }); // what the reader did not read is unplaced

const isDevice = (c, { word, literal }) => literal && (DEVICES.names.includes(word)
  || DEVICES.numbered.some((start) => word.startsWith(start) && isDigits(word.slice(start.length)))
  || (c.at.lang !== 'sh' && WIN_DEVICES.includes(word.toLowerCase())));
const causeOf = (w) => w.why || (w.literal ? 'shell-cd-lost' : 'shell-word-expands');
function written(c, w, from, by = c.name) { // `by`: the redirection or the command that writes it
  if (isDevice(c, w) && !(w.word === '-' && REDIRECTS.includes(by))) return null; // `> -` is a file of that name
  c.wrote = true;
  if (!w.literal) return markUnplaced(c.found, causeOf(w), spelled(w));
  if (c.at.lost && !w.word.startsWith('/')) Object.assign(markUnplaced(c.found, causeOf(w), spelled(w)), { lost: true }); // a whole path is one place
  const guarded = c.at.firm.filter((i) => i < c.at.cd.length); // which of its cds cannot have failed where it runs
  const told = { ...(guarded.length > 0 && { guarded }), ...(from && { from }), ...writeMarks(w) };
  return c.found.writes.push({ path: w.word, cd: c.at.cd, by, ...told });
}
/** What a text inside the command `c` was read as, joined to its line's. */
function mergeRead(c, sub) {
  for (const row of sub.writes) c.found.writes.push(row);
  c.found.sets.push(...sub.sets);
  c.found.commands.push(...sub.commands);
  sub.why.forEach(({ code, word: cause }) => markUnplaced(c.found, code, cause));
  for (const mark of MARKS) c.found[mark] = c.found[mark] || sub[mark];
}
const newTo = (rows) => {
  const held = new Set(rows.map((row) => JSON.stringify(row)));
  return (row) => !held.has(JSON.stringify(row));
};
/** What another reading of the same text adds to `found`: each row it does not hold yet. */
function mergeOther(found, other) {
  const added = Object.fromEntries(['writes', 'sets', 'commands'].map((list) => [list, other[list].filter(newTo(found[list]))]));
  mergeRead({ found }, { ...other, ...added });
}
// whether what stands where a command runs can be read; where the time is up it is `unread`, where its cds lead to
// no folder that is there `lost`
function isReadable(c) {
  if (c.at.lost) return false;
  if (!c.at.past() && c.at.isPlaced(c.at.cd)) return true;
  if (c.at.past()) cutShort(c.found);
  else Object.assign(markUnplaced(c.found, 'shell-cd-lost', c.at.cd.at(-1)), { lost: true });
  return false;
}

module.exports = { emptyFound, markUnplaced, cutShort, causeOf, written, mergeRead, mergeOther, isReadable };
