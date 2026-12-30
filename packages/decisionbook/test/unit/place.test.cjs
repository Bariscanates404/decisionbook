// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Which branch an open plan is the work of, as a table of facts: `main` is where it was opened, `HEAD` the branch asked from, `other` one
// that carries it. contract/follows walks the same rule on real repositories.
const test = require('node:test');
const assert = require('node:assert/strict');
const { branchByFacts } = require('../../core/place.cjs');

/** Where the rule puts a plan of these `facts`, each handed only when it asks. -> [branch, the facts it took] */
function ledTo({ here = 'HEAD', hasFirst = true, hasStart = true, ...facts }) {
  const known = { here, openedOn: 'main', hasFirst, hasStart };
  const took = [];
  for (;;) {
    const { branch, ask } = branchByFacts(known);
    if (!ask) return [branch, took.join(' ')];
    took.push(ask);
    known[ask] = facts[ask] ?? false;
  }
}

test('a plan opened on HEAD\'s branch stays there, unless another branch carries it and this one holds none of it', () => {
  const home = { here: 'main' };
  assert.deepEqual(ledTo(home), ['main', 'carrier']);
  assert.deepEqual(ledTo({ ...home, carrier: 'other' }), ['other', 'carrier isFirstHolding']);
  assert.deepEqual(ledTo({ ...home, carrier: 'other', isFirstHolding: true })[0], 'main');
});

test('a plan opened on another branch follows its work to HEAD\'s, and is that one\'s alone once it carries the record too', () => {
  assert.deepEqual(ledTo({}), ['main', 'isAfter'], 'HEAD does not start after it: nothing else is asked');
  const after = { isAfter: true };
  assert.equal(ledTo(after)[0], 'HEAD', 'no work anywhere yet: the branch made for it');
  assert.equal(ledTo({ ...after, carrier: 'other' })[0], 'other');
  assert.equal(ledTo({ ...after, isFirstHolding: true })[0], 'main');
  assert.equal(ledTo({ ...after, isOnLine: true, isFirstHolding: true })[0], 'main', 'both hold work of it, and the record is not here');
  assert.equal(ledTo({ ...after, isOnLine: true, isFirstHolding: true, isRecordOnLine: true })[0], 'HEAD');
  assert.equal(ledTo({ ...after, isOnLine: true, isFirstHolding: true, isTaken: true })[0], 'HEAD', 'a squash of a branch gone here');
});

test('a plan whose first branch is gone is HEAD\'s only where HEAD\'s own line alone holds it, or no commit holds anything of it', () => {
  const gone = { hasFirst: false, isAfter: true };
  assert.equal(ledTo(gone)[0], 'HEAD', 'a branch renamed');
  assert.equal(ledTo({ ...gone, isOnLine: true })[0], 'HEAD');
  for (const fact of ['isShared', 'isMergedIn']) assert.equal(ledTo({ ...gone, isOnLine: true, [fact]: true })[0], 'main', fact);
  assert.equal(ledTo({ ...gone, isRecordKept: true })[0], 'main');
  assert.equal(ledTo({ ...gone, carrier: 'other', isRecordKept: true })[0], 'other');
});

test('a plan whose record names no commit it began on is never placed by the commits of its files', () => {
  const startless = { hasFirst: false, hasStart: false, isAfter: true, isOnLine: true };
  assert.deepEqual([ledTo(startless), ledTo({ ...startless, isRecordKept: true })], [['HEAD', 'isAfter isRecordKept'], ['main', 'isAfter isRecordKept']]);
  assert.equal(ledTo({ ...startless, here: null, isAfter: false })[0], 'main', 'from no branch: where it was opened');
});
