// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The conditions of READY over a plan that is READY already, on plans folded and told as every reader gets them: what holds one and in
// which order it is said, what is asked of it again, when it covers no edit for the level it grew to, when it is stored as READY again; and
// which decision of a key counts as the person's.
const test = require('node:test');
const assert = require('node:assert/strict');
const { testing: { memoryFs } } = require('@atlasbound/kit');
const { foldPlan } = require('../../core/fold.cjs');
const { webOf } = require('../../core/web.cjs');
const { gateVerdict } = require('../../core/gate.cjs');
const { heldCauses, readyAgain } = require('../../core/rubric.cjs');
const { browserNeed, BROWSER } = require('../../core/check.cjs');
const { featureState, userRolesOf } = require('../../core/e2eplan.cjs');
const { methodOf } = require('../../core/method.cjs');
const { skipOf, owes } = require('../../core/reviewsteps.cjs');
const { methodsHere } = require('../../steps/method.cjs');
const { onSecond } = require('../../contract/world.cjs');

const FILE = 'src/report/export.js';
const plannedAs = (file, more = {}) => ({ t: 'link', rel: 'plans', to: `file:${file}`, why: 'the export', at: onSecond(2), ...more });
const theirs = (key, value, more = {}) => ({ t: 'decision', key, value, why: 'their rule', by: 'Amy', said: `it is ${value}`, at: onSecond(5), ...more });
const METHODS = methodsHere({ fs: memoryFs({}) });
/** The one plan of `records` after its plan record, READY at `level` where it says so, as every reader is told it (`here`: what was read). */
function judgedWeb(records, { level = 'normal', here = {}, policy = {} } = {}) {
  const plan = foldPlan([{ t: 'plan', id: 'p1', branch: 'main', head: 'h0', title: 'Export rows', why: 'slow', success: 'it finishes', kind: 'feature', level, at: onSecond(1) }, ...records]);
  const receipts = { read: [], there: [], pins: [], asked: [], sources: { cards: [] }, methods: METHODS, ...here };
  return webOf([plan], policy, {}, { p1: receipts });
}
const judgedView = (...given) => judgedWeb(...given).views[0];
const YES = { t: 'confirm', by: 'Amy', said: 'yes, go ahead', at: onSecond(3) };
const readyAt = (level, more = {}) => ({ t: 'ready', head: 'h0', scope: [FILE], level, at: onSecond(4), ...more });
const pin = (name, state, terms = []) => ({ key: `k-${name}`, terms, seen: {}, reading: { pin: name, state, code: 'contract-verified', source: {}, revision: 'r1' } });

test('what holds a READY plan is said in one order: what waits for the person, then for a record, then for ready', () => {
  const records = [plannedAs(FILE), YES, readyAt('critical', { relied: [{ key: 'k-old', pin: 'old' }] }), theirs('export.a', 'one'), theirs('export.a', 'two', { at: onSecond(6), revises: [] }),
    { t: 'question', q: 'Q1', text: 'which?', blocking: true, supersedes: ['p0/k'], at: onSecond(7) }, { t: 'later', answers: 'Q1', by: 'Amy', said: 'later', at: onSecond(8) },
    theirs('export.b', 'kept', { at: onSecond(9), keeps: ['p0/k'] })];
  const view = judgedView(records, { level: 'critical', here: { pins: [pin('new', 'verified', ['tm-tax'])] } });
  const causes = heldCauses(view);
  assert.deepEqual(causes.map((cause) => cause.code), ['plan-conflict', 'ready-open-question', 'plan-yes-taken', 'ready-contract-term-unnamed',
    'plan-contract-unread', 'plan-method-moved']);
  assert.deepEqual(causes.map((cause) => Boolean(cause.why)), [true, true, false, true, true, true], 'each names what holds it but a yes taken back by a keep');
});

test('a plan whose level rose past its READY covers no edit until ready records it there; an AI\'s link raises none', () => {
  const joined = 'src/billing/fee.js';
  const code = (records, { unmet, policy = {} } = {}) => {
    const web = judgedWeb([plannedAs(FILE), YES, readyAt('micro'), ...records], { level: 'micro', policy });
    const views = web.views.map((view) => ({ ...view, method: null, ...(unmet && { unmet }) }));
    return gateVerdict({ protect: ['src/**'], danger: policy.danger ?? [], file: FILE, person: null, branch: 'main', web: { ...web, views },
      items: { lost: [], unread: [] }, trusted: () => true, ours: () => true, forbidden: () => false, session: () => ({ model: {}, skills: [] }), mode: 'default' }).code;
  };
  const theirYes = plannedAs(joined, { by: 'Amy', at: onSecond(6) });
  assert.equal(code([theirYes]), 'plan-outgrown', 'a risk area their yes to the gate added: critical work now');
  assert.equal(code([theirYes], { unmet: [] }), 'plan-outgrown', 'the rows of that level hold: held until ready records it at that level');
  assert.equal(code([plannedAs(joined, { at: onSecond(6) })]), 'gate-in-scope', 'the AI\'s link moves no level under the yes it stands on');
  assert.equal(code([], { policy: { risk: ['report'] } }), 'plan-outgrown', 'one of its own files the policy names a risk since');
  assert.equal(code([theirYes, plannedAs('src/keys/a.js', { at: onSecond(7) })], { policy: { danger: ['src/keys/**'] } }), 'gate-in-scope', 'a danger path no yes covers is asked apart');
});

