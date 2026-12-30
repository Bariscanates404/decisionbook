// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A plan that writes end-to-end tests of a feature that exists (its method's tests.mode e2e; contracts/method `e2e`): what its
// intake holds (the feature under test, the person's own test users and roles, the house rules read from the repository, the oracles,
// each from a decision or an issue line and resting on a line of code), the part of the bug hunt's answer that judges the tests written
// (each oracle covered by an assertion or said not covered with why, each new assertion's mutant, each house rule kept), and what a close
// counts of it. An oracle that needs a role no test user has is blocked up front, with its reason, never found so in the hunt.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { ofKind } = require('../contracts/line.cjs');
const { MUTANTS, needsUnmet, tallyOf } = require('./answer.cjs');
const { citedPlace } = require('../base/words.cjs');
const { BUG, saysWhy } = require('../contracts/bug.cjs');
const { HOUSE, E2E, isE2e, oraclesOf, featureState, userRolesOf, unblockedMissing, liveOracles, grounded, houseOf
} = require('./e2eplan.cjs');

// `<file:line> <the change>`: a planted change and where it is
const isChange = (text = '') => citedPlace(text.split(' ')[0]) !== null && text.includes(' ');

/** READY's e2e rows (contracts/rubric e2e-*), each as `holds` and the records still missing: [ai, person] blanks, core/rubric's fill. */
const E2E_JUDGES = {
  'e2e-feature': {
    holds: (v) => ['read', 'searched'].includes(featureState(v)) && ofKind(v, 'non-goal').length > 0,
    says: (v) => ({ feature: featureState(v) }),
    missing: (v) => [[...(['read', 'searched'].includes(featureState(v)) ? []
      : [{ t: 'decision', key: E2E.feature, value: '', why: '', whose: 'assumed' }]),
    ...(ofKind(v, 'non-goal').length ? [] : [{ t: 'item', kind: 'non-goal', text: '' }])], []],
  },
  'e2e-users': {
    holds: (v) => Boolean(userRolesOf(v)) && !unblockedMissing(v).length,
    says: (v) => ({ blockedNeeded: unblockedMissing(v).map((c) => `${c.id} (${c.user})`) }),
    missing: (v) => {
      if (userRolesOf(v)) return [[], []];
      const q = v.questions.find((one) => one.decides === E2E.users);
      return q ? [[], [{ t: 'decision', key: E2E.users, value: '', why: '', whose: '', said: '', answers: q.q }]]
        : [[{ t: 'question', q: '', text: '', decides: E2E.users, whyNotCode: '', proposal: '', blocking: true }], []];
    },
  },
  'e2e-house': {
    holds: (v, read) => E2E.houseNeeds.every((topic) => houseOf(read)[topic]),
    says: (v, read) => ({ houseNeeded: E2E.houseNeeds.filter((topic) => !houseOf(read)[topic]) }),
    missing: (v, read) => [E2E.houseNeeds.filter((topic) => !houseOf(read)[topic]).map((topic) => ({ t: 'research', tool: 'read', asked: '',
      answer: '', source: '', settles: `${HOUSE}${topic}` })), []],
  },
  'e2e-oracles': {
    holds: (v) => oraclesOf(v).length > 0 && oraclesOf(v).every(grounded) && oraclesOf(v).some((c) => c.command),
    says: (v) => ({ ungrounded: oraclesOf(v).filter((c) => !grounded(c)).map((c) => c.id) }),
    missing: (v) => [oraclesOf(v).length ? [] : [{ t: 'check', id: '', text: '', how: 'e2e', from: '', rests: '', command: '' }], []],
  },
};

/** The e2e part of a bug hunt's answer, for plan `v`: what the answer is held to (core/hunt). -> { oracles: [id], blocked, house } */
const e2eOf = (v, read) => ({ oracles: liveOracles(v).map((c) => c.id), blocked: oraclesOf(v).length - liveOracles(v).length,
  house: Object.keys(houseOf(read)) });

// what is wrong with one e2e row of the answer (ASSERT, ORACLE, HOUSE; `c` its fields, `plan` what e2eOf holds): [why, ...]
const E2E_CHECK = {
  ASSERT: (c, plan) => needsUnmet([[c.length === 4, '4 fields'], [citedPlace(c[0]), 'the new assertion\'s file:line'],
    [plan.oracles.includes(c[1]), `an oracle of the plan: ${plan.oracles.join(', ') || WORDS.methodNone}`],
    [isChange(c[2]), '"<file:line> <the change>": the mutant made for it'], [MUTANTS.includes(c[3]), 'killed|survived|equivalent']]),
  ORACLE: (c, plan) => needsUnmet([[c.length === 3 && c[1] === 'not-covered', '"<oracle> | not-covered | <why>"'],
    [plan.oracles.includes(c[0]), `an oracle of the plan: ${plan.oracles.join(', ') || WORDS.methodNone}`],
    [saysWhy(c[2]), `why, ${BUG.bounds.reason} characters or more`]]),
  HOUSE: (c, plan) => needsUnmet([[c.length === 3, '3 fields'], [plan.house.includes(c[0]), `a house rule of the plan: ${plan.house.join(', ')}`],
    [['kept', 'broken'].includes(c[1]), 'kept|broken'], [citedPlace(c[2]), 'a file:line of the new tests']]),
};
const E2E_KEEP = {
  ASSERT: (c, into) => into.asserts.push({ oracle: c[1], mutant: c[3] }),
  ORACLE: (c, into) => into.uncovered.push(c[0]),
  HOUSE: (c, into) => into.house.push({ topic: c[0], kept: c[1] === 'kept' }),
};

