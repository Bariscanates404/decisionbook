// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// what a schema tells is what is checked: a typed array told as a string could never pass the shape that follows it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createValidate } = require('../../index.cjs');

const shapes = { Shelf: { id: 'str', files: 'str[]', notes: 'str[]?', counts: 'int[]', tags: 'str{}', items: 'arr', seen: 'int?' } };
const validate = createValidate({ shapes, enums: {}, refuse: {}, isCode: () => true });

test('a typed array is told as an array of its type, required or not; a plain field stays as it was', () => {
  const { properties, required } = validate.jsonSchema('Shelf');
  assert.deepEqual(properties.files, { type: 'array', items: { type: 'string' } });
  assert.deepEqual(properties.notes, { type: 'array', items: { type: 'string' } });
  assert.deepEqual(properties.counts, { type: 'array', items: { type: 'integer' } });
  assert.deepEqual(properties.id, { type: 'string' });
  assert.deepEqual(properties.items, { type: 'array' });
  assert.deepEqual(properties.seen, { type: 'integer' });
  assert.deepEqual(required, ['id', 'files', 'counts', 'tags', 'items']);
});

test('a typed map is told as an object, never as its value type', () => {
  assert.deepEqual(validate.jsonSchema('Shelf').properties.tags, { type: 'object', additionalProperties: { type: 'string' } });
});

test('an answer written to the told schema passes the check that follows it', () => {
  const told = { id: 'a', files: ['x/**'], counts: [1], tags: { a: 'b' }, items: [] };
  assert.equal(validate.refusal('Shelf', told), null);
});

const placed = createValidate({ enums: {}, refuse: {}, isCode: () => true, shapes: {
  Shared: { module: 'name', at: 'Place', also: 'Place[]', kept: 'hostRepository?' },
  Place: { host: 'gitHost', owner: 'hostName', repo: 'hostName', commit: 'commit', path: 'recordsPath' } } });
const PLACE = { host: 'git.shop.invalid', owner: 'shop', repo: 'core.v2', commit: 'c0ffee'.padEnd(40, '0'), path: 'docs/contracts/price.jsonl' };

test('a file on a Git host is named by closed forms: no user, port, dot step, short commit or other kind of file passes', () => {
  assert.deepEqual(placed.problems('Place', PLACE), []);
  const bad = { host: ['Git.Shop.invalid', 'git.shop.invalid:8443', 'someone@git.shop.invalid', '203.0.113.7', '-x.invalid', 'git.shop.invalid/x', ''],
    owner: ['..', '.', 'shop/core', 'shop core', ''], repo: ['..', 'core?ref=x', 'core#a'], commit: ['c0ffee0', 'C0FFEE'.padEnd(40, '0'), 'HEAD', 'main'],
    path: ['../price.jsonl', 'docs/../price.jsonl', './price.jsonl', '/price.jsonl', 'docs//price.jsonl', 'docs/price.md', 'docs/price.jsonl?raw=1',
      'docs/pri ce.jsonl', `${'d/'.repeat(254)}price.jsonl`, 'https://git.shop.invalid/price.jsonl'] };
  for (const [field, values] of Object.entries(bad)) {
    for (const value of values) assert.deepEqual(placed.problems('Place', { ...PLACE, [field]: value }).length, 1, `${field} ${value}`);
  }
  for (const name of ['booking', 'ct-price', 'a.b_c-9']) assert.deepEqual(placed.problems('Shared', { module: name, at: PLACE, also: [] }), []);
  for (const name of ['', '-x', 'a/b', 'a b', 'x'.repeat(65)]) assert.equal(placed.problems('Shared', { module: name, at: PLACE, also: [] }).length, 1, name);
  assert.equal(placed.problems('Shared', { module: 'm', at: PLACE, also: [], kept: 'shop' }).length, 1);
});

test('a record that is exactly its keys names each key it holds beyond its shape and each it lacks, at any depth', () => {
  const whole = { module: 'booking', at: PLACE, also: [PLACE], kept: null };
  assert.deepEqual(placed.strays('Shared', whole), []);
  const { commit, ...short } = PLACE;
  assert.deepEqual(placed.strays('Shared', { module: 'booking', at: { ...PLACE, url: 'x' }, also: [short, { ...PLACE, token: commit }], note: 1 }),
    ['Shared.note', 'Shared.kept', 'Place.url', 'Place.commit', 'Place.token']);
  assert.deepEqual(placed.problems('Shared', { ...whole, note: 1 }), [], 'a reader that never asks still ignores a key it does not know');
});
