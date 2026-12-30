// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reader of development methods: the built-ins the package ships (contracts/methods/) and the repository's own
// (.decisionbook/methods/<id>.json, committed, written by the person alone), every file judged by core/method's one validator, each
// skill a method names looked for where it can be found. The method verbs are steps/ladder's.
const { canonical: { strictRead }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { METHODS_DIR } = require('../contracts/shapes.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { methodCatalog, methodSkills, BUILT_IN } = require('../core/method.cjs');
const METHOD = require('../contracts/method.json');

const BUILT_INS = [require('../contracts/methods/standard.json'), require('../contracts/methods/critical.json'),
  require('../contracts/methods/e2e.json')];
const REPOSITORY = 'repository';

/** Every method here, read by one reader (strict JSON: a key named twice is torn), each refused or resolved (core/method); `more`: a
 * file read beside them, as the folder would hold it. A folder the disk refuses to list is one refused entry, never one that holds none. */
function methodsHere(io, more = []) {
  const listed = orRefused(() => ({ names: io.fs.list(METHODS_DIR) ?? [], unlisted: [] }), ({ code }) => ({ names: [], unlisted: [
    { file: METHODS_DIR, source: REPOSITORY, unread: filled(WORDS.methodsUnlisted, { code }) }] }));
  const names = listed.names.filter((name) => name.endsWith('.json')).sort();
  const repository = names.map((name) => {
    const file = `${METHODS_DIR}/${name}`;
    const text = io.fs.readText(file, { noLink: 'symbolic' }); // a committed link never carries an outside file in
    return { file, source: REPOSITORY, value: text === null ? undefined : orRefused(() => strictRead(text), () => undefined) };
  });
  const catalog = methodCatalog([...BUILT_INS.map((value) => ({ file: `${BUILT_IN} ${value.id}`, source: BUILT_IN, value })),
    ...repository.filter((one) => !more.some((added) => added.file === one.file)), ...more, ...listed.unlisted]);
  // where each skill a method names is found: this repository, the person's home, a plugin's (not looked for), or nowhere
  const found = (name) => (name.includes(':') && 'unchecked') || (io.fs.exists(`${METHOD.skillHome}/${name}/SKILL.md`) && 'here')
    || (io.home?.exists(`${METHOD.skillHome}/${name}/SKILL.md`) && 'home') || 'missing';
  Object.values(catalog.methods).forEach((one) => {
    one.skills = methodSkills(one.method).map((skill) => ({ ...skill, found: found(skill.name) }));
  });
  // where each skill a plan may need is found: every method's own
  catalog.skillsFound = Object.fromEntries(Object.values(catalog.methods).flatMap((one) => one.skills)
    .map((skill) => [skill.name, skill.found]));
  return catalog;
}

module.exports = { methodsHere, REPOSITORY };
