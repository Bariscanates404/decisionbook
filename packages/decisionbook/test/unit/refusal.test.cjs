// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A coded refusal is an answer where its caller says so; anything else thrown is a fault and passes, whether the call is made now or
// awaited (base/refusal, the one owner of that rule).
const test = require('node:test');
const assert = require('node:assert/strict');
const { errors: { fail } } = require('@atlasbound/kit');
const { orRefused, awaitedOrRefused, asProblem, problemOf } = require('../../base/refusal.cjs');

const unknownPlan = () => fail('plan-unknown', 'no such plan');
const nodeErrno = () => Object.assign(new Error('gone'), { code: 'ENOENT' }); // node's own error carries a code too, and is no refusal
const typeFault = () => new TypeError('a fault');
const stoppingWith = (thrown) => () => {
  throw thrown();
};
const refusalCodeRead = (refused) => refused.code;

test('a call made now: its value, its coded refusal as the caller reads it, a fault thrown on', () => {
  assert.equal(orRefused(() => 'made', refusalCodeRead), 'made');
  assert.equal(orRefused(stoppingWith(unknownPlan), refusalCodeRead), 'plan-unknown');
  assert.throws(() => orRefused(stoppingWith(nodeErrno), refusalCodeRead), { code: 'ENOENT' });
  assert.throws(() => orRefused(stoppingWith(typeFault), refusalCodeRead), TypeError);
  assert.throws(() => orRefused(stoppingWith(unknownPlan), stoppingWith(() => fail('plan-args', 'another'))), { code: 'plan-args' });
});

test('a call that is awaited: the same, where it ends with a refusal and where it stops before it is awaited', async () => {
  assert.equal(await awaitedOrRefused(async () => 'made', refusalCodeRead), 'made');
  assert.equal(await awaitedOrRefused(async () => stoppingWith(unknownPlan)(), refusalCodeRead), 'plan-unknown');
  assert.equal(await awaitedOrRefused(stoppingWith(unknownPlan), refusalCodeRead), 'plan-unknown');
  await assert.rejects(awaitedOrRefused(async () => stoppingWith(nodeErrno)(), refusalCodeRead), { code: 'ENOENT' });
  await assert.rejects(awaitedOrRefused(stoppingWith(typeFault), refusalCodeRead), TypeError);
});

test('a refusal as a problem: its code and its detail; a judgement that refuses nothing is no problem', () => {
  assert.deepEqual(asProblem(unknownPlan()), ['plan-unknown', 'no such plan']);
  assert.deepEqual(problemOf(stoppingWith(unknownPlan)), ['plan-unknown', 'no such plan']);
  assert.deepEqual(problemOf(() => ['gap-uncited', 'src/a.js:9']), ['gap-uncited', 'src/a.js:9']);
  assert.equal(problemOf(() => false), null);
  assert.throws(() => problemOf(stoppingWith(nodeErrno)), { code: 'ENOENT' });
});
