// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/shell's helper module: the verdict of a write the shell gate cannot place, in the session's permission mode, and kit's one
// reading of a shell tool's command (what it writes, sets and runs), which the shell gate and the keeper of an opened issue share.
const { text: { shell: { writtenBy } }, host: { SHELL_TOOLS }, scripts: { scriptReaders },
  person: { typedFor } } = require('@atlasbound/kit');
const { verdictBy } = require('../contracts/verdicts.cjs');

/** The shell command of tool call `event` as kit reads it (text/shell writtenBy), in its tool's language, a script or patch file it
 * runs read where the command stands; `past`: the caller's time limit (by then the rest is unread). */
const shellRead = (io, event, past) => writtenBy(String(event.tool_input?.command ?? ''), past,
  { lang: SHELL_TOOLS[event.tool_name], ...scriptReaders(io, event.cwd || io.root, past) });

/** shell-unplaced in `mode` with what it names: only the person may allow it, so where no one is asked it is refused, and its reason
 * (`reasonOf(noOne, types)`) says what to do instead. */
function unplacedOut(io, mode, file, reasonOf) {
  const out = verdictBy('write', 'shell-unplaced', file, mode);
  return { ...out, reason: reasonOf(out.verdict === 'deny', typedFor(io)) };
}

module.exports = { unplacedOut, shellRead };
