// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The matchers kept, one per glob: a server that is asked of ever new paths keeps no more than so many, and answers the same after it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { covering, globCovers } = require('../../base/glob.cjs');
const { matchersMost } = require('../../base/bounds.json');

test('a matcher is made once and kept, the table is emptied once it is full, and the answers stay the same after it', () => {
  const answers = () => [globCovers('src/**', 'src/a/b.js'), globCovers('src/**', 'srcs/b.js'), globCovers('src/*.js', 'src/a.js')];
  const before = answers();
  const kept = covering('src/**');
  assert.equal(covering('src/**'), kept);
  for (let made = 0; made < matchersMost; made += 1) covering(`src/file-${made}.js`);
  assert.notEqual(covering('src/**'), kept, 'the table was emptied');
  assert.deepEqual([kept('src/a/b.js'), answers()], [true, before]);
  assert.deepEqual(before, [true, false, true]);
});
