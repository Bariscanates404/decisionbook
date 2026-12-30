// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A finding's evidence files sit in the store beside its plan: the manifest's seal covers them, so the verbs alone write them, and close
// counts none of them, neither in the work's lines nor in its files.
const test = require('node:test');
const assert = require('node:assert/strict');
const { creditedOf, closedOf } = require('../../core/close.cjs');
const { linesFlow } = require('../../core/flow.cjs');
const { evidenceFolder } = require('../../contracts/bug.cjs');
const { sealed } = require('../../package.json').atlasbound;

const EVIDENCE = `${evidenceFolder('2026-12-10-cart', 'bug-3f9a2')}/app.log`;

test('close counts no evidence file: the lines and files of the work leave the store out, the plan\'s findings with it', () => {
  assert.deepEqual(linesFlow([{ lines: { 'src/cart.js': [3, 1], [EVIDENCE]: [40, 0], '.decisionbook/2026-12-10-cart.jsonl': [5, 0] } }]),
    { added: 3, removed: 1 });
  const view = { id: '2026-12-10-cart', links: [{ rel: 'plans', to: 'file:src/**' }], items: [], decisions: [] };
  const line = [{ sha: 'c1', subject: 'cart total', body: '', files: ['src/cart.js', EVIDENCE] }];
  const closed = closedOf(view, creditedOf(view, { line }), { count: line.length });
  assert.deepEqual([closed.files, closed.unplanned], [['src/cart.js'], undefined]);
});

test('the evidence folder sits under a path the manifest seals, so the verbs alone write a finding\'s files', () => {
  assert.ok(sealed.some((prefix) => EVIDENCE.startsWith(prefix)), `${EVIDENCE} under none of ${sealed.join(', ')}`);
});
