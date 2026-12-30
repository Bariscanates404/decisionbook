// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The world of the own-file tests: a repository and a home on the disk with the io of a set-up product, and the port's answer to a shell line.
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: kitIo } = require('@atlasbound/kit');
const { portGates } = require('../../steps/sealed.cjs');
const { deadlineOf } = require('../../adapters/deadline.cjs');
const { catalog } = require('../../adapters/compose.cjs');
const { hostUser } = require('../../contracts/host.json');

const SETTINGS = '.claude/settings.json';
const stillClock = { elapsedMs: () => 0 };
const folder = (name) => nodeFs.realpathSync(nodeFs.mkdtempSync(path.join(os.tmpdir(), `cli-own-file-${name}-`)));
function shopIo(manifest) {
  const [root, home] = ['shop', 'home'].map(folder);
  const fs = kitIo.createFs(root);
  fs.writeAtomic('package.json', '{"scripts": {"test": "node --test"}}\n');
  fs.makeDir('src');
  return { root, fs, home: kitIo.createFs(home), run: 'r1', clock: stillClock, hostEnv: [], sessionWrites: () => [],
    host: { user: hostUser, ownFiles: { settings: '.claude/settings.local.json', ignore: '.gitignore', marks: ['# begin', '# end'], whole: () => [SETTINGS] } },
    env: { get: () => null, userHome: () => home }, self: { node: '/n/node', bin: '/x/atlasbound.cjs' }, machine: { bin: '/x/atlasbound.cjs', fsAt: kitIo.createFs }, catalog: { verbs: catalog().verbs },
    trace: { event: () => {} }, packages: { installed: () => ({ manifests: [manifest] }) }, answer: async () => null }; // no package but the port
}
/** The first answer of the port's gates to a session's shell line where a person is asked, or null. */
const gateAnswer = (command, io) => portGates(io, 'PreToolUse', { tool_name: 'Bash', tool_input: { command }, cwd: io.root, permission_mode: 'default' },
  deadlineOf(stillClock, [], 'PreToolUse', 0))[0] ?? null;

module.exports = { SETTINGS, shopIo, gateAnswer };
