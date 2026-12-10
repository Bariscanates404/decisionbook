// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// decisionbook-method/1 (core/method): the built-ins pass the same validator as a repository's file; each refusal code from a fixture;
// a copy of a built-in under a new id does what it does; extends is one level within a source, a built-in taken resolved.
const test = require('node:test');
const assert = require('node:assert/strict');
const { methodCatalog } = require('../../core/method.cjs');
const ECONOMY = require('../../contracts/methods/economy.json');
const STANDARD = require('../../contracts/methods/standard.json');
const METHOD = require('../../contracts/method.json');

const BUILT = [ECONOMY, STANDARD].map((value) => ({ file: `built-in ${value.id}`, source: 'built-in', value }));
const ACME = { schema: 'decisionbook-method/1', id: 'acme-payments', title: 'Acme payments', extends: 'standard',
  ready: { raise: { answers: { normal: 4 }, edges: { normal: 2 } } }, tests: { mode: 'written', scope: { risk: ['payment', 'billing'] } },
  done: { proof: 'checks', also: ['npm run lint'] },
  review: [{ step: 'decisions-diff', by: 'agent', model: 'opus', effort: 'high', rounds: 2 }, { step: 'decisions-diff', by: 'person' }] };
const here = (...values) => methodCatalog([...BUILT, ...values.map((value, i) => ({ file: `.decisionbook/methods/${i}.json`, source: 'repository',
  value }))]);
const refusedCodes = (value) => here(value).refused.map((one) => one.code);

test('the built-ins are files of the one format: the same validator passes them, and the list of built-in ids is theirs', () => {
  const { methods, refused } = here();
  assert.deepEqual(refused, []);
  assert.deepEqual(Object.keys(methods), METHOD.builtIns);
  assert.equal(METHOD.product, 'standard');
  assert.deepEqual(methods.standard.method.done, { proof: 'checks', browser: 'when-ui' });
  assert.equal(methods.standard.method.build.floor, 'sonnet', 'standard takes economy\'s build whole');
  assert.deepEqual(METHOD.builtIns.map((id) => methods[id].method.done.browser), METHOD.builtIns.map(() => 'when-ui'),
    'every built-in proves the user-visible path in a real browser where the work touches a file a person sees');
});

test('a company method keeps its own browser proof: its own done block says it (none: off); no done block: its parent\'s', () => {
  const own = (id, done) => ({ schema: 'decisionbook-method/1', id, title: id, extends: 'standard', ...(done && { done }) });
  const { methods } = here(ACME, own('strict', { proof: 'checks', browser: 'required' }), own('quiet', { proof: 'none', browser: 'off' }), own('plain'));
  assert.deepEqual(['acme-payments', 'strict', 'quiet', 'plain'].map((id) => methods[id].method.done.browser), [undefined, 'required', 'off', 'when-ui']);
});

test('a copy of a built-in under a new id does what it does: the same digest; a company method extends a built-in whole', () => {
  const copy = { ...STANDARD, id: 'house-standard', title: 'House standard' };
  const { methods } = here(copy, ACME);
  assert.equal(methods['house-standard'].digest, methods.standard.digest);
  assert.notEqual(methods['acme-payments'].digest, methods.standard.digest);
  assert.deepEqual(methods['acme-payments'].method.build, ECONOMY.build);
  assert.equal(methods['acme-payments'].method.extends, undefined);
});

test('each refusal names its code and what it names; a refused file is never offered', () => {
  const cases = [
    [{ ...ACME, schema: 'decisionbook-method/2' }, 'method-invalid'],
    [{ ...ACME, speed: 'fast' }, 'method-block-unknown'],
    [{ ...ACME, build: { ...ECONOMY.build, turbo: true } }, 'method-block-unknown'],
    [{ ...ACME, session: { clear: 'sometimes' } }, 'method-value-unknown'],
    [{ ...ACME, build: { model: 'haiku', floor: 'haiku' } }, 'method-floor-low'],
    [{ ...ACME, build: { model: 'sonnet', floor: 'opus' } }, 'method-floor-low'],
    [{ ...ACME, review: [{ step: 'decisions-diff', by: 'agent', model: 'haiku' }] }, 'method-floor-low'],
    [{ ...ACME, id: 'standard' }, 'method-id-taken'],
    [{ ...ACME, extends: 'nowhere' }, 'method-extends-unknown'],
    [{ ...ACME, ready: { raise: { answers: { normal: 2 } } } }, 'method-raise-lower'],
    [{ ...ACME, ready: { raise: { edges: { critical: 99 } } } }, 'method-raise-cap'],
    [{ ...ACME, done: { proof: 'checks', also: ['a', 'b', 'c', 'd'] } }, 'method-command-invalid'],
    [{ ...ACME, done: { proof: 'checks', also: ['npm test\nrm -rf .'] } }, 'method-command-invalid'],
    [{ ...ACME, title: 'key sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789abcdefghij' }, 'record-secret'],
    [{ ...ACME, review: [{ step: 'decisions-diff', by: 'person', model: 'opus' }] }, 'method-value-unknown'],
  ];
  for (const [value, code] of cases) {
    const { methods, refused } = here(value);
    assert.ok(refused.some((one) => one.code === code && one.file === '.decisionbook/methods/0.json' && one.what), `${code}: ${JSON.stringify(refused)}`);
    assert.equal(methods['acme-payments'], undefined, code);
  }
  assert.deepEqual(refusedCodes(undefined), ['method-invalid'], 'torn JSON');
});

test('extends is one level within a source; a built-in is taken resolved; two files of one id are both refused', () => {
  const base = { schema: 'decisionbook-method/1', id: 'house', title: 'House', extends: 'economy', review: [] };
  const child = { ...base, id: 'house-strict', title: 'House strict', extends: 'house', done: { proof: 'checks' } };
  const grandchild = { ...child, id: 'house-stricter', extends: 'house-strict' };
  const { methods, refused } = here(base, child, grandchild);
  assert.ok(methods['house-strict'], 'it extends a method of its source that extends a built-in only');
  assert.deepEqual(refused.map((one) => one.code), ['method-extends-chain']);
  assert.deepEqual(refusedCodes({ ...base, extends: undefined }), ['method-invalid'], 'a method alone names every block');
  const twice = here(base, { ...base, title: 'House again' });
  assert.deepEqual(twice.refused.map((one) => one.code), ['method-id-taken', 'method-id-taken']);
});
