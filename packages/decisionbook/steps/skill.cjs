// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE loads of the skills a method names, as the host shows them: the session's Skill tool (PostToolUse of `Skill`, its input naming the
// skill: the transcript holds the same call and its "Launching skill" result) and the person's own slash command, each kept as a row of
// the session. The product never runs or copies a skill: it reads only that one was loaded.
const { rows: { session: ROW } } = require('../contracts/home.json');
const { sessionRows, sessionAdd } = require('./here.cjs');

const SLASH = /^\/([A-Za-z0-9][A-Za-z0-9._:-]{0,127})(?:\s|$)/u;

/** PostToolUse of the Skill tool: the skill it loaded, kept. */
async function skillUsed(event, io) {
  const name = String(event.tool_input?.skill ?? '').trim();
  if (!name) return { out: { code: 'skill-unread' }, code: 'skill-unread' };
  sessionAdd(io, event.session_id, { t: ROW.skill, name });
  return { out: { code: 'skill-loaded' }, code: 'skill-loaded' };
}
/** A slash command the person typed (`/name ...`) is kept as a load of that name; whether a skill of it is installed is not asked. */
const slashLoad = (io, session, text) => SLASH.test(text) && sessionAdd(io, session, { t: ROW.skill, name: SLASH.exec(text)[1] });
/** The skills this session loaded, by name. */
const skillsLoaded = (io, session) => sessionRows(io, session).filter((row) => row.t === ROW.skill).map((row) => row.name);

module.exports = { skillUsed, slashLoad, skillsLoaded };
