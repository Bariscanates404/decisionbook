// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/tree's helper module: the entries of a tree as its digest takes them.

/** `files` as a tree's digest takes them: a file by its text; an entry that is no file to read (a folder: a submodule, a nested
 * repository, a link to a folder) by what git's index holds of it (a submodule's commit; else nothing), never read. */
async function entriesOf(io, files) {
  const folders = files.filter((file) => io.fs.list(file) !== null);
  const held = new Map(folders.length ? (await io.git.lsFiles()).map((row) => [row.key, row.sha]) : []);
  return files.map((file) => [file, folders.includes(file) ? { folder: held.get(file) ?? null } : io.fs.readText(file)]);
}

module.exports = { entriesOf };
