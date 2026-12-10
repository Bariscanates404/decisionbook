// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE one reader of development methods: the built-ins the package ships (contracts/methods/) and the repository's own
// (.decisionbook/methods/<id>.json, committed, written by the person alone), every file judged by core/method's one validator. `method`
// lists them with every file refused; `method show <id>` gives one as it resolves; `method check <file>` judges a file and writes nothing;
// `method add --file <path>`, the person's, writes one.
const { canonical: { strictRead }, errors: { fail } } = require('@atlasbound/kit');
const { METHODS_DIR } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { methodCatalog, methodSkills, BUILT_IN } = require('../core/method.cjs');
const METHOD = require('../contracts/method.json');

const BUILT_INS = [require('../contracts/methods/economy.json'), require('../contracts/methods/standard.json')];
const REPOSITORY = 'repository';

/** Every method here, read by one reader (strict JSON: a key named twice is torn), each refused or resolved (core/method); `more`: a
 * file read beside them, as the folder would hold it. */
function methodsHere(io, more = []) {
  const names = (orRefused(() => io.fs.list(METHODS_DIR), () => null) || []).filter((name) => name.endsWith('.json')).sort();
  const repository = names.map((name) => {
    const file = `${METHODS_DIR}/${name}`;
    const text = io.fs.readText(file, { noLink: 'symbolic' }); // a committed link never carries an outside file in
    return { file, source: REPOSITORY, value: text === null ? undefined : orRefused(() => strictRead(text), () => undefined) };
  });
  const catalog = methodCatalog([...BUILT_INS.map((value) => ({ file: `${BUILT_IN} ${value.id}`, source: BUILT_IN, value })),
    ...repository.filter((one) => !more.some((added) => added.file === one.file)), ...more]);
  // where each skill a method names is found: this repository, the person's home, a plugin's (not looked for), or nowhere
  const found = (name) => (name.includes(':') && 'unchecked') || (io.fs.exists(`${METHOD.skillHome}/${name}/SKILL.md`) && 'here')
    || (io.home?.exists(`${METHOD.skillHome}/${name}/SKILL.md`) && 'home') || 'missing';
  Object.values(catalog.methods).forEach((one) => {
    one.skills = methodSkills(one.method).map((skill) => ({ ...skill, found: found(skill.name) }));
  });
  // where each skill a plan may need is found: every method's own, and the product's bug-hunt skill the switch may lay over any of them
  const needed = new Set([METHOD.bugHunt.skill, ...Object.values(catalog.methods).flatMap((one) => one.skills.map((skill) => skill.name))]);
  catalog.skillsFound = Object.fromEntries([...needed].map((name) => [name, found(name)]));
  return catalog;
}

/** `method`: the methods here and every file refused; `method show <id>`: one, as it resolves. */
async function methodList({ rest: [word, id] }, io) {
  const catalog = methodsHere(io);
  if (word === undefined) return { out: { methods: Object.values(catalog.methods), refused: catalog.refused }, code: 'method-listed' };
  if (word !== 'show' || !id) throw fail('plan-args', WORDS.usage.method);
  if (!catalog.methods[id]) throw fail('method-unknown', `${id}: ${Object.keys(catalog.methods).join(', ')}`);
  return { out: { method: catalog.methods[id] }, code: 'method-shown' };
}

/** `method check <file>`: a person's check of a method file before it is used, judged with the methods here by the one validator as the
 * folder would hold it under its id (as `method add` judges it): each refusal with its code, or the method as it resolves and where each
 * skill it names was found, beside the file as read. Binds and writes nothing. */
async function methodCheck({ rest: [path] }, io) {
  const text = typeof path === 'string' ? io.typed(path) : null;
  if (text === null) throw fail('plan-args', WORDS.usage.method);
  const value = orRefused(() => strictRead(text), () => undefined);
  const file = `${METHODS_DIR}/${value?.id}.json`;
  const { methods, refused } = methodsHere(io, [{ file, source: REPOSITORY, value }]);
  const own = refused.filter((one) => one.file === file).map(({ code, what }) => ({ code, what }));
  const method = own.length ? null : methods[value?.id] ?? null;
  return { out: { checked: path, refused: own, method, value }, code: method ? 'method-checked' : 'method-check-refused' };
}

/** `method add --file <path>` (the person's, at their own terminal: the manifest's `by`): the file judged as `method check` judges it and
 * written to the methods folder under its id; refused whole with every reason, nothing written. */
async function methodAdd({ flags }, io) {
  const { out: { refused, method, value } } = await methodCheck({ rest: [flags.file] }, io);
  if (!method) throw fail(refused[0]?.code ?? 'method-invalid', refused.map((one) => `${one.code}: ${one.what}`).join('; ') || String(value?.id));
  io.fs.writeAtomic(method.file, `${JSON.stringify(value, null, 1)}\n`);
  return { out: { method, file: method.file }, code: 'method-added' };
}

module.exports = { methodsHere, methodList, methodAdd, methodCheck };
