// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. How a message or a new plan stands to a plan: to the one a branch already holds open (steps/open finds it, and whose it is), and
// which messages asked for a plan.
const { said: { isAbout } } = require('@atlasbound/kit');
const { refsNamed } = require('../contracts/line.cjs');
const { anyOverlap, isGlob } = require('../base/glob.cjs');
const { mentions } = require('../base/words.cjs');
const { scopeOf } = require('./fold.cjs');
const { promptAs, promptsBehind } = require('./prompts.cjs');

/** Whether a person's message is on a draft: it resumes their handoff, names the plan or one of its files, or is about its title. */
const onDraft = (view, text) => promptAs(text) === 'resume' || mentions(text, view.id) || isAbout(text, view.title)
  || scopeOf(view).some((file) => !isGlob(file) && mentions(text, file.split('/').pop()));

const rowText = (row) => row.said.map(([text]) => text).join(' ');
/** The person's task messages that asked for plan `view`, among the `rows` of the session that made it (core/prompts promptsBehind: those
 * since the plan made before it) -> { task: their texts, isTold }. Where that session made another plan before, a message since may be
 * about that one and the task stand in an earlier message: the ones on this plan are its own; none on it: all of them, and which is not
 * told. */
function askedWith(view, rows) {
  const tasksOf = (how) => (promptsBehind(rows, view.id, how) ?? []).filter((row) => row.as === 'task' && row.said.length > 0).map(rowText);
  const since = tasksOf();
  const every = tasksOf({ every: true });
  if (since.length === every.length) return { task: since, isTold: true };
  const own = [since, every].map((list) => list.filter((text) => onDraft(view, text))).find((list) => list.length);
  return own ? { task: own, isTold: true } : { task: every, isTold: false };
}

const NAMING = ['decision', 'question'];
/** Whether a `new` (`planned`: its paths; `records`: what it brings) would plan the work of the `open` plan again: it names one of its
 * files, or none, and no decision or question of it names one of the open plan's (a change of mind on record). Other files are other
 * work; a teammate's draft is planned again only by a new that names its files. */
function plansAgain(open, { planned, records, whose }) {
  const isNamed = (r) => NAMING.includes(r?.t) && refsNamed(r).some((ref) => String(ref).startsWith(`${open.id}/`));
  if (records.some(isNamed)) return false;
  return anyOverlap(planned, scopeOf(open)) || !(planned.length || whose === 'teammate');
}

module.exports = { onDraft, askedWith, plansAgain };
