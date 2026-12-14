// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Trees through the fs port, never a program (Windows has no rmdir to start: it is cmd.exe's own word): whether a key is there, each
// folder above a key, a tree removed with the folders it leaves empty, and the stores an uninstall leaves, takes or purges.
const { trace: { TRACE_DIR } } = require('@atlasbound/kit');
const { STORE, CLI_STORE } = require('../contracts/shapes.cjs');
const ancestors = (key) => key.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'));

async function pruneEmpty({ fs }, dirs) {
  for (const dir of [...new Set(dirs)].sort((a, b) => b.length - a.length)) if (fs.list(dir)?.length === 0) fs.removeEmpty(dir);
}

/** Every file under a key and every folder of it, itself included: an empty folder inside is part of the tree too. */
function treeOf(fs, key) {
  const names = fs.list(key);
  if (names === null) return { files: [key], dirs: [] };
  const below = names.map((name) => treeOf(fs, `${key}/${name}`));
  return { files: below.flatMap((tree) => tree.files), dirs: [key, ...below.flatMap((tree) => tree.dirs)] };
}
const isThere = ({ fs }, key) => fs.list(key) !== null || fs.readText(key) !== null;

async function removeTrees(hostIo, keys) {
  const there = keys.filter((key) => isThere(hostIo, key));
  for (const key of there) {
    const { files, dirs } = treeOf(hostIo.fs, key);
    files.forEach((file) => hostIo.fs.remove(file));
    await pruneEmpty(hostIo, [key, ...dirs, ...files.flatMap(ancestors)]);
  }
  return there;
}

/** THE answer to which declared stores are on disk: `here` in the repository, `home` in this user's home; modules off and uninstall both
 * ask it. */
function present(hostIo, { here = [], home = [] }) {
  const dir = home.length ? hostIo.env.userHome() : null;
  const homeIo = dir ? { ...hostIo, fs: hostIo.fsAt(dir), root: dir } : null;
  return { here: here.filter((key) => isThere(hostIo, key)), home: homeIo ? home.filter((key) => isThere(homeIo, key)) : [], homeIo };
}

/** What stands in the product's store here, and each of `stores` beside it. */
const storesHere = (hostIo, stores) => [...(hostIo.fs.list(STORE) || []).map((name) => `${STORE}/${name}`), ...stores];
const plainOf = (free) => [CLI_STORE, TRACE_DIR, ...free]; // what a plain uninstall takes whole

/** THE one list of what --purge deletes beyond a plain uninstall, read from the disk before anything goes: every folder of the product's
 * store here but the team's files and what the plain part takes whole, the stores handed in (a plan store git does not track), and this
 * repository's folders in the person's home that are there. The question names this list and the purge removes exactly it. */
function purgeList(hostIo, { free, stores, home, team = [] }) {
  const spared = [...team, ...plainOf(free)];
  const here = storesHere(hostIo, stores).filter((key) => !spared.includes(key) && isThere(hostIo, key));
  return { here, home: present(hostIo, { home }).home };
}

/** `purge`: the list the person said yes to, or null for a plain uninstall, which says what stays. */
async function leaveOrPurge(hostIo, { purge, stores, home, teamFiles }) {
  const left = storesHere(hostIo, stores);
  const team = teamFiles.filter((key) => left.includes(key));
  const { home: mine, homeIo } = present(hostIo, { home });
  const tilde = (keys) => keys.map((key) => `~/${key}`);
  if (!purge) return { team, kept: [...left.filter((one) => !team.includes(one)), ...tilde(mine)], purged: [] };
  return { team, kept: [],
    purged: [...await removeTrees(hostIo, purge.here), ...tilde(homeIo ? await removeTrees(homeIo, purge.home) : [])] };
}

module.exports = { ancestors, pruneEmpty, removeTrees, present, plainOf, purgeList, leaveOrPurge };
