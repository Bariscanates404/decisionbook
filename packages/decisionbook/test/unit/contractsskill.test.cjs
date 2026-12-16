// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The contracts skill as a shipped text: where setup places it, what it names, that its card example is a whole card, and that the
// /decisionbook command routes the two contract phrases to it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const treaty = require('@atlasbound/treaty');

const PACKAGE_ROOT = path.join(__dirname, '../..');
const readShipped = (file) => fs.readFileSync(path.join(PACKAGE_ROOT, file), 'utf8');
const SKILL_TEXT = readShipped('commands/contracts-skill.md');
const SKILL_FOLDER = '.claude/skills/decisionbook-contracts/';
const EXAMPLE_CARD = SKILL_TEXT.split('```json\n')[1].split('```')[0]; // the skill's one card example, as its fenced block holds it
const KINDS = ['http-route', 'http-call', 'webhook', 'event', 'data', 'export', 'cli', 'decision'];
// the contract verbs a session may be told to run or to print for the person
const CONTRACT_VERBS = ['draft', 'test', 'check', 'key', 'trust', 'publish', 'accept', 'unbind', 'confirm'];

/** The text between backticks on one line, each span whole: the odd pieces of a split on the backtick. */
const codeSpans = (text) => text.split('\n').flatMap((line) => line.split('`').filter((piece, at) => at % 2 === 1));

test('setup places the contracts skill as one file in its own skill folder', () => {
  const rows = JSON.parse(readShipped('package.json')).atlasbound.commands.filter((row) => row.dest.startsWith(SKILL_FOLDER));
  assert.deepEqual(rows, [{ src: 'commands/contracts-skill.md', dest: `${SKILL_FOLDER}SKILL.md`, kind: 'skill' }]);
});

test('the skill is named after its folder and says in its description when to load it', () => {
  const lines = SKILL_TEXT.split('---\n')[1].split('\n');
  assert.ok(lines.includes('name: decisionbook-contracts'));
  const description = lines.find((line) => line.startsWith('description: '));
  for (const phrase of ['what contracts', 'are they protected', 'create the contracts for', 'add the contracts of', 'find the contracts of', 'add a contract',
    '`contracts <module>`', '`add contract <words>`']) assert.ok(description.includes(phrase), phrase);
});

test('the skill names the model and effort of its own turn, and its text refuses to find on a model below Fable or Opus', () => {
  const frontmatter = SKILL_TEXT.split('---\n')[1].split('\n');
  for (const line of ['model: opus', 'effort: xhigh']) assert.ok(frontmatter.includes(line), line);
  const said = SKILL_TEXT.split('\n').map((line) => line.trim()).join(' ');
  for (const phrase of ['**Finding is for Fable or Opus only.**', 'You are not Fable or Opus: do not find and do not draft',
    'Below Opus at effort xhigh contract finding performs poorly', 'Contract finding performs poorly below Opus at effort xhigh.',
    'It needs Fable or Opus: type `/model opus` and `/effort xhigh`, or `/decisionbook-contracts <module>`, then ask again.',
    'cards the person already said yes to may be written by any model', 'in plan mode, in auto mode or under a company\'s model restrictions the session keeps its model',
    'this skill asks for Opus at effort xhigh for its turn']) assert.ok(said.includes(phrase), phrase);
  assert.equal(said.includes('by itself'), false, 'a typed command asks for its model: the session can keep its own');
});

test('every atlasbound command the skill names is a contract verb, and never a scan or a consumers list', () => {
  const commands = codeSpans(SKILL_TEXT).filter((span) => span.startsWith('atlasbound '));
  assert.ok(commands.length >= 8, 'the skill names the verbs it uses');
  for (const command of commands) {
    const [, group, word, verb] = command.split(' ');
    assert.deepEqual([group, word], ['decisionbook', 'contract'], command);
    assert.ok(CONTRACT_VERBS.includes(verb), command);
  }
  for (const banned of ['contract scan', 'contract consumers', '--fields']) assert.ok(!SKILL_TEXT.includes(banned), banned);
});

test('the skill tells the session to bind a test with the verb, the flags and the proof the plan gives', () => {
  assert.ok(SKILL_TEXT.includes('atlasbound decisionbook contract test <card file | pin> <term id> --command "<one line>" --file <test file>'));
  for (const phrase of ['see it red', 'restore the code exactly', 'typed terms', 'decision terms', 'terms\nwith no test']) assert.ok(
    SKILL_TEXT.includes(phrase), phrase);
});

test('the skill lists every kind once and its card example is a whole card of at most 40 lines', () => {
  for (const kind of KINDS) assert.ok(SKILL_TEXT.includes(`\`${kind}\`:`), kind);
  const card = JSON.parse(EXAMPLE_CARD);
  assert.deepEqual(Object.keys(card), ['card', 'module', 'contract', 'level', 'side', 'with', 'scope', 'terms']);
  assert.ok(EXAMPLE_CARD.trimEnd().split('\n').length <= 40);
  assert.ok(card.terms.every((term) => KINDS.includes(term.kind)));
});

test('the card example of the skill is a card to the one judge of cards, and a wrong level in it is refused', () => {
  const card = JSON.parse(EXAMPLE_CARD);
  assert.deepEqual(treaty.contractCard(card), card);
  assert.throws(() => treaty.contractCard({ ...card, level: 9 }), { code: 'card-malformed' });
});

test('the /decisionbook command hands the contract phrases and questions to the skill, which opens no plan to find and draft', () => {
  const command = readShipped('commands/decisionbook.md');
  for (const phrase of ['`contracts <module>`', '`add contract <words>`', 'asks about contracts', 'decisionbook-contracts', 'opens no plan']) assert.ok(
    command.includes(phrase), phrase);
});

test('the skill says a finding changes no code, its yes writes cards alone, and the plan of the tests ends it', () => {
  const said = readShipped('commands/contracts-skill.md').replaceAll('\n   ', ' ').replaceAll('\n', ' ');
  for (const phrase of ['**A finding reads code and does not change it.**', 'no log line, no file changed for a moment',
    'When the person says "take your proposal", "take the answer you proposed" or "apply it", that means writing the cards, never changing code.',
    'never propose a change to code as an answer, and never open a plan from such a yes', 'until the session opens a plan, its gate refuses each write',
    'The yes is to the cards: change no other file.', 'Its `new` ends the finding']) assert.ok(said.includes(phrase), phrase);
});
