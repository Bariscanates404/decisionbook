// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE keeper of a look's receipt: at the end of each tool call a look in a team's source can rest on, the name of the MCP tool, of
// WebFetch or of a command this machine reaches a source by, and whether it answered; nothing it was asked or said.
const { host: { SHELL_TOOLS } } = require('@atlasbound/kit');
const { FILE } = require('../contracts/sources.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { boundHere } = require('./bindings.cjs');
const { sessionRows, sessionAdd } = require('./here.cjs');
const { shellRead, exited } = require('./shellread.cjs');

/** What the end of a tool call names that a look can rest on: the tool itself, or each command it ran that a source is reached by here. */
function calledIn(io, event) {
  if (!Object.hasOwn(SHELL_TOOLS, event.tool_name)) return [event.tool_name];
  const ways = [...new Set(Object.values(boundHere(io)))].filter((via) => via.startsWith('cli:'));
  if (!ways.length || !exited(event)) return [];
  const ran = shellRead(io, event, io.deadline.past).commands.map(({ name }) => `cli:${name}`);
  return ways.filter((via) => ran.includes(via));
}
/** PostToolUse and PostToolUseFailure of a tool a look can go through: kept once a session for each name and end; where the team named
 * no source nothing is read or kept. */
async function toolCalled(event, io) {
  const ok = event.hook_event_name === 'PostToolUse';
  const called = io.fs.exists(FILE) ? calledIn(io, event) : [];
  const had = called.length ? sessionRows(io, event.session_id).filter((row) => row.t === ROW.called && row.ok === ok) : [];
  const fresh = called.filter((tool) => !had.some((row) => row.tool === tool));
  fresh.forEach((tool) => sessionAdd(io, event.session_id, { t: ROW.called, tool, ok }));
  const code = fresh.length ? 'source-called' : 'source-other';
  return { out: { code }, code };
}

module.exports = { toolCalled };
