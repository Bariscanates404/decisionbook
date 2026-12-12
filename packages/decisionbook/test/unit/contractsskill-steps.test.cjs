// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The steps of the contracts skill a measured session skipped or got wrong, held as shipped text: every card shown whole before the
// person's yes, one plan for the tests before any write, a subscription proven for an event the module listens to, a sibling service
// at level 3, an existing module name reused, a bound command run word for word, and CI's --run left to the person.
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

test('a question about contracts is answered from contract check: what is confirmed or not, and the confirm line per card', () => {
  for (const said of ['Run `atlasbound decisionbook contract check` first', 'A bound term not confirmed protects nothing',
    'never "tested" or "protected"', '`atlasbound decisionbook contract confirm <card file | pin> --all`']) assert.ok(skillLine(SKILL_TEXT).includes(said), said);
});
