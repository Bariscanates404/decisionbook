// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whether the repository of a folder was connected to a company's Team server on this machine: THE one rule, asked by telemetry's data
// home, by the update notice and by Team's hooks. `connect` leaves two things: the clone's own connection file, and that file's line in
// git's exclude file, which every linked worktree of the clone shares and which stays when the connection file is gone.
const { resolveFrom } = require('../base/paths.cjs');
const { HOME, dataHomeOf, homeText } = require('../contracts/home.cjs');
const { jsonOrNull } = require('../contracts/validate.cjs');
const { createFs } = require('./fs.cjs');

/** Git's folder of the checkout at `root`, shared by its linked worktrees: [a reader, the folder's key in it]; null outside a checkout. */
function gitShared(fs, root) {
  if (fs.list('.git') !== null) return [fs, '.git/'];
  const link = fs.exists('.git') ? fs.readText('.git').replace('gitdir:', '').trim() : null;
  if (link === null) return null;
  const own = resolveFrom(root, link);
  const shared = createFs(own).readText('commondir');
  return [createFs(shared === null ? own : resolveFrom(own, shared.trim())), ''];
}

/** Whether `connect` was run for the checkout at `root`, or for the clone it is a linked worktree of: git's exclude file, which is no part
 * of any commit, has the connection file's line. A connection file where it has none was brought by a commit or a copy, whatever name git
 * has for it and whatever other name this disk opens as ours: nobody's connection here. */
function wasConnected(fs, root) {
  const [reader, folder] = gitShared(fs, root) ?? [];
  return Boolean(reader?.readText(`${folder}info/exclude`)?.split('\n').some((line) => line.trim() === `/${HOME.connection}`));
}

/** How the checkout at `root`, read through `fs`, is connected: 'here' (its connection file is in it, on or off), 'worktree' (a linked
 * worktree of a clone that was), 'gone' (it was, and the file is gone); null: never. */
function connectedAs(fs, root) {
  if (fs.exists(HOME.connection)) return 'here';
  if (!wasConnected(fs, root)) return null;
  return !gitShared(fs, root)[1] && fs.readText('.git').replaceAll('\\', '/').includes('/worktrees/') ? 'worktree' : 'gone';
}

/** Whether a company's Team server is the data home at `root` (null: no repository), read through `fs`: by the repository's mark, the
 * machine's in `env`, or the clone's connection, whatever is off in it. */
const isCompanys = (fs, root, env) => dataHomeOf(root === null ? null : fs.readText(HOME.file), env.get(HOME.env)) !== null ||
  (root !== null && connectedAs(fs, root) !== null);

/** The mark of the server the clone at `fs` is connected to, written for a person to commit -> whether it was not there yet. */
function homeMarked(fs) {
  const server = jsonOrNull(fs.readText(HOME.connection) ?? 'null')?.server;
  if (!server || fs.readText(HOME.file) === homeText(server)) return false;
  fs.writeAtomic(HOME.file, homeText(server));
  return true;
}

module.exports = { connectedAs, wasConnected, isCompanys, homeMarked };
