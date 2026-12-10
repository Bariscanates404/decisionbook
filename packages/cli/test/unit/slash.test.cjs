// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The slash commands the help names are the placed files a person types, by the kind each manifest row gives its file: a command by its
// file's name, a skill by its folder's; an agent file is handed work by the session and is never a /name, whatever it is called.
const test = require('node:test');
const assert = require('node:assert/strict');
const { io } = require('@atlasbound/kit');
const { slashOf } = require('../../core/help.cjs');
const { createFinder } = require('../../adapters/packages.cjs');
const { catalog } = require('../../adapters/compose.cjs');

test('help names each placed command and skill as /name and never an agent file, by the kind its row gives it', () => {
  const placed = [{ pkg: 'p', dest: '.claude/commands/plan.md', kind: 'command' }, { pkg: 'p', dest: '.claude/skills/hunt/SKILL.md', kind: 'skill' },
    { pkg: 'p', dest: '.claude/agents/hunt.md', kind: 'agent' }];
  assert.deepEqual(slashOf(placed).map((s) => s.name), ['/plan', '/hunt']);
  // every package installed here, as setup places them: each agent row is absent from the help's names, each command and skill present
  const found = createFinder(io.createFs).packages({});
  const rows = found.names.flatMap((name) => found.manifestOf(name)?.commands ?? []);
  const named = new Set(catalog().slash.map((s) => s.name));
  const agents = rows.filter((row) => row.kind === 'agent');
  assert.ok(agents.length > 0, 'the installed packages place an agent file');
  for (const row of agents) assert.ok(![...named].some((name) => row.dest.endsWith(`/${name.slice(1)}.md`)), `${row.dest} is no /name`);
  const typed = (row) => (row.kind === 'skill' ? row.dest.split('/').at(-2) : row.dest.split('/').at(-1).replace(/\.md$/, ''));
  for (const row of rows.filter((one) => one.kind !== 'agent')) assert.ok(named.has(`/${typed(row)}`), `${row.dest} is /${typed(row)}`);
});
