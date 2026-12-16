// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The verb of every code that answers a write or a turn's end, said here a second time on purpose: no code changes its verb, and no
// deny becomes an ask or an allow, without this table changing with it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { isCode } = require('../../contracts/codes.cjs');
const TABLE = require('../../contracts/verdicts.json');
const { verdictBy, personsOnly, gravestOf, ladder, firstHeld } = require('../../contracts/verdicts.cjs');

const VERBS = {
  write: {
    deny: ['plan-none', 'record-invalid', 'plan-draft-here', 'plan-lost', 'plan-other-task', 'plan-unmerged', 'plan-conflict', 'plan-yes-taken',
      'ready-contract-term-unnamed', 'plan-contract-unread', 'plan-method-moved', 'method-model-below', 'method-skill-unloaded', 'bughunt-skill-unloaded', 'plan-not-critical', 'plan-outgrown', 'shell-host-env',
      'method-sealed', 'issue-skill-unloaded', 'issue-unrecorded', // an issue for a bug: the skill first, a built body
      'contract-finding-code'],
    person: ['policy-unreadable', 'policy-narrowed', 'guarded-person', 'plan-not-here', 'plan-outside', 'promise-unkept', 'plan-out-of-scope',
      'shell-unplaced'],
    ask: ['whose-unproven'],
    allow: ['gate-off', 'gate-not-protected', 'gate-not-write-tool', 'gate-in-scope', 'shell-no-write', 'shell-allowed'],
  },
  stop: { deny: ['stop-unrecorded', 'stop-unrelayed', 'stop-unproven', 'stop-review-fix', 'stop-review-person', 'stop-unclosed',
    'finding-unrecorded', 'finding-unproven', 'finding-ask-person', 'finding-evidence-missing', 'issue-unchecked', 'hud-covers-mark', // the finding gates
    'runner-answer', 'runner-model', 'runner-unread', 'proof-unsound', 'stop-screen-blocked'], // the screen runner's stop, and a turn's end after a run that could not finish
  allow: ['stop-clean', 'stop-repeat', 'gate-off', 'policy-unreadable', 'finding-asked'] },
};
const ASKING = ['default', 'acceptEdits', 'plan', undefined]; // the modes in which the host puts an ask to a person
const UNSEEN = ['bypassPermissions', 'dontAsk'];
const verbRows = (on) => Object.entries(VERBS[on]).flatMap(([verb, codes]) => codes.map((code) => [code, verb]));

test('every code keeps its verb in every permission mode; only what is the person\'s denies where no one is asked', () => {
  for (const on of ['write', 'stop']) {
    const said = (mode) => verbRows(on).map(([code]) => [code, verdictBy(on, code, {}, mode).verdict]);
    for (const mode of ASKING) assert.deepEqual(said(mode), verbRows(on).map(([code, verb]) => [code, verb === 'person' ? 'ask' : verb]), `${on} ${mode}`);
    for (const mode of UNSEEN) assert.deepEqual(said(mode), verbRows(on).map(([code, verb]) => [code, verb === 'person' ? 'deny' : verb]), `${on} ${mode}`);
  }
  assert.deepEqual([...verbRows('write').map(([code]) => code).filter(personsOnly)].sort(), [...VERBS.write.person].sort());
});

test('the table holds exactly these codes, each once under one verb, each a code DecisionBook words', () => {
  for (const on of ['write', 'stop']) {
    const tabled = Object.entries(TABLE[on]).flatMap(([verb, codes]) => codes.map((code) => [code, verb])).sort();
    assert.deepEqual(tabled, verbRows(on).sort(), on);
    assert.equal(new Set(tabled.map(([code]) => code)).size, tabled.length, `${on}: a code under two verbs`);
    assert.deepEqual(tabled.map(([code]) => code).filter((code) => !isCode(code)), [], `${on}: a code with no words`);
  }
  assert.deepEqual(TABLE.rank, ['deny', 'ask', 'allow']);
});

test('a verdict is its verb, its code and what it names; a code the table does not hold is thrown, never passed', () => {
  assert.deepEqual(verdictBy('write', 'plan-outside', { file: 'a.js', plan: 'p1' }, 'default'), { verdict: 'ask', code: 'plan-outside', file: 'a.js', plan: 'p1' });
  assert.deepEqual(verdictBy('stop', 'stop-unclosed', { plan: 'p1', reason: 'r' }), { verdict: 'deny', code: 'stop-unclosed', plan: 'p1', reason: 'r' });
  assert.deepEqual(verdictBy('stop', 'policy-unreadable', {}, 'bypassPermissions'), { verdict: 'allow', code: 'policy-unreadable' }, 'a Stop holds nothing while the policy does not read');
  for (const [on, code] of [['write', 'stop-clean'], ['stop', 'plan-none'], ['write', 'no-such-code']]) {
    assert.throws(() => verdictBy(on, code), TypeError, `${on} ${code}`);
    assert.throws(() => ladder(on, [{ code, holds: () => true }]), TypeError, `a ladder naming ${on} ${code}`);
  }
});

test('of several verdicts the gravest stands, the first of it; a ladder answers with its first rung that holds', () => {
  const [allow, ask, deny, later] = [{ verdict: 'allow', code: 'a' }, { verdict: 'ask', code: 'b' }, { verdict: 'deny', code: 'c' }, { verdict: 'deny', code: 'd' }];
  assert.deepEqual([gravestOf([allow, ask, deny, later]), gravestOf([allow, ask]), gravestOf([allow]), gravestOf([])], [deny, ask, allow, null]);
  const rungs = ladder('write', [{ code: 'plan-none', holds: (at) => at.none, why: (at) => at.why }, { code: 'gate-in-scope', holds: () => true, plan: (at) => at.id }]);
  assert.deepEqual([firstHeld(rungs, { none: true, why: 'w' }), firstHeld(rungs, { none: false, id: 'p1' }), firstHeld(rungs.slice(0, 1), { none: false })],
    [{ code: 'plan-none', plan: null, why: 'w' }, { code: 'gate-in-scope', plan: 'p1', why: undefined }, null]);
});
