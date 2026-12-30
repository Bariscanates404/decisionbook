// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What a message of the person is, their messages among a session's rows (contracts/home.json), and the ones a plan was made from.
const { host: { RESUME_PROMPT }, said: { lengthRead } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { prompt: { task: TASK_MIN } } = require('../contracts/bounds.json');

/** A task prompt (the nudge's and the recall cards' one reading): neither a slash command nor a short reply. */
const isTaskPrompt = (text) => lengthRead(text) >= TASK_MIN && !text.startsWith('/');
/** What a prompt is, as a flag: the person's /resume-handoff (kit's one reading), a task prompt, or other. Its words decide nothing about
 * the branch's open plan: that plan is the work in progress whatever a message says, and only the person's answer sets it aside. */
const promptAs = (text) => (RESUME_PROMPT.test(text) && 'resume') || (isTaskPrompt(text) && 'task') || 'other';
/** The person's prompt rows among a session's `rows`, oldest first; one an earlier version let the sentences go of says none. */
const promptsIn = (rows) => rows.filter((row) => row.t === ROW.prompt).map((row) => ({ ...row, said: row.said ?? [] }));
/** Whether a session's `row` says a plan (its `id`) was made there. */
const isMade = (row) => row.t === ROW.phase && row.phase === 'created';
/** The `rows` of a session before plan `id` was made there (made elsewhere: null; none named: every row, for the plan it makes next). A
 * message a plan made before it took words of (their yes to it, an answer, that it be set aside: a `quoted` row, `of`: when the message was
 * typed) is that plan's, no task. */
function rowsBefore(rows, id = null) {
  const made = id === null ? rows.length : rows.findIndex((row) => isMade(row) && row.id === id);
  if (made < 0) return null;
  const before = rows.slice(0, made);
  const isAfterMade = (planId, i) => before.slice(0, i).some((row) => isMade(row) && row.id === planId);
  const took = (row, i) => before.slice(i).some((one) => one.t === ROW.quoted && one.of === row.at && isAfterMade(one.id, i));
  return before.map((row, i) => (row.t === ROW.prompt && row.as === 'task' && took(row, i) ? { ...row, as: ROW.quoted } : row));
}
/** The person's messages a plan was made from, among its session's `rows` (rowsBefore): those since the plan made before it there, or,
 * where no task is among them, those before that one too (two plans of one message, a plan made again); `every`: all of them. */
function promptsBehind(rows, id = null, { every = false } = {}) {
  const typed = rowsBefore(rows, id);
  if (!typed || every) return typed && promptsIn(typed);
  const last = typed.findLastIndex((row) => row.t === ROW.prompt && row.as === 'task');
  return promptsIn(typed.slice(typed.slice(0, last < 0 ? typed.length : last).findLastIndex(isMade) + 1));
}

module.exports = { isTaskPrompt, promptAs, promptsIn, promptsBehind, isMade };
