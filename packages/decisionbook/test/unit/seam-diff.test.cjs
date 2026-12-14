// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The changed lines of a real work read right whatever the person's git config says: a file name with a space, diff.interHunkContext.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const kit = require('@atlasbound/kit');
const { changedRows } = require('../../core/changedrows.cjs');

const scratchGit = (dir, ...args) => {
  const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' } });
  assert.equal(res.status, 0, res.stderr);
};
const specLines = (changed) => Array.from({ length: 30 }, (_, i) => (changed.includes(i + 1) ? `changed ${i + 1}` : `line ${i + 1}`)).join('\n');

test('changedRows keeps every changed line of a file named with a space, and of hunks git would join (diff.interHunkContext)', async () => {
  const dir = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'seam-diff-'));
  try {
    scratchGit(dir, 'init', '-q', '-b', 'trunk');
    scratchGit(dir, 'config', 'user.email', 'dev@example.invalid');
    scratchGit(dir, 'config', 'user.name', 'dev');
    scratchGit(dir, 'config', 'diff.interHunkContext', '10');
    nodeFs.writeFileSync(path.join(dir, 'my cart.spec.ts'), `${specLines([])}\n`);
    scratchGit(dir, 'add', '-A');
    scratchGit(dir, 'commit', '-qm', 'base');
    nodeFs.writeFileSync(path.join(dir, 'my cart.spec.ts'), `${specLines([2, 6])}\n`);
    const port = kit.io.createGit({ proc: kit.io.proc, root: dir, env: kit.io.env.pick(['PATH', 'HOME']) });
    const rows = changedRows(await port.changedLines('HEAD', ['my cart.spec.ts']));
    assert.deepEqual(rows.map((row) => `${row.file}:${row.line}:${row.text}`), ['my cart.spec.ts:2:line 2', 'my cart.spec.ts:2:changed 2',
      'my cart.spec.ts:6:line 6', 'my cart.spec.ts:6:changed 6']);
  } finally {
    kit.testing.trash(dir);
  }
});
