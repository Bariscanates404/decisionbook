// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The other checkouts of a clone (io/checkouts), and whether one was connected (io/connected), read from git's own files alone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { io: { createFs, scratch, checkoutsBeside }, home: { HOME, wasConnected, connectedAs }, testing: { memoryFs } } = require('@atlasbound/kit');

const room = scratch('kit-checkouts-');
test.after(() => room.remove());

test('beside a checkout stand its clone\'s linked worktrees and main folder, never itself; a bare clone has no main folder', () => {
  const put = (key, text) => {
    fs.mkdirSync(path.dirname(path.join(room.dir, key)), { recursive: true });
    fs.writeFileSync(path.join(room.dir, key), text);
  };
  for (const [git, tree] of [['main/.git', 'one'], ['main/.git', 'two'], ['store.git', 'bare']]) {
    put(`${git}/worktrees/${tree}/gitdir`, tree === 'two' ? '../../../../two/.git\n' : `${path.join(room.dir, tree)}/.git\n`); // git 2.48 may write either
    put(`${git}/worktrees/${tree}/commondir`, '../..\n');
    put(`${tree}/.git`, `gitdir: ${path.join(room.dir, git)}/worktrees/${tree}\n`);
  }
  put('alone/a.js', '');
  const beside = (name) => checkoutsBeside(createFs(path.join(room.dir, name))).map((dir) => path.basename(dir)).sort();
  assert.deepEqual(['main', 'one', 'two', 'bare', 'alone'].map(beside), [['one', 'two'], ['main', 'two'], ['main', 'one'], [], []]);
});

test('a checkout\'s connection is read through its reader, a linked worktree\'s too; a folder named worktrees makes no worktree', () => {
  const line = `/${HOME.connection}\n`;
  const linked = { '/main/.git/info/exclude': line, '/main/.git/worktrees/tree/commondir': '../..\n' };
  const checkouts = [memoryFs({ '.git/info/exclude': line }), memoryFs({ '.git': 'gitdir: /main/.git/worktrees/tree\n' }, { outside: linked }),
    memoryFs({ '.git': 'gitdir: ../main/.git/worktrees/tree\n' }, { outside: linked }), // git 2.48 may write it so
    memoryFs({ '.git': 'gitdir: /worktrees/store\n' }, { outside: { '/worktrees/store/info/exclude': line } }), // --separate-git-dir
    memoryFs({ '.git': 'gitdir: /main/.git/worktrees/gone\n' }, { outside: linked }), memoryFs({ '.git/info/exclude': '*.log\n' }), memoryFs()];
  assert.deepEqual(checkouts.map((fs) => [wasConnected(fs), connectedAs(fs)]),
    [[true, 'gone'], [true, 'worktree'], [true, 'worktree'], [true, 'gone'], [false, null], [false, null], [false, null]]);
});
