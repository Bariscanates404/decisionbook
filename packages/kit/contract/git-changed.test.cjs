// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The files a work changed since a base, merges included: a change a side branch brought in with a merge commit is a changed file, as
// git's own diff of the base against HEAD says, where a log that skips merges and follows the first parent lists none of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const kit = require('@atlasbound/kit');

const { createGit, proc, env } = kit.io;

const mergeRepoGit = (dir, ...args) => {
  const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_NOSYSTEM: '1' } });
  assert.equal(res.status, 0, res.stderr);
  return res.stdout.trim();
};
const writeIn = (dir, file, text) => {
  nodeFs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  nodeFs.writeFileSync(path.join(dir, file), text);
};

test('changedSince names what a merge brought in and what it changed itself; an unknown base is null, none is all of HEAD', async () => {
  const dir = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-changed-'));
  try {
    mergeRepoGit(dir, 'init', '-q', '-b', 'trunk');
    mergeRepoGit(dir, 'config', 'user.email', 'kit@example.invalid');
    mergeRepoGit(dir, 'config', 'user.name', 'kit');
    writeIn(dir, 'src/payments/emit.js', 'a\n');
    writeIn(dir, 'README.md', 'a\n');
    mergeRepoGit(dir, 'add', '-A');
    mergeRepoGit(dir, 'commit', '-qm', 'base');
    const base = mergeRepoGit(dir, 'rev-parse', 'HEAD');
    mergeRepoGit(dir, 'checkout', '-qb', 'side');
    writeIn(dir, 'src/payments/emit.js', 'broken\n');
    mergeRepoGit(dir, 'commit', '-qam', 'side break');
    mergeRepoGit(dir, 'checkout', '-q', 'trunk');
    writeIn(dir, 'README.md', 'b\n');
    mergeRepoGit(dir, 'commit', '-qam', 'own work');
    mergeRepoGit(dir, 'merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    const port = createGit({ proc, root: dir, env: env.pick(['PATH', 'HOME']) });
    const logged = (await port.commits(base, { firstParent: true })).flatMap((commit) => commit.files);
    assert.deepEqual([logged, await port.changedSince(base)], [['README.md'], ['README.md', 'src/payments/emit.js']]);
    writeIn(dir, 'src/report/x.js', 'merge-made\n'); // a change made inside the merge commit itself (amended into it)
    mergeRepoGit(dir, 'add', '-A');
    mergeRepoGit(dir, 'commit', '-q', '--amend', '--no-edit');
    assert.deepEqual(await port.changedSince(base), ['README.md', 'src/payments/emit.js', 'src/report/x.js']);
    assert.deepEqual([await port.changedSince(mergeRepoGit(dir, 'rev-parse', 'HEAD')), await port.changedSince('f'.repeat(40)), await port.changedSince(null)],
      [[], null, ['README.md', 'src/payments/emit.js', 'src/report/x.js']], 'no base: every file HEAD holds');
  } finally {
    kit.testing.trash(dir);
  }
});

test('changedLines names a file as a/b-prefixed and unquoted, whatever diff.noprefix, diff.mnemonicPrefix or quotePath say', async () => {
  const dir = nodeFs.mkdtempSync(path.join(os.tmpdir(), 'kit-prefix-'));
  try {
    mergeRepoGit(dir, 'init', '-q', '-b', 'trunk');
    mergeRepoGit(dir, 'config', 'user.email', 'kit@example.invalid');
    mergeRepoGit(dir, 'config', 'user.name', 'kit');
    const files = ['e2e/cart.spec.ts', 'e2e/ödeme.spec.ts'];
    files.forEach((file) => writeIn(dir, file, 'a\n'));
    mergeRepoGit(dir, 'add', '-A');
    mergeRepoGit(dir, 'commit', '-qm', 'base');
    files.forEach((file) => writeIn(dir, file, 'b\n'));
    const port = createGit({ proc, root: dir, env: env.pick(['PATH', 'HOME']) });
    const named = async () => (await port.changedLines('HEAD', files)).split('\n').filter((row) => row.startsWith('+++ '));
    for (const setting of ['diff.noprefix', 'diff.mnemonicPrefix']) {
      mergeRepoGit(dir, 'config', setting, 'true');
      assert.deepEqual(await named(), files.map((file) => `+++ b/${file}`), setting);
      mergeRepoGit(dir, 'config', '--unset', setting);
    }
  } finally {
    kit.testing.trash(dir);
  }
});
