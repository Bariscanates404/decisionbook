// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A shell tool's call as every step here reads it: kit's one reading of its command (what it writes, sets and runs), and whether the
// command ended with the call.
const { text: { shell: { writtenBy } }, host: { SHELL_TOOLS }, scripts: { scriptReaders } } = require('@atlasbound/kit');

/** The shell command of tool call `event` as kit reads it (text/shell writtenBy), in its tool's language, a script or patch file it
 * runs read where the command stands; `past`: the caller's time limit (by then the rest is unread). */
const shellRead = (io, event, past) => writtenBy(String(event.tool_input?.command ?? ''), past,
  { lang: SHELL_TOOLS[event.tool_name], ...scriptReaders(io, event.cwd || io.root, past) });

// whether a shell command ended here: one started in the background, moved there before its end (the host's own time limit, the
// person's key: the result then names its background task) or stopped by the person (interrupted) has no exit
const exited = ({ tool_input: input, tool_response: result }) => !input?.run_in_background && !result?.backgroundTaskId
  && result?.interrupted !== true;

module.exports = { shellRead, exited };
