// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The steps of the contracts skill a measured session skipped or got wrong, held as shipped text: every card shown whole before the
// person's yes, one plan for the tests before any write, a subscription proven for an event the module listens to, a sibling service
// at level 3, an existing module name reused, a bound command run word for word, and CI's --run left to the person; and the steps
// of finding: the scope taken without a question when the names settle it, the person's own notes, an edge's
// other side in another repository, what the module leans on inside the repository, whole terms, and a later run as a comparison.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SKILL_TEXT = fs.readFileSync(path.join(__dirname, '../../commands/contracts-skill.md'), 'utf8');
const ROUTER = fs.readFileSync(path.join(__dirname, '../../commands/decisionbook.md'), 'utf8');
const skillLine = (text) => text.split('\n').map((line) => line.trim()).join(' ');

test('the skill makes showing each card whole a numbered step, and a summary no yes', () => {
  for (const said of ['6. **Show every card whole, then ask, then stop.** Paste each card\'s full JSON into your message, one fenced block per card',
    'a yes to a summary is no yes to the cards', 'paste the card\'s full JSON in a fenced block']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});

test('the tests open one plan up front, and the router says so', () => {
  for (const said of ['0. **Open one plan for the tests first, before any write.**', 'every code file you will break and restore for the red proof',
    'Ask the person\'s yes for that plan once']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
  assert.ok(ROUTER.includes('the skill\'s test step opens one plan for them up front'));
});

test('a listened-to event proves its subscription, a sibling service is level 3, a module name is reused, a command runs bare', () => {
  for (const said of ['An event or webhook the module LISTENS to: prove the subscription too', 'never a stopped subscription',
    'a call to a sibling service (through its client library or plain HTTP, it is level 3, never 2)', 'reuse its name exactly',
    'no pipe, no redirect, no `cd` before it', '`atlasbound decisionbook contract check --run` runs the confirmed bound commands itself',
    'never run it yourself']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});

test('finding: the scope the names settle, the person\'s notes first, an edge\'s other side in another repository', () => {
  for (const said of ['**Scope: find it yourself, ask only when the names leave it open.**', 'go on without a question',
    'propose the globs and ask one question, "Is this the module: <globs>?", then stop. Read no source file before the answer.',
    'When `contracts/finding.md` exists, read it before you search and follow it', 'Never write or change it.',
    '**Then find the other side of every edge.**', 'ask the person once where it is checked out',
    'a repository of the same company is level 3, never 2', 'Never settle it silently.']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});

test('what a module leans on inside the repository is an expects contract, a term is whole, a small module is not padded', () => {
  for (const said of ['one `expects` contract per such module, never one for a helper everybody imports', '**Every term whole:**',
    'a field is never dropped to fit', 'A small module may honestly have fewer: never pad the list.']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});

test('two sweeps find the inside edges, the scope decides what is another module, and a big module is never a sample', () => {
  for (const said of ['It takes two or more globs to say it', 'The module is what the scope says',
    '**Two sweeps find the edges inside the repository; run both and say both lists in your answer**',
    'Every user found is a `provides` contract', 'a page, its address and the navigation to it stay out', 'Left out, each by name:',
    'A health or metrics route is a card only when the code or the person\'s notes name who reads it',
    '**A big module is never a sample:**', 'Never leave a counterparty out to stay under 15']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});

test('a later run compares cards with the code: unchanged, changed, new, gone; no card is deleted without the person\'s yes', () => {
  const later = skillLine(SKILL_TEXT.split('## A later run: the module already has cards')[1].split('## Add one contract')[0]);
  for (const said of ['never a second set of cards', '**unchanged**: the count only; leave these files exactly as they are', '**changed**:', '**new**:',
    '**gone**:', 'that is a break to tell the person first, not a card to delete', 'Never delete a card and never rewrite one without the person\'s yes.',
    'waits for their `contract confirm` again']) assert.ok(later.includes(said), said);
});

test('a question about contracts is answered from contract check: what is confirmed or not, and the confirm line per card', () => {
  for (const said of ['Run `atlasbound decisionbook contract check` first', 'A bound term not confirmed protects nothing',
    'never "tested" or "protected"', '`atlasbound decisionbook contract confirm <card file | pin> --all`']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});
