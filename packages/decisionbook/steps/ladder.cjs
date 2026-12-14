// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The method verbs, each read with the repository's policy (one that does not read is refused): `method` lists the methods here,
// every file refused, and what each level runs here (the policy's levels, its default, the ladder); `method show <id>` gives one as it
// runs here; `method check <file>` judges a file and writes nothing; `method add --file <path>`, the person's, writes one.
const { canonical: { strictRead }, errors: { fail } } = require('@atlasbound/kit');
const { METHODS_DIR } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { LEVELS } = require('../contracts/rubric.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { methodModelled } = require('../core/method.cjs');
const { levelPicked } = require('../core/method.helpers.cjs');
const { methodsHere, REPOSITORY } = require('./method.cjs');
const store = require('./store.cjs');

/** `method`: the methods here, every file refused, and what each level runs here; `method show <id>`: one, as it runs here. */
async function methodList({ rest: [word, id] }, io) {
  const catalog = methodsHere(io);
  const policy = store.bookConfig(io).method ?? {};
  if (word === undefined) {
    const ladder = LEVELS.map((level) => levelPicked(policy, level)).map(([method, by], i) => ({ level: LEVELS[i], method, by }));
    return { out: { methods: Object.values(catalog.methods), refused: catalog.refused, ladder, model: policy.model ?? null }, code: 'method-listed' };
  }
  if (word !== 'show' || !id) throw fail('plan-args', WORDS.usage.method);
  if (!catalog.methods[id]) throw fail('method-unknown', `${id}: ${Object.keys(catalog.methods).join(', ')}`);
  return { out: { method: methodModelled(catalog.methods[id], policy.model) }, code: 'method-shown' };
}

/** `method check <file>`: a method file judged with the methods here by the one validator, as the folder would hold it under its id (as
 * `method add` judges it): each refusal with its code, or the method as it runs here, beside the file as read. Binds and writes nothing. */
async function methodCheck({ rest: [path] }, io) {
  const text = typeof path === 'string' ? io.typed(path) : null;
  if (text === null) throw fail('plan-args', WORDS.usage.method);
  const value = orRefused(() => strictRead(text), () => undefined);
  const file = `${METHODS_DIR}/${value?.id}.json`;
  const { methods, refused } = methodsHere(io, [{ file, source: REPOSITORY, value }]);
  const own = refused.filter((one) => one.file === file).map(({ code, what }) => ({ code, what }));
  const method = own.length || !methods[value?.id] ? null : methodModelled(methods[value.id], store.bookConfig(io).method?.model);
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

module.exports = { methodList, methodAdd, methodCheck };
