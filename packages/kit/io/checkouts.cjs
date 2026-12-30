// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The checkouts of one clone: its main folder and its linked worktrees, which share git's folder and with it the clone's own exclude file.
// Read from git's own files, with no git started.
const { resolveFrom, parentDir, nameOf } = require('../base/paths.cjs');
const { realOf } = require('./fs.cjs');

/** Git's folder of the checkout `fs` reads, shared by its linked worktrees -> { folder: its reader, linked: the checkout is one of
 * those worktrees }; null outside a checkout. */
function gitFolder(fs) {
  if (fs.list('.git') !== null) return { folder: fs.openAt('.git'), linked: false };
  if (!fs.exists('.git')) return null;
  const own = fs.openAt(fs.readText('.git').replace('gitdir:', '').trim());
  const shared = own.readText('commondir'); // git writes it for a linked worktree alone
  return shared === null ? { folder: own, linked: false } : { folder: own.openAt(shared.trim()), linked: true };
}

/** The other checkouts of the clone the checkout `fs` reads is of, as host paths: its linked worktrees, and its main folder where it is one
 * of them; those whose folder is gone too, as git remembers them. */
function checkoutsBeside(fs) {
  const { folder } = gitFolder(fs) ?? {};
  if (!folder) return [];
  const linked = (folder.list('worktrees') ?? []).map((name) => [name, folder.readText(`worktrees/${name}/gitdir`)]).filter(([, at]) => at !== null)
    .map(([name, at]) => parentDir(resolveFrom(`${folder.root}/worktrees/${name}`, at.trim())));
  const main = nameOf(folder.root) === '.git' ? [parentDir(folder.root)] : []; // a bare repository has no main folder
  const here = realOf(fs.root) ?? fs.root;
  return [...main, ...linked].filter((dir) => (realOf(dir) ?? dir) !== here);
}

module.exports = { gitFolder, checkoutsBeside };
