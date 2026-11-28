// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// kit/tools/run-tests.cjs, the world it runs a test in: a home of its own, and a PATH that holds no installed atlasbound.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { runnerTree } = require('./runner-tree.cjs');

test('the runner gives every test process a home of its own and the password-home preload, whatever home it was started from', () => {
  const outer = path.join(os.tmpdir(), 'kit-outer-home'); // whoever runs the tests: never read, never written
  const probe = `const os = require('node:os');
const assert = require('node:assert/strict');
require('node:test')('in a home of its own', () => {
  const { HOME, PASSWD_HOME, NODE_OPTIONS } = process.env;
  assert.ok(HOME && HOME === PASSWD_HOME && HOME !== ${JSON.stringify(outer)}, String(HOME));
  assert.equal(os.userInfo().homedir, HOME);
  assert.ok(NODE_OPTIONS.includes('passwd-preload.cjs'), NODE_OPTIONS);
});\n`;
  const { root, run } = runnerTree({ 'a.test.cjs': probe });
  const res = run({ HOME: outer, PASSWD_HOME: '', NODE_OPTIONS: '' });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /^tests: 1 run, 1 passed, 0 failed, 0 skipped/m);
  assert.equal(fs.existsSync(outer), false, 'nothing was made in the home of whoever ran it');
  fs.rmSync(root, { recursive: true, force: true });
});

test('a PATH folder that holds an installed atlasbound reaches a test without it, and its other programs still run', {
  skip: process.platform === 'win32' && 'the stand-in programs are sh scripts' }, () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-bin-')); // what this machine has installed, beside another program
  for (const name of ['atlasbound', 'neighbour']) fs.writeFileSync(path.join(bin, name), `#!/bin/sh\necho ${name}\n`, { mode: 0o755 });
  const probe = `const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
require('node:test')('only what a test puts on PATH', () => {
  assert.equal(spawnSync('atlasbound').error?.code, 'ENOENT');
  assert.equal(spawnSync('neighbour', { encoding: 'utf8' }).stdout, 'neighbour\\n');
});\n`;
  const { root, run } = runnerTree({ 'a.test.cjs': probe });
  const res = run({ PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /^tests: 1 run, 1 passed, 0 failed, 0 skipped/m);
  assert.ok(fs.existsSync(path.join(bin, 'atlasbound')), 'the installed one stays where it was');
  [root, bin].forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
});
