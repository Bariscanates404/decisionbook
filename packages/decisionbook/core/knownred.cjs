// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A test kept red on a real product bug: an end-to-end plan's test may fail because the product is wrong, and healing it is
// forbidden. Such a test counts toward the plan's close only as a known failure, marked the house's own way and tied to a finding of the
// plan that is reproduced with its evidence and issued (its issue passed its check). The mark is read, never guessed: the house rule
// `known-failure` (research settling house.known-failure) says how this repository's runner marks one (its skip, fixme, todo or
// expected failure), each spelling between backticks. Of the lines the plan's work added to its test files: one that holds a mark names
// a finding (bug-<id>) on that line, one that names a finding holds a mark, and the finding stands issued; the common runners' own
// marks count with or without a rule read, so a test skipped another way never passes silently. A mark is read from the line's tokens,
// never from a piece of its text: the house's spelling as whole tokens, or the test RUNNER's own (contracts/method e2e.skipMarks): a
// call on a test object (a chain that starts at one of `receivers` and holds one of `words`: test.skip(, test.describe.fixme(), a
// bare call (`bare`: xit(), an option key of a test call on its line (`keys`: test('x', { skip: true })), or another runner's form
// as whole tokens (`forms`: @Disabled, mark.xfail). The same word on any other receiver is the test's own work (assert.fail(,
// expect.fail(, t.fail() and never a mark. Any other is refused with 'close-known-failure'. A red test with no mark fails its
// command, so the green runs its method asks never come (core/check).
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { bugIdsIn } = require('../contracts/bug.cjs');
const { e2e: { skipMarks: MARKS } } = require('../contracts/method.json');
const { codeTokens, isNameToken, chainAt, holdsForm } = require('./knownred.helpers.cjs');

const W = WORDS.bug.gate;
const MARK = /`([^`]{3,60})`/gu;
const TOPIC = 'known-failure';
const OPENS = ['{', ',']; // what stands before a key of an options object
const TEST = 'test'; // a call on a test object that is no mark: its options may still hold one
// what a chain says: a mark's spelling, TEST for a test call that is none, else null
function chainMark({ names, called, spelled }) {
  if (!called) return null;
  if (names.length === 1 && MARKS.bare.includes(names[0])) return spelled;
  if (!MARKS.receivers.includes(names[0])) return null;
  return names.slice(1).some((word) => MARKS.words.includes(word)) ? spelled : TEST;
}

// the chains of a line, each from a token start (a name no `.` joins to a name before it), with what it says and where it starts
function callChains(tokens) {
  const chains = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (isNameToken(tokens[i]) && tokens[i - 1] !== '.') {
      const chain = chainAt(tokens, i);
      chains.push({ at: i, said: chainMark(chain) });
      i = chain.end - 1;
    }
  }
  return chains;
}

/** The runner's own mark `tokens` hold, as the line spells it; none: null. A call counts on a test object or by its bare name; an
 * option key only after a test call on the line, as a key of an object (`{ skip:`, `, todo:`). */
function runnerMark(tokens) {
  const chains = callChains(tokens);
  const call = chains.find(({ said }) => said && said !== TEST);
  const test = chains.find(({ said }) => said === TEST);
  const isKey = (token, i) => MARKS.keys.includes(token) && tokens[i + 1] === ':' && OPENS.includes(tokens[i - 1]);
  const key = test ? tokens.find((token, i) => i > test.at && isKey(token, i)) : null;
  return call?.said ?? (key ? `${key}:` : null);
}

/** The mark a line holds, by its `tokens`: one of `house` (the house rule's own spellings) first, then the runner's own; none: null. */
const markOf = (tokens, house) => house.find((mark) => holdsForm(tokens, mark)) ?? runnerMark(tokens)
  ?? MARKS.forms.find((form) => holdsForm(tokens, form)) ?? null;

/** The runner's own marks as a refusal names them: one spelling of each kind. */
const runnerMarks = () => [...MARKS.words.map((word) => `${MARKS.receivers[0]}.${word}(`), ...MARKS.bare.map((name) => `${name}(`),
  ...MARKS.keys.map((key) => `${key}:`), ...MARKS.forms];

/** The spellings the house marks a known failure with, from its rule (the research record settling house.known-failure): each text
 * between backticks in its answer; no rule read: []. */
const houseMarks = (rule) => [...String(rule?.answer ?? '').matchAll(MARK)].map((m) => m[1].trim()).filter((mark) => mark.length >= 3);

/** The known failures among `rows` (each { file, line, text }: a line the plan's work added to a test file): each line that holds a
 * mark (one of `house`, or the runner's own) or names a finding, with the mark it holds and the findings it names. */
const knownFailures = (rows, house) => rows.map((row) => ({ at: `${row.file}:${row.line}`, mark: markOf(codeTokens(row.text), house),
  bugs: bugIdsIn(row.text) })).filter((row) => row.mark || row.bugs.length);

/** What keeps the known failures of `rows` from counting, in words: `rule` the house rule read (none: null), `stands(bug id)` why a
 * finding does not stand issued (null: it does: the plan's own, reproduced, its files on disk as kept, its issue checked). [] when
 * each is a marked test tied to an issued finding. */
function knownUnsettled(rows, rule, stands) {
  const house = houseMarks(rule);
  return knownFailures(rows, house).flatMap(({ at, mark, bugs }) => {
    if (!house.length && bugs.length) return [filled(W.knownUnread, { at, bug: bugs[0] })];
    if (!mark) return [filled(W.knownUnmarked, { at, bug: bugs[0], marks: [...house, ...runnerMarks()].join(', ') })];
    if (!bugs.length) return [filled(W.knownUnnamed, { at, mark })];
    return bugs.filter((bug) => stands(bug)).map((bug) => filled(W.knownUnissued, { at, bug, why: stands(bug) }));
  });
}

module.exports = { TOPIC, knownUnsettled };
