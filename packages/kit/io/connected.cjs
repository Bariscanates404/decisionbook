// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whether the repository of a folder was connected to a company's Team server on this machine: THE one rule, asked by telemetry's data
// home, by the update notice and by Team's hooks. `connect` leaves two things: the clone's own connection file, and that file's line in
// git's exclude file, which every linked worktree of the clone shares and which stays when the connection file is gone.
const { HOME, dataHomeOf, homeText } = require('../contracts/home.cjs');
const { jsonOrNull } = require('../contracts/validate.cjs');
const { gitFolder } = require('./checkouts.cjs');

// whether git's exclude file, in the folder `git` (io/checkouts gitFolder), has the connection file's line
function isExcluded(git) {
  const excluded = git && git.folder.readText('info/exclude');
  return Boolean(excluded?.split('\n').some((line) => line.trim() === `/${HOME.connection}`));
}
/** Whether `connect` was run for the checkout `fs` reads, or for the clone it is a linked worktree of: git's exclude file, which is no part
 * of any commit, has the connection file's line. A connection file where it has none was brought by a commit or a copy, whatever name git
 * has for it and whatever other name this disk opens as ours: nobody's connection here. */
const wasConnected = (fs) => isExcluded(gitFolder(fs));

/** How the checkout `fs` reads is connected: 'here' (its own connection file, on or off), 'brought' (a file no connect wrote here),
 * 'worktree' (a linked worktree of a clone that was), 'gone' (it was, and the file is gone); null: never. */
function connectedAs(fs) {
  const git = gitFolder(fs);
  const isThere = fs.exists(HOME.connection);
  if (!isExcluded(git)) return isThere ? 'brought' : null;
  if (isThere) return 'here';
  return git.linked ? 'worktree' : 'gone';
}

/** Whether a company's Team server is the data home of the checkout `fs` reads (one of no repository finds nothing): by the repository's
 * mark, the machine's in `env`, or the clone's connection, whatever is off in it. */
const isCompanys = (fs, env) => dataHomeOf(fs.readText(HOME.file), env.get(HOME.env)) !== null || connectedAs(fs) !== null;

/** The mark of the server the clone at `fs` is connected to, written for a person to commit -> whether it was not there yet. */
function homeMarked(fs) {
  const server = jsonOrNull(fs.readText(HOME.connection) ?? 'null')?.server;
  if (!server || fs.readText(HOME.file) === homeText(server)) return false;
  fs.writeAtomic(HOME.file, homeText(server));
  return true;
}

module.exports = { connectedAs, wasConnected, isCompanys, homeMarked };
