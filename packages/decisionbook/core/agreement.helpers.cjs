// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/agreement's helper module: which files a yes given before a plan is seen may cover, from their paths alone.
const { repo: { fileRole, isSecretFile }, paths: { nameOf, dirOf }, said: { letterRuns } } = require('@atlasbound/kit');
const { RISK_AREAS, SEEN_FIRST } = require('../contracts/rubric.cjs');

/** The words of a path, in lower case: `src/admin/deleteUsers.js` holds src, admin, delete, users, js. */
const wordsOfPath = (file) => letterRuns([...file].map((char, i, all) => (char !== char.toLowerCase()
  && all[i - 1] === all[i - 1]?.toLowerCase() ? ` ${char}` : char)).join('').toLowerCase());
/** Whether a file is plain source: code in a source folder, and named for nothing of SEEN_FIRST or RISK_AREAS. */
function isPlainSource(file) {
  const { role, basis } = fileRole(file);
  const words = wordsOfPath(file);
  const isNamedSo = (word, i) => SEEN_FIRST.words.includes(word) || RISK_AREAS.includes(word)
    || SEEN_FIRST.stems.some((stem) => words.slice(i).join('').startsWith(stem));
  return role === 'source' && basis !== 'residue' && !words.some(isNamedSo);
}
/** Whether a test or its data is the own one of `source` by its name: the source's or its folder's, with nothing but a
 * test's mark beside it. */
function isOwnOf(source, file) {
  const [own, stem] = [file, source].map((one) => nameOf(one).split('.')[0].toLowerCase());
  return [stem, nameOf(dirOf(source) ?? '').toLowerCase()].some((name) => name && own.includes(name)
    && letterRuns(own.replace(name, ' ')).every((word) => SEEN_FIRST.testMarks.includes(word)));
}

/** Of the planned `files`, the source files, and those that a yes to an unseen plan does not cover: a file that is neither plain source nor
 * the own test of one, or that test's data. A doc is among them: some steer the AI itself (`AGENTS.md`). */
function coverOf(files) {
  // no secret, no script, and nothing in a folder whose name starts with a dot: a tool's
  const open = files.filter((file) => !isSecretFile(file) && !SEEN_FIRST.endings.some((ending) => file.toLowerCase().endsWith(ending))
    && !file.split('/').some((name) => name.startsWith('.')));
  const sources = open.filter(isPlainSource);
  const tests = open.filter((file) => ['test', 'fixture'].includes(fileRole(file).role) && sources.some((source) => isOwnOf(source, file)));
  return { sources, uncovered: files.filter((file) => ![...sources, ...tests].includes(file)) };
}

module.exports = { coverOf };
