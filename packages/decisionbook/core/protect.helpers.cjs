// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/protect's offers: one offer over the files its glob covers, and those of a folder, its prose apart. A row is a tracked file as
// core/protect reads it: { key, role, isCode }.
const { paths: { dirOf, nameOf } } = require('@atlasbound/kit');
const { globCovers } = require('../base/glob.cjs');

const NAMED_ALONE = 3; // more loose code files than this in one folder are offered by their ending

/** What the glob `glob` offers over `rows`: how many of them are source or test files, how many are tests, how many it covers in all. */
function offerOf(glob, rows) {
  const code = rows.filter((row) => row.isCode);
  return { glob, files: code.length, testFiles: code.filter(({ role }) => role === 'test').length, total: rows.length };
}

/** The offers of the code files that lie loose in `folder` (`rows`: every file right in it): each by its name, or, of more than a few, one
 * row per ending, so that the list stays short and a file added later is covered. */
function looseOffers(folder, rows) {
  const loose = rows.filter((row) => row.isCode).map(({ key }) => key);
  const byEnding = (key) => (nameOf(key).includes('.') ? `${folder}/*${key.slice(key.lastIndexOf('.'))}` : key);
  const globs = loose.length > NAMED_ALONE ? [...new Set(loose.map(byEnding))] : loose;
  return globs.map((glob) => offerOf(glob, rows.filter(({ key }) => key === glob || globCovers(glob, key))));
}

/** The offers of one folder: itself, or, where prose outnumbers its code, those of the folders in it and of the code files beside them. */
function offersIn(folder, rows) {
  const code = rows.filter((row) => row.isCode);
  if (!code.length) return [];
  if (rows.filter(({ role }) => role === 'docs').length <= code.length) return [offerOf(`${folder}/**`, rows)];
  const deeper = Map.groupBy(rows.filter(({ key }) => dirOf(key) !== folder), ({ key }) => key.slice(folder.length + 1).split('/')[0]);
  return [...[...deeper].flatMap(([name, own]) => offersIn(`${folder}/${name}`, own)),
    ...looseOffers(folder, rows.filter(({ key }) => dirOf(key) === folder))];
}

const byGlob = (a, b) => a.glob.localeCompare(b.glob);

module.exports = { offerOf, offersIn, byGlob };
