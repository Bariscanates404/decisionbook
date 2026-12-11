// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// decisionbook-method/1 (core/method): the built-ins pass the same validator as a repository's file; each refusal code from a fixture;
// a copy of a built-in under a new id does what it does; extends is one level within a source, a built-in taken resolved; every
// built-in runs on sonnet; the bug hunt stands only in a method that writes end-to-end tests; an id of an earlier version is refused.
const test = require('node:test');
const assert = require('node:assert/strict');
const { methodCatalog } = require('../../core/method.cjs');
const STANDARD = require('../../contracts/methods/standard.json');
const CRITICAL = require('../../contracts/methods/critical.json');
const E2E = require('../../contracts/methods/e2e.json');
const METHOD = require('../../contracts/method.json');
const { skipOf } = require('../../core/review.helpers.cjs');

const BUILT = [STANDARD, CRITICAL, E2E].map((value) => ({ file: `built-in ${value.id}`, source: 'built-in', value }));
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
  assert.deepEqual(METHOD.ladder, { micro: null, normal: 'standard', critical: 'critical' }, 'a small fix picks none');
  assert.deepEqual([methods.standard.method.done, methods.standard.method.review], [{ proof: 'none', browser: 'when-ui' }, []],
    'standard waits for no checks and no review');
  assert.deepEqual(methods.critical.method.done, { proof: 'checks', browser: 'when-ui' });
  assert.deepEqual(methods.critical.method.review.map((one) => [one.step, one.by]), [['decisions-diff', 'agent']]);
  assert.deepEqual(methods.critical.method.build, STANDARD.build, 'critical takes standard\'s build whole');
  assert.deepEqual(METHOD.builtIns.map((id) => methods[id].method.done.browser), METHOD.builtIns.map(() => 'when-ui'),
    'every built-in proves the user-visible path in a real browser where the work touches a file a person sees');
});

test('every model field of every built-in is sonnet, an alias and never a pinned version: plan, build, each review step', () => {
  const { methods } = here();
  const models = METHOD.builtIns.flatMap((id) => [methods[id].method.plan.model, methods[id].method.build.model, methods[id].method.build.floor,
    ...methods[id].method.review.map((one) => one.model)]);
  assert.deepEqual(models, models.map(() => 'sonnet'));
  assert.equal(methods.e2e.method.review.length + methods.critical.method.review.length, 2, 'the review steps were among them');
});

test('the e2e method: tests of a feature that exists, on sonnet; its bug hunt on by default, with the product\'s skill',
  () => {
    const { methods } = here();
    const e2e = methods.e2e.method;
    assert.deepEqual([e2e.tests.mode, e2e.done.proof, e2e.done.runs], ['e2e', 'checks', 3], 'its oracles, its checks green 3 times in a row');
    assert.deepEqual([e2e.build.model, e2e.build.floor, e2e.plan.model], ['sonnet', 'sonnet', 'sonnet'], 'the builder floor stays Sonnet');
    assert.deepEqual([e2e.plan.skill, e2e.build.skill], [{ name: METHOD.e2e.skill, required: true }, { name: METHOD.e2e.skill, required: true }]);
    assert.deepEqual(e2e.review.map((one) => [one.step, one.by, one.when, one.skill]),
      [['bug-hunt', 'agent', 'always', { name: METHOD.bugHunt.skill, required: true }]], 'the bug hunt is on by default in this method');
    assert.deepEqual(e2e.carry, STANDARD.carry, 'it carries what standard carries across /clear');
    const small = (mode) => ({ level: { level: 'micro' }, method: { method: { tests: { mode } } }, decisions: [] });
    assert.deepEqual([skipOf(small('e2e'), e2e.review[0]), skipOf(small('none'), e2e.review[0])], [null, 'micro'],
      'its hunt judges its tests, so it runs on a small plan too; any other method\'s small fix runs no review');
    // done.runs: 1 to 3, nothing else; tests.mode e2e is one of the format's words
    assert.deepEqual(refusedCodes({ ...ACME, done: { proof: 'checks', runs: 4 } }), ['method-value-unknown']);
    assert.deepEqual(refusedCodes({ ...ACME, done: { proof: 'checks', runs: 0 } }), ['method-value-unknown']);
    assert.deepEqual(refusedCodes({ ...ACME, tests: { mode: 'e2e' }, done: { proof: 'checks', runs: 2 } }), []);
    assert.deepEqual(refusedCodes({ ...ACME, tests: { mode: 'end-to-end' } }), ['method-value-unknown']);
  });

test('a bug-hunt step stands only in a method that writes end-to-end tests: any other that names one is refused', () => {
  const hunt = { step: 'bug-hunt', by: 'agent', model: 'sonnet' };
  const dev = here({ ...ACME, review: [hunt] });
  assert.deepEqual(dev.refused.map((one) => one.code), ['method-invalid']);
  assert.match(dev.refused[0].what, /bug-hunt step and tests\.mode is not e2e: the bug hunt is part of end-to-end test writing, and a development method runs none/u);
  const own = here({ ...ACME, tests: { mode: 'e2e' }, review: [{ ...hunt, skill: { name: 'acme-hunt' } }] }, { schema: 'decisionbook-method/1',
    id: 'acme-e2e', title: 'Acme e2e', extends: 'e2e', done: { proof: 'checks', runs: 2 } });
  assert.deepEqual(own.refused, []);
  assert.deepEqual(own.methods['acme-payments'].method.review[0].skill, { name: 'acme-hunt', required: true }, 'the team\'s own skill, always required');
  assert.deepEqual(own.methods['acme-e2e'].method.review.map((one) => one.step), ['bug-hunt'], 'a method that extends e2e keeps its hunt');
});

test('an id of an earlier version is refused by name where a file extends it, with the names that took its place', () => {
  const { refused, methods } = here({ ...ACME, extends: 'economy' });
  assert.deepEqual(refused.map((one) => one.code), ['method-renamed']);
  assert.match(refused[0].what, /^economy is no method id any more: what it did is now `standard`, and the method that waits for checks and a review is now `critical`/u);
  assert.equal(methods['acme-payments'], undefined, 'never mapped to another');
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
  assert.deepEqual(methods['acme-payments'].method.build, STANDARD.build);
  assert.equal(methods['acme-payments'].method.extends, undefined);
});

test('each refusal names its code and what it names; a refused file is never offered', () => {
  const cases = [
    [{ ...ACME, schema: 'decisionbook-method/2' }, 'method-invalid'],
    [{ ...ACME, speed: 'fast' }, 'method-block-unknown'],
    [{ ...ACME, build: { ...STANDARD.build, turbo: true } }, 'method-block-unknown'],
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
  const base = { schema: 'decisionbook-method/1', id: 'house', title: 'House', extends: 'standard', review: [] };
  const child = { ...base, id: 'house-strict', title: 'House strict', extends: 'house', done: { proof: 'checks' } };
  const grandchild = { ...child, id: 'house-stricter', extends: 'house-strict' };
  const { methods, refused } = here(base, child, grandchild);
  assert.ok(methods['house-strict'], 'it extends a method of its source that extends a built-in only');
  assert.deepEqual(refused.map((one) => one.code), ['method-extends-chain']);
  assert.deepEqual(refusedCodes({ ...base, extends: undefined }), ['method-invalid'], 'a method alone names every block');
  const twice = here(base, { ...base, title: 'House again' });
  assert.deepEqual(twice.refused.map((one) => one.code), ['method-id-taken', 'method-id-taken']);
});
