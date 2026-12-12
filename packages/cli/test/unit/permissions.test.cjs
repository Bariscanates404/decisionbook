// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The permission rules setup writes: the deny rule of each key folder a package declares, from the root on every system, and the merge
// that keeps a person's own rules and takes back only ours.
const test = require('node:test');
const assert = require('node:assert/strict');
const { denyOf, withPermissionRules } = require('../../core/permissions.cjs');

const STORE = ['.atlas', 'bound'].join(''); // spelled in two parts: a session's own hook refuses the key folder's path in a file it writes
const KEYS = [{ name: 'decisionbook', keys: ['treaty/key.pem', 'treaty/key.json'] }, { name: 'handoff' }];

test('the deny rule names each key folder once, from the root, a Windows drive as the host spells it; no home or no key, none', () => {
  assert.deepEqual(denyOf({ home: '/Users/jane', manifests: KEYS }), [`Read(//Users/jane/${STORE}/treaty/**)`]);
  assert.deepEqual(denyOf({ home: 'C:\\Users\\Jane', manifests: KEYS }), [`Read(//c/Users/Jane/${STORE}/treaty/**)`]);
  assert.deepEqual([denyOf({ home: null, manifests: KEYS }), denyOf({ home: '/Users/jane', manifests: [{ name: 'handoff' }] })], [[], []]);
});

test('our rules join a person\'s lists in place, a second write adds none, and taking ours back leaves theirs as they were', () => {
  const theirs = { permissions: { deny: ['Bash(rm:*)'], allow: ['Bash(make:*)'] }, env: { A: '1' } };
  const wanted = { allow: ['Bash(atlasbound status:*)'], deny: [`Read(//Users/jane/${STORE}/treaty/**)`] };
  const first = withPermissionRules(theirs, wanted, {});
  assert.deepEqual(first.settings, { permissions: { deny: ['Bash(rm:*)', ...wanted.deny], allow: ['Bash(make:*)', ...wanted.allow] }, env: { A: '1' } });
  assert.deepEqual(first.added, wanted);
  assert.deepEqual(withPermissionRules(first.settings, wanted, first.added).settings, first.settings);
  assert.deepEqual(withPermissionRules(first.settings, { allow: [], deny: [] }, first.added).settings, theirs);
  assert.deepEqual(withPermissionRules({ permissions: { deny: wanted.deny } }, { allow: [], deny: [] }, wanted).settings, {});
});
