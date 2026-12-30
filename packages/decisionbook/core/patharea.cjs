// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a path is named, compared whole and exactly: the area of a list it stands in (core/level: a risk area), and the
// areas a plan's files are of (core/riskarea: what the person is asked about).
const { repo: { fileRole }, said: { letterRuns } } = require('@atlasbound/kit');
const { PLAIN_FOLDERS, QUIET_ROLES, RISK_AREAS, SEEN_FIRST } = require('../contracts/rubric.cjs');
const { scopeOf } = require('./fold.cjs');

/** The names of a path, as they are written: each folder whole and the file before its first `.`. */
const namesOfPath = (file) => file.split('/').map((name, i, all) => (i < all.length - 1 ? name : name.split('.')[0]));
/** The words of a file or folder name, in lower case: `deleteUsers.js` holds delete, users, js. */
const wordsInName = (name) => letterRuns([...name].map((char, i, all) => (char !== char.toLowerCase()
  && all[i - 1] === all[i - 1]?.toLowerCase() ? ` ${char}` : char)).join('').toLowerCase());
/** The first of `names` a path is named by, whole, or of `words` a name of it holds as a word of its own; none: undefined. */
const areaNamed = (file, { names, words = [] }) => namesOfPath(file).map((name) => name.toLowerCase()).find((name) => names.includes(name))
  ?? namesOfPath(file).flatMap(wordsInName).find((word) => words.includes(word));
/** What the planned files are of: each one's nearest folder that names an area, else its own name; a test, a fixture, a doc names none. */
const areasPlanned = (view) => [...new Set(scopeOf(view).filter((file) => !QUIET_ROLES.includes(fileRole(file).role)).map((file) => {
  const [own, ...folders] = namesOfPath(file).map((name) => name.toLowerCase()).reverse();
  return folders.find((name) => !PLAIN_FOLDERS.includes(name) && !name.includes('*')) ?? own;
}))].filter((name) => name && !name.includes('*'));
/** Whether a path is named for something of SEEN_FIRST or RISK_AREAS, by a word of it or by two that run together. */
const isSeenFirst = (file) => wordsInName(file).some((word, i, words) => [...SEEN_FIRST.words, ...RISK_AREAS].includes(word)
  || SEEN_FIRST.stems.some((stem) => words.slice(i).join('').startsWith(stem)));

module.exports = { namesOfPath, wordsInName, isSeenFirst, areaNamed, areasPlanned };
