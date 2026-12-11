// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/issuecommand's helpers, the small readings of a command's own words (kit's shell reading: each word { word, literal }, its
// options read the getopt way by kit's one option reader): the words an option takes, whether a word is a given one, whether a label
// stands in the lists an option was given, and the finding whose built body a path names. A word that expands is no word anyone can
// read: it names no label and no body.
const { PAGE, isBugId } = require('../contracts/bug.cjs');

const BUILT = '.md'; // a finding's built body in the page folder: <id>.md

/** The words the options `names` (an option's spellings) take among `opts` (kit's reading of a command's options), as written; a short
 * option's `=` is its glue (`-l=bug`), never part of its word. */
const optionTakes = (opts, names) => opts.filter(({ name, arg }) => names.includes(name) && arg?.literal)
  .map(({ name, arg }) => (!name.startsWith('--') && arg.word.startsWith('=') ? arg.word.slice(1) : arg.word));

/** Whether `word` (a command's word as kit reads it; none: undefined) is the literal word `text`. */
const wordIs = (word, text) => Boolean(word?.literal) && word.word === text;

/** Whether `label` stands in one of `lists` (each the word a label option took: one label, or several parted by commas). */
const labelled = (lists, label) => lists.some((list) => list.split(',').map((one) => one.trim()).includes(label));

/** The finding whose built body the file `path` is (<any folder>/<page folder>/<id>.md); any other file: null. */
function builtBodyOf(path) {
  const parts = String(path).split('/');
  const name = parts.at(-1);
  const id = name.endsWith(BUILT) ? name.slice(0, -BUILT.length) : '';
  return isBugId(id) && `/${parts.slice(0, -1).join('/')}`.endsWith(`/${PAGE}`) ? id : null;
}

module.exports = { optionTakes, wordIs, labelled, builtBodyOf };
