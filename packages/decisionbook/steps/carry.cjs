// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE keeper of the person's task as they wrote it, for the session after /clear: at READY, where the plan's development method carries
// the task, the task messages of this session (their kept sentences) and the text of the issue the plan is for, as the product itself
// read it, kept in the person's home per plan (never in the repository); and its reader for a session's start.
const { rows: { session: ROW } } = require('../contracts/home.json');
const { refValue, refIs } = require('../contracts/shapes.cjs');
const { fileFor } = require('./here.helpers.cjs');
const { sessionRows, promptsIn, hereKeep, hereValue } = require('./here.cjs');
const { sourceRead } = require('./source.cjs');
const { carryLines } = require('../core/carry.cjs');
const { carryOf } = require('../core/method.cjs');

// the task messages of a session that opened plan `id`: its prompts before the plan was created there; none where it was not, each its
// kept sentences
const openingTask = (rows, id, made = rows.findIndex((row) => row.t === ROW.phase && row.id === id && row.phase === 'created')) =>
  promptsIn(made < 0 ? [] : rows.slice(0, made)).filter((row) => row.as === 'task')
    .map((row) => (row.said ?? []).map(([text]) => text).join(' ')).filter(Boolean);

/** At READY: the task of `view` where its method carries it: the task messages that opened it, where this session made it, and the
 * issue it is for; a READY made in another session keeps the one kept. */
async function keepTask(io, view) {
  if (!carryOf(view).includes('task')) return;
  const task = openingTask(sessionRows(io, io.session), view.id);
  const issue = view.links.find((link) => link.rel === 'for' && refIs('issue', link.to));
  const read = issue ? await sourceRead(io, refValue(issue.to)) : null;
  if (!task.length && !read?.text) return;
  hereKeep(io, fileFor.task(view.id), { id: view.id, task, issue: read?.text ?? null });
}

/** What a session's start says under a READY plan whose method carries anything: the frame of it (core/carry, in its own room). */
function carriedLines(io, view) {
  const carry = view?.state === 'ready' ? carryOf(view) : [];
  return carry.length ? carryLines(view, hereValue(io, fileFor.task(view.id)), carry) : [];
}

module.exports = { keepTask, carriedLines };
