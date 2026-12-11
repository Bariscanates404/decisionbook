// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/e2e's helper module, the pieces more than one of its judgements reads: whether a plan writes end-to-end tests, its oracles,
// the decision that names its feature or its users, the roles its users hold, the oracles READY refuses or an answer must cover, whether
// an oracle is grounded, and the house rules its research read.
const { isLive, isTheirs } = require('../contracts/line.cjs');
const { e2e: E2E } = require('../contracts/method.json');
const { saysWhy } = require('../contracts/bug.cjs');
const { AT } = require('./hunt.helpers.cjs');

const HOUSE = 'house.';

/** Whether plan `v` runs a method that writes end-to-end tests. */
const isE2e = (v) => v.method?.method?.tests?.mode === 'e2e';
/** Plan `v`'s oracles: its checks of how e2e. */
const oraclesOf = (v) => v.checks.filter((c) => c.how === 'e2e');
/** How plan `v` stands on the feature under test (the newest decision keyed e2e.feature that stands: as the plan's own records hold
 * it, no state read yet, or live): `read` (plan:<id>, a plan this plan's sessions showed in full), `unread` (plan:<id> never shown),
 * `searched` (issue:<ref> <base>..<head>, with a run of `decisionbook find` or `decisionbook show file:` this plan's sessions really made
 * and what it found recorded),
 * `unsearched` (no such run), `unnamed` (no decision of the form). */
// the search really ran in one of the plan's sessions (its receipt, kept by the verb itself), and what it found is recorded: the AI's own
// two strings alone are no search
const searchRan = (v) => Boolean(v.receipts?.searched) && v.research.some((r) => r.tool === 'run'
  && /\bdecisionbook (find|show file:)/u.test(r.asked ?? '') && String(r.answer ?? '').trim());
function featureState(v) {
  const value = String(v.decisions.findLast((d) => d.key === E2E.feature && (d.state === undefined || isLive(d)))?.value ?? '');
  const plan = /^plan:(\S+)/u.exec(value);
  // another plan than this one (its own id names no feature), shown in one of its sessions
  if (plan) return plan[1] !== v.id && (v.receipts?.shown ?? []).includes(plan[1]) ? 'read' : 'unread';
  if (!/^issue:\S+\s+\S+\.\.\S+(\s|$)/u.test(value)) return 'unnamed';
  return searchRan(v) ? 'searched' : 'unsearched';
}
/** The roles plan `v`'s test users hold, from the person's own decision keyed contracts/method e2e.users (its value: each role, or
 * "<role>: <how it signs in>", apart by commas or semicolons), lower case; no such decision: null. */
function userRolesOf(v) {
  const users = v.decisions.findLast((d) => d.key === E2E.users && (d.state === undefined || isLive(d)) && isTheirs(d));
  return users ? String(users.value).split(/[,;\n]/u).map((one) => one.split(':')[0].trim().toLowerCase()).filter(Boolean) : null;
}
/** The oracles of `v` that need a role no test user holds and say no reason they are blocked: what READY refuses. */
const unblockedMissing = (v, roles = userRolesOf(v) ?? []) => oraclesOf(v).filter((c) => c.user && !roles.includes(c.user.toLowerCase())
  && !saysWhy(c.blocked));
/** The oracles of `v` an answer must cover: every one not blocked up front. */
const liveOracles = (v) => oraclesOf(v).filter((c) => !saysWhy(c.blocked));
/** Whether an oracle names where it comes from and the line of code it rests on. */
const grounded = (c) => Boolean(String(c.from ?? '').trim()) && AT.test(c.rests ?? '');
/** The house rules plan `v`'s research read (`read`: its research that counts, core/ready readResearch): topic -> the record. */
const houseOf = (read) => Object.fromEntries(read.filter((r) => String(r.settles ?? '').startsWith(HOUSE))
  .map((r) => [r.settles.slice(HOUSE.length), r]).filter(([topic]) => E2E.house.includes(topic)));

module.exports = { E2E, isE2e, oraclesOf, featureState, userRolesOf, unblockedMissing, liveOracles, grounded, houseOf };
