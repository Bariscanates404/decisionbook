// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE keeper of the person's task as they wrote it, for the session after /clear: at READY, where the plan's development method carries
// the task, the messages that asked for the plan (their kept sentences) and the text of the issue the plan is for, as the product itself
// read it, kept in the person's home per plan (never in the repository); and its reader for a session's start.
const { refValue, refIs } = require('../contracts/shapes.cjs');
const { isBuilding } = require('../contracts/planstate.cjs');
const { fileFor } = require('./homerows.cjs');
const { sessionNames, hereRows, hereKeep, hereValue } = require('./here.cjs');
const { isMade } = require('../core/prompts.cjs');
const { askedWith } = require('../core/openplan.cjs');
const { sourceRead } = require('./source.cjs');
const { carryLines } = require('../core/carry.cjs');
const { carryOf } = require('../core/method.cjs');

/** At READY: the task of `view` where its method carries it: the task messages that asked for it (core/openplan askedWith), whichever
 * session here made it, and the issue it is for. */
async function keepTask(io, view) {
  if (!carryOf(view).includes('task')) return;
  const rows = sessionNames(io).map((name) => hereRows(io, name)).find((kept) => kept.some((row) => isMade(row) && row.id === view.id));
  const { task, isTold } = askedWith(view, rows ?? []);
  const issue = view.links.find((link) => link.rel === 'for' && refIs('issue', link.to));
  const read = issue ? await sourceRead(io, refValue(issue.to)) : null;
  if (!task.length && !read?.text) return;
  hereKeep(io, fileFor.task(view.id), { id: view.id, task, isTold, issue: read?.text ?? null });
}

/** What a session's start says under a READY plan whose method carries anything: the frame of it (core/carry, in its own room). */
function carriedLines(io, view) {
  const carry = view && isBuilding(view) ? carryOf(view) : [];
  return carry.length ? carryLines(view, hereValue(io, fileFor.task(view.id)), carry) : [];
}

module.exports = { keepTask, carriedLines };
