// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. THE rules of the tests bound to contract terms: how a binding asked stands (a term's first is a session's, another the person's),
// a command that names its test file, the rows a work crosses or whose card, pin or term is gone, and each term's one state: its newest
// kept run on a tree, no test, a schema moved, another revision, bound twice, not confirmed (core/contractconfirm). The file: steps'.
const { newestRuns } = require('./check.cjs');
const { CONFIRM, confirmedOf } = require('./contractconfirm.cjs');

const STATE = Object.freeze({ verified: 'verified', broken: 'broken', notRun: 'not-run', noTest: 'no-test', schemaMoved: 'schema-moved',
  stale: 'stale', twice: 'bound-twice', ...CONFIRM });
// a check exits non-zero on these alone
const FAILING = [STATE.broken, STATE.schemaMoved, STATE.testChanged, STATE.contractChanged, STATE.keyAdded, STATE.anchorUnread];

/** A card's name in a binding: <module>/<contract>. */
const boundCardName = ({ module, contract }) => `${module}/${contract}`;
/** Whose term a row binds, as THE one key of a card or a pin among the rows: `card <module>/<contract>`, `pin <name>`. */
const boundOwnerKey = (row) => (row.card ? `card ${row.card}` : `pin ${row.pin}`);

/** How a binding asked stands among `rows`: `new` (none for its term), `same` (this command and file), `taken` (another: the person's). */
function bindingAsked(rows, row) {
  const held = rows.filter((one) => boundOwnerKey(one) === boundOwnerKey(row) && one.term === row.term);
  if (!held.length) return 'new';
  const binding = (one) => JSON.stringify([one.command, one.file, one.uses ?? []]); // what was bound, the person's confirmation aside
  return held.every((one) => binding(one) === binding(row)) ? 'same' : 'taken';
}
/** Whether a command (one spelling) names its test file: one of its words is the file's path; what it runs is the person's to confirm. */
const commandNamesTest = (command, { file }) => command.split(' ').some((word) => word === file || word === `./${file}`);
/** `rows` in the one order the file keeps: whose term, the term's id, the command. */
function testsOrdered(rows) {
  const keyed = rows.map((row) => [`${boundOwnerKey(row)} ${row.term} ${row.command}`, row]);
  return keyed.sort(([one], [other]) => (one < other ? -1 : Number(one > other))).map(([, row]) => row);
}
/** `rows` without every row of one term of one card or pin (`key`: boundOwnerKey's). */
const testsUnbound = (rows, key, term) => rows.filter((one) => !(boundOwnerKey(one) === key && one.term === term));
/** The rows that bind a term of one of the cards or pins named by `keys`. */
const boundTestsOf = (rows, keys) => rows.filter((row) => keys.includes(boundOwnerKey(row)));
/** The rows whose card, pin or term is gone (`termsOf`: Map of each key here to the term ids it holds): only the person clears one. */
const boundOrphans = (rows, termsOf) => rows.filter((row) => !(termsOf.get(boundOwnerKey(row)) ?? []).includes(row.term));

// how a bound test stands by the runs kept for it: its command's newest run on the tree it is judged on, green or red; none: not run
function boundRunState(runs, { command, tree }) {
  const [newest] = newestRuns(runs, command, tree);
  return (!newest && STATE.notRun) || (newest.green === true ? STATE.verified : STATE.broken);
}
// a plan's judgement as its close makes it (`unproven`: the commands it still owes): one it owes is broken or not run, any other proven
const planRunState = (ran, command, unproven) => (unproven.includes(command) ? (ran === STATE.broken && ran) || STATE.notRun
  : STATE.verified);
// a term's state: a schema that moved is said before any run; two bindings are the person's to clear; one for another revision than the
// pin's (`revision`; a card: null) is stale; a red run is said before a confirmation, and nothing the person did not confirm is verified
function boundTermState({ tests, schema, runs, revision, unproven }) {
  if (schema) return STATE.schemaMoved;
  const bindings = new Set(tests.map((row) => JSON.stringify([row.command, row.file]))).size;
  if (bindings !== 1) return bindings ? STATE.twice : STATE.noTest;
  if (revision !== null && tests[0].revision !== revision) return STATE.stale;
  const ran = boundRunState(runs, tests[0]);
  const judged = unproven ? planRunState(ran, tests[0].command, unproven) : ran;
  return judged === STATE.broken ? judged : confirmedOf(tests) ?? judged;
}
/** Each term of one card or pin (`terms`: [{ id, kind }], kind null where only the id is known) with its one state. `tests`: its rows,
 * each with its `tree` and `confirm`; `moved`: [{ term, path }], the schema files whose bytes are not the digest their term says;
 * `revision`: the revision a pin is on now (a card: null); `unproven`: for a plan, the commands its close still waits for (else null). */
const boundTermsJudged = (terms, { tests, runs, moved = [], revision = null, unproven = null }) => terms.map(({ id, kind }) => {
  const bound = tests.filter((row) => row.term === id);
  const schema = moved.find((one) => one.term === id);
  const state = boundTermState({ tests: bound, schema, runs, revision, unproven });
  return { id, kind, state, command: bound.map((row) => row.command).join(' ; ') || null, file: bound[0]?.file ?? null,
    signer: bound.find((row) => row.signer)?.signer ?? null,
    schema: schema?.path ?? null, bound: (state === STATE.stale && bound[0].revision) || null };
});
/** Whether a term of `owners` ([{ terms }], judged) is in a state a check fails on. */
const boundTermsFail = (owners) => owners.some((one) => one.terms.some((term) => FAILING.includes(term.state)));
/** The terms of `owners` counted: how many, and how many in each state (proven: verified; moved: its schema; changed: since confirmed). */
function boundTermsCounted(owners) {
  const count = (...states) => owners.flatMap((one) => one.terms).filter((term) => states.includes(term.state)).length;
  return { terms: owners.flatMap((one) => one.terms).length, proven: count(STATE.verified), broken: count(STATE.broken),
    moved: count(STATE.schemaMoved), unrun: count(STATE.notRun), untested: count(STATE.noTest), stale: count(STATE.stale),
    twice: count(STATE.twice), unconfirmed: count(STATE.unconfirmed, STATE.anchorUnread),
    changed: count(STATE.testChanged, STATE.contractChanged) };
}

module.exports = { STATE, boundCardName, boundOwnerKey, bindingAsked, commandNamesTest, testsOrdered, testsUnbound, boundTestsOf,
  boundOrphans, boundTermsJudged, boundTermsFail, boundTermsCounted };
