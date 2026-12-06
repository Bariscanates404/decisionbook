// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The address of a file at a commit as one link: written from the fields only when the link reads back as exactly those fields.
const test = require('node:test');
const assert = require('node:assert/strict');
const { source: { linkOf, linkParts } } = require('@atlasbound/kit');

const SOURCE = { host: 'git.example.invalid', owner: 'shop', repo: 'orders-api', commit: 'a'.repeat(40), path: '.treaty/provided/orders/ct-batch.jsonl' };

test('an address in its forms is one link, nothing encoded, and the link reads back as the same fields', () => {
  const link = linkOf({ ...SOURCE, digest: `sha256:${'0'.repeat(64)}` });
  assert.equal(link, `https://git.example.invalid/shop/orders-api/blob/${SOURCE.commit}/.treaty/provided/orders/ct-batch.jsonl`);
  assert.deepEqual(linkParts(link), SOURCE);
});

test('an address with a field outside its form has no link', () => {
  const off = { host: 'git.example.invalid:8443', owner: 'shop/extra', repo: '..', commit: 'A'.repeat(40), path: 'notes/../ct.jsonl' };
  for (const [field, value] of Object.entries(off)) assert.equal(linkOf({ ...SOURCE, [field]: value }), null, field);
  assert.equal(linkOf({ ...SOURCE, host: 'token@git.example.invalid' }), null, 'a user in the host');
  assert.equal(linkOf({ ...SOURCE, path: 'ct.jsonl?ref=main' }), null, 'a query in the path');
  assert.equal(linkOf({ host: null, owner: null, repo: null, commit: SOURCE.commit, path: SOURCE.path }), null, 'a file of this repository has no host');
});
