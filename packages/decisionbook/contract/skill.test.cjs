// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A company's own way of working as a skill (ADR I-43): a method names a skill per phase; the product looks for it where it can, never runs
// or copies it, says it at READY, holds the first edit for a required build skill until the session loaded it (the Skill tool, or the
// person's slash command), and refuses READY on a required skill found nowhere; a plugin's skill is taken by name, not looked for.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, editEvent, writeConfig, ruling, skillUse } = require('./world.cjs');

const SKILLED = (skill) => `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'acme-tdd', title: 'Acme TDD', extends: 'standard',
  build: { model: 'sonnet', effort: 'high', floor: 'sonnet', skill } })}\n`;
const skilledWorld = (files) => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', ...files } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'acme-tdd' } });
  return io;
};

test('[I-43] a required build skill: READY says it, the first edit waits until the session loads it, then passes', async () => {
  const io = skilledWorld({ '.decisionbook/methods/acme.json': SKILLED({ name: 'acme-tdd-flow', required: true }),
    '.claude/skills/acme-tdd-flow/SKILL.md': '# the team\'s way\n' });
  const made = await readyOne(io, { plans: ['src/report/**'] });
  assert.match(made.res.text, /skill for build: acme-tdd-flow \(in this repository\); required: an edit inside the plan waits/u);
  const held = await handlers.preEdit(editEvent('src/report/export.js'), io);
  assert.deepEqual(ruling(held), ['deny', 'method-skill-unloaded']);
  assert.match(held.reason, /load it \(the Skill tool, or \/acme-tdd-flow\)/u);
  assert.equal((await skillUse(io, 'another-skill')).code, 'skill-loaded');
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), io)), ['deny', 'method-skill-unloaded']);
  await skillUse(io, 'acme-tdd-flow');
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), io)), ['allow', 'gate-in-scope']);
});

test('[I-43] a required skill found nowhere holds READY; a plugin\'s is taken by name; one not required only says so', async () => {
  const missing = skilledWorld({ '.decisionbook/methods/acme.json': SKILLED({ name: 'acme-tdd-flow', required: true }) });
  const { id } = await readyOne(missing, { plans: ['src/report/**'] });
  assert.deepEqual((await verbs.ready(missing, { rest: [id] })).out.unmet.map((u) => u.code), ['method-skill-missing']);
  const plugin = skilledWorld({ '.decisionbook/methods/acme.json': SKILLED({ name: 'acme:tdd-flow', required: false }) });
  const said = (await readyOne(plugin, { plans: ['src/report/**'] })).res.text;
  assert.match(said, /skill for build: acme:tdd-flow \(a plugin's: not looked for\)\n/u);
  assert.deepEqual(ruling(await handlers.preEdit(editEvent('src/report/export.js'), plugin)), ['allow', 'gate-in-scope']);
});
