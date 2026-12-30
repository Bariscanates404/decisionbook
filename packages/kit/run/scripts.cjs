// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What a gate hands kit's one shell reader (text/shell writtenBy) of the repository, and what it asks of the answer: where each write
// lands (writePlaces). Where a command's `cd`s leave it: the text of a
// script file a shell runs (`sh x.sh`) or a patch git applies, the scripts of a package.json (`npm run x`), and the repository's top,
// where a patch's names are judged. A gate that reads a command without them does not see what the script or the patch writes. A
// file the disk's reader refuses (too large, no text) is no text, never the reader's failure.
const { folderAfter, resolveFrom } = require('../base/paths.cjs');
const { isFail } = require('../base/errors.cjs');
const { jsonOrNull } = require('../contracts/validate.cjs');

const TEXT_BYTES = 1024 * 1024; // the longest script, patch or package.json read for its text

/** -> { file(cd, name), scripts(cd), isPlaced(cd), top }: `writtenBy`'s readers for a command run in `cwd`; `past`: the caller's time
 * limit. A file that is not read, and a package.json with no scripts, answer null: that run or patch is unplaced. `isPlaced`: whether the
 * cds lead to a folder that is there, within the time: where they do not, nothing there could be read. */
function scriptReaders(io, cwd, past) {
  const folderOf = (cd) => folderAfter(cd, cwd, { past, isFolder: io.fs.isFolder });
  const file = (cd, name) => {
    const dir = folderOf(cd);
    const key = dir === null ? null : io.fs.keyAt(resolveFrom(dir, name));
    try {
      return key === null ? null : io.fs.readText(key, { maxBytes: TEXT_BYTES, wholeUtf8: true });
    } catch (err) {
      if (!isFail(err)) throw err;
      return null;
    }
  };
  const scripts = (cd) => {
    const { scripts: found } = Object(jsonOrNull(file(cd, 'package.json') ?? ''));
    return found && typeof found === 'object' ? found : null;
  };
  return { file, scripts, isPlaced: (cd) => folderOf(cd) !== null, top: io.root };
}

/** Where each write of `read` (text/shell writtenBy) lands when the command runs in `cwd` -> [{ write, host }]: `host` null, no one can
 * tell: its cds lead to no folder that is there, or the caller's time is past. */
function writePlaces(io, read, cwd, past) {
  const hostOf = ({ cd, path, guarded }) => {
    const dir = past() ? null : folderAfter(cd, cwd, { past, isFolder: io.fs.isFolder, guarded });
    return dir === null ? null : resolveFrom(dir, path);
  };
  return read.writes.map((write) => ({ write, host: hostOf(write) }));
}

module.exports = { scriptReaders, writePlaces };