/** One e2e row of the answer judged against the plan's own part (`plan`: e2eOf, empty lists where it writes no such test): the reasons it
 * does not hold, kept into `into` where it does. -> [why] | null (no e2e row) */
function e2eRow(tag, c, into, plan) {
  if (!E2E_CHECK[tag]) return null;
  const wrong = E2E_CHECK[tag](c, plan);
  if (!wrong.length) E2E_KEEP[tag](c, into);
  return wrong;
}

/** What the answer's e2e rows lack as a whole, and its e2e part: every oracle covered or said not covered, every house rule read and
 * judged; a survived mutant (a vacuous assertion) or a broken house rule asks a fix. -> { problems, fix, e2e } */
function e2eWhole(into, plan) {
  const covered = new Set(into.asserts.map((one) => one.oracle));
  const open = plan.oracles.filter((id) => !covered.has(id) && !into.uncovered.includes(id));
  const judged = new Set(into.house.map((one) => one.topic));
  const unjudged = plan.house.filter((topic) => !judged.has(topic));
  const mutants = tallyOf(into.asserts.map((one) => one.mutant));
  const broken = into.house.filter((one) => !one.kept).length;
  const problems = [...open.map((id) => filled(WORDS.e2eUncovered, { id })),
    ...unjudged.map((topic) => filled(WORDS.e2eHouseUnjudged, { topic }))];
  return { problems, fix: Boolean(open.length || unjudged.length || mutants.survived || broken),
    e2e: { assertions: into.asserts.length, covered: covered.size, uncovered: new Set(into.uncovered.filter((id) => !covered.has(id))).size,
      blocked: plan.blocked, killed: mutants.killed ?? 0, survived: mutants.survived ?? 0, equivalent: mutants.equivalent ?? 0,
      kept: into.house.length - broken, broken } };
}

/** The e2e lines of the bug hunt's pack (core/review): each oracle with where it comes from, the code it rests on and the user it needs
 * (or why it is blocked up front), each house rule with the file it was read from, then what the answer adds. */
const e2ePack = (v, read) => [...oraclesOf(v).map((c) => filled(WORDS.e2eOracle, { id: c.id, text: c.text, from: c.from ?? '', rests: c.rests ?? '',
  user: c.user ? filled(WORDS.e2eUser, { user: c.user }) : '', blocked: saysWhy(c.blocked) ? filled(WORDS.e2eBlocked, { why: c.blocked })
    : '' })),
...Object.entries(houseOf(read)).map(([topic, r]) => filled(WORDS.e2eHouse, { topic, rule: r.answer, source: r.source ?? '' })), ...WORDS.e2eAsk];

// the found-by word of a finding as the e2e numbers count it: a lens's role is the lens
const foundAs = (by) => (E2E.foundBy.includes(by) ? by : 'lens');
/** An e2e plan's close as numbers and counted words, from the newest bug hunt kept on the tree it ships (`tree`), the test files it ships
 * (`tests`) and the flakes its proof rows show (`flakes`): tests, assertions, oracles covered, not covered and blocked up front (a role no
 * test user has), mutants killed of all, flakes; each finding by its class and by what found it. None where the plan writes no e2e
 * tests. */
function e2eFlow(v, { tree, tests, flakes }) {
  if (!isE2e(v)) return { n: {}, codes: {} };
  const hunt = v.reviews.findLast((one) => one.hunt && one.tree === tree)?.hunt;
  const part = hunt?.e2e;
  const n = { e2e_tests: tests, e2e_flakes: flakes, e2e_oracles_blocked: oraclesOf(v).length - liveOracles(v).length,
    ...(part && { e2e_assertions: part.assertions, e2e_oracles_covered: part.covered, e2e_oracles_uncovered: part.uncovered,
      e2e_mutants_killed: part.killed,
    e2e_mutants: part.killed + part.survived + part.equivalent }) };
  const findings = hunt?.findings ?? [];
  const codes = { ...Object.fromEntries(Object.entries(tallyOf(findings.map((f) => f.class))).map(([word, k]) => [`e2e-class-${word}`, k])),
    ...Object.fromEntries(Object.entries(tallyOf(findings.map((f) => foundAs(f.by)))).map(([word, k]) => [`e2e-by-${word}`, k])) };
  return { n, codes };
}

module.exports = { E2E_JUDGES, e2eOf, e2eRow, e2eWhole, e2ePack, e2eFlow };