test('a source its work must look in is asked of a READY plan only at a higher level, as what it read is', () => {
  const card = { id: 'rules', name: 'Rules', product: 'Confluence', where: 'the space', holds: 'the rules', always: true, via: 'url' };
  const asked = (level, readyLevel) => judgedView([plannedAs(FILE), YES, readyAt(readyLevel)], { level, here: { sources: { cards: [card] } } }).unmet.map((row) => row.id)
    .filter((id) => ['research', 'sources'].includes(id));
  assert.deepEqual([asked('normal', 'normal'), asked('critical', 'critical')], [[], []]);
  const grown = judgedView([plannedAs(FILE), YES, readyAt('micro'), plannedAs('src/billing/fee.js', { by: 'Amy', at: onSecond(6) })], { level: 'micro', here: { sources: { cards: [card] } } });
  assert.deepEqual(grown.unmet.map((row) => row.id).filter((id) => ['research', 'sources'].includes(id)), ['research', 'sources']);
});

test('a READY plan that holds the rows of another level is stored as READY again; one as it was is not', () => {
  const standing = judgedView([plannedAs(FILE), YES, readyAt('micro')], { level: 'micro' });
  const grown = judgedView([plannedAs(FILE), YES, readyAt('micro'), plannedAs('src/billing/fee.js', { by: 'Amy', at: onSecond(6) })], { level: 'micro' });
  assert.deepEqual([readyAgain(standing), readyAgain({ ...grown, method: null })], [false, true]);
});

test('the decision of a key that counts is the last that stands, the person\'s where theirs is asked, never one replaced', () => {
  const ai = (key, value, more = {}) => ({ ...theirs(key, value, more), by: 'ai', said: undefined });
  const own = (ref, second) => ({ at: onSecond(second), supersedes: [`p1/${ref}`] });
  const picked = (records) => methodOf(METHODS, {}, judgedView(records)).id;
  assert.deepEqual([picked([theirs('plan.method', 'critical')]), picked([ai('plan.method', 'critical')]), picked([theirs('plan.method', 'critical'), theirs('plan.method', 'standard', own('plan.method', 6))])],
    ['critical', 'standard', 'standard']);
  const roles = (records) => userRolesOf(foldPlan([{ t: 'plan', id: 'p1', at: onSecond(1) }, ...records]));
  assert.deepEqual([roles([theirs('e2e.users', 'viewer'), theirs('e2e.users', 'admin', { at: onSecond(6) })]), roles([ai('e2e.users', 'viewer')])], [['admin'], null]);
  const feature = (...values) => featureState(foldPlan([{ t: 'plan', id: 'p1', at: onSecond(1) }, ...values.map((value, i) => ai('e2e.feature', value, { at: onSecond(5 + i) }))]));
  assert.deepEqual([feature('plan:p0', 'the cart'), feature('the cart', 'plan:p0')], ['unnamed', 'unread'], 'the newest of the key, whoever\'s');
  const asks = (browser, records) => browserNeed({ ...judgedView(records), method: { method: { done: { browser } } } }, ['src/ui/cart.tsx']);
  const [none, back] = [ai('done.browser', 'none'), ai('done.browser', 'here', { at: onSecond(6) })];
  assert.deepEqual([asks('when-ui', [none]), asks('required', [none]), asks('required', [theirs('done.browser', 'none')]), asks('when-ui', [none, back])], ['none', BROWSER, 'none', BROWSER]);
  const asked = (records) => skipOf(judgedView(records), { step: 'decisions-diff', by: 'agent', when: 'asked' });
  const ask = theirs('review.ask', 'decisions-diff', { said: 'run decisions-diff' });
  assert.deepEqual([asked([ask]), asked([ai('review.ask', 'decisions-diff')]), asked([ask, theirs('review.ask', 'none', own('review.ask', 6))])], [null, 'unasked', 'unasked']);
  const settled = (records) => !owes(judgedView(records), 't1')([{ step: 'decisions-diff', by: 'person' }, 1]);
  const done = theirs('review.person', 'seen');
  assert.deepEqual([settled([done]), settled([ai('review.person', 'seen')]), settled([done, { t: 'aside', by: 'Amy', said: 'set it aside', at: onSecond(7) }])], [true, false, false],
    'a decision of a plan set aside before it was READY stands no more');
});
