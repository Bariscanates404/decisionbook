// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// For the unit tests of kit/tools/run-tests.cjs: the runner copied into a tree of its own, so a test chooses its unit files and owners.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const { TIME_VAR } = require('../../tools/test-time.cjs');

/** A copy of kit's runner and what it requires, in a tree of one package `kit` holding `units` (name -> source) as its unit files and
 * `owners` merged into its owners.json -> run(env): the runner's `unit kit` result. The outer runner's context would make the inner one skip. */
function runnerTree(units, owners = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-tree-'));
  const kit = path.join(__dirname, '..', '..');
  // the runner's own files are copied (it finds the tree from where it lies); what they require is linked
  for (const part of ['tools/run-tests.cjs', 'tools/packages.cjs', 'tools/test-time.cjs', 'owners.json', 'package.json']) {
    fs.cpSync(path.join(kit, part), path.join(root, 'kit', part), { recursive: true });
  }
  for (const part of ['testing', 'base']) fs.symlinkSync(path.join(kit, part), path.join(root, 'kit', part));
  const own = path.join(root, 'kit', 'owners.json');
  fs.writeFileSync(own, JSON.stringify({ ...JSON.parse(fs.readFileSync(own, 'utf8')), ...owners }));
  fs.mkdirSync(path.join(root, 'kit', 'test', 'unit'), { recursive: true });
  Object.entries(units).forEach(([name, text]) => fs.writeFileSync(path.join(root, 'kit', 'test', 'unit', name), text));
  const outer = Object.fromEntries(Object.entries(process.env).filter(([key]) => ![TIME_VAR, 'NODE_TEST_CONTEXT'].includes(key)));
  return { root, run: (env = {}) => spawnSync(process.execPath, [path.join(root, 'kit', 'tools', 'run-tests.cjs'), 'unit', 'kit'],
    { encoding: 'utf8', timeout: 60000, env: { ...outer, ...env } }) };
}

module.exports = { runnerTree };
