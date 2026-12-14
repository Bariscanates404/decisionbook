// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The bug hunt and a review step read an agent's answer by one grammar: a tag said once (TREE, VERDICT) said again is named and the first
// counts in the hunt, no answer in a review; a retraction in a last line never passes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { huntRead } = require('../../core/hunt.cjs');
const { reviewRead } = require('../../core/review.cjs');

const twice = (read) => read.problems.filter((line) => line.includes('said again'));
const E2E = { e2e: { oracles: [], blocked: 0, house: [] } }; // the hunt runs on a plan that writes end-to-end tests: here, none owed

test('a hunt that says TREE touched, then untouched, or FIX, then PASS, is named and its first word counts', () => {
  const tree = huntRead('TREE: touched\nTREE: untouched\nVERDICT: PASS', E2E);
  assert.deepEqual(twice(tree), ['line 2 TREE: said again; an answer says it once, and its first counts']);
  assert.ok(tree.problems.some((line) => line.startsWith('TREE is touched')), tree.problems.join(' | '));
  const verdict = huntRead('- **VERDICT:** FIX\nVERDICT: PASS\nTREE: untouched', E2E);
  assert.deepEqual([twice(verdict), verdict.verdict], [['line 2 VERDICT: said again; an answer says it once, and its first counts'], 'fix']);
});

test('a review that says FIX, then PASS, is no answer; one VERDICT reads, behind a list mark too', () => {
  assert.equal(reviewRead('VERDICT: fix\nVERDICT: pass').verdict, null);
  assert.equal(reviewRead('VERDICT: pass\nVERDICT: fix').verdict, null);
  assert.deepEqual(reviewRead('FINDING: important | a.js:1 | x\n- VERDICT: fix'), { verdict: 'fix', important: 1, minor: 0, kept: 0, broken: 0 });
});

test('a hunt answer whose finding line does not read is no pass, whatever its VERDICT; a plain MINOR holds nothing', () => {
  const verdictOf = (severity) => huntRead(`LENS: runtime | agent | 1\nFINDING: ${severity} | product-bug | wrong | src/a.js | cut off\nTREE: untouched\nVERDICT: PASS`,
    E2E).verdict;
  assert.deepEqual(['IMPORTANT', 'IMPORT', 'MINOR'].map(verdictOf), ['fix', 'fix', 'pass']);
});
