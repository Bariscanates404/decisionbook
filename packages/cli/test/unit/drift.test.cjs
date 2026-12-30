// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What is wanted and not wired: each row with the packages that declared it, the host's own with none.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desiredOf, driftOf } = require('../../core/host.cjs');
const HOST = require('../../contracts/host.json');

const MANIFESTS = [{ name: 'notes', hooks: [{ event: 'Stop', handler: 'a', timeout: 5 }], commands: [{ src: 'c.md', dest: '.claude/commands/note.md' }] },
  { name: 'served', hooks: [{ event: 'Stop', handler: 'b', timeout: 5 }, { event: 'PreToolUse', matcher: 'Edit', handler: 'c', timeout: 5 }],
    mcp: { servers: [{ name: 'note', args: ['mcp'], tools: [] }] } }, { name: 'quiet' }];

test('each thing wanted and not wired names the packages that declared it, a hook row every one its event wakes', () => {
  const desired = { ...desiredOf({ host: HOST, bin: '/i/atlasbound.cjs', node: '/n/node', manifests: MANIFESTS }), allow: ['Bash(note)'] };
  const key = '.claude/commands/note.md';
  const rows = driftOf(desired, { settings: {}, mcp: {}, bodies: {}, wanted: { [key]: 'x' }, ignore: '' });
  const by = (what) => rows.filter((row) => row.what === what).map(({ name, pkgs }) => [name, pkgs]);
  assert.deepEqual([by('hook').map(([name, pkgs]) => [name.split(' ')[0], pkgs]).sort(), by('mcp'), by('file'), by('allow')],
    [[['PreToolUse', ['served']], ['Stop', ['notes', 'served']]], [['note', ['served']]], [[key, ['notes']]], [['Bash(note)', []]]]);
  assert.ok(by('ignore').length && by('ignore').every(([, pkgs]) => !pkgs.length));
});
