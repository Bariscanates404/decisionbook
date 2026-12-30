// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// One write's standing, read ONCE: the plan's records with the write's after them, the fold moved one record at a time, other plans folded
// once: each record judged as if those before it were written (ADR I-22). Every write ({ id, fresh, lines }, each read kept from its
// first asking) is held here: changed through `hold` alone, its lines written by steps/store's commit; an unreadable plan refused each
// time asked.
const { errors: { fail } } = require('@atlasbound/kit');
const { storedLine, bound, planFile } = require('../contracts/shapes.cjs');
const { foldPlan, foldMore } = require('../core/fold.cjs');
const { webWith } = require('./held.helpers.cjs');
const store = require('./store.cjs');

/** A write that makes plan `id` (a `new`): its plan record is held first, and nothing is read until a reader asks. `branches`: the branch
 * each open plan here is the work of now, where it left the one it was opened on (steps/branchof placesNow). */
const writeNew = (id, branches) => ({ id, branches, fresh: true, lines: [], plan: null, filed: null, around: null, web: null,
  webFiled: null });
/** A write to the plan `id` here: its file is read now, once (one that does not read is refused before any record is). `filed`: the
 * plan as the file holds it, kept beside the standing that the held records move on. */
function writeTo(io, id, branches) {
  const write = { ...writeNew(id, branches), fresh: false };
  const { rows, view } = heldPlan(io, write);
  return Object.assign(write, { filed: { rows: [...rows], view: structuredClone(view) } });
}

/** The plan as the records held so far leave it -> { rows: its records, the held ones after the file's, view: their fold, ends: the
 * lines its text holds }. Read when first asked, from the file's text (ended as the commit ends it) and the lines held by then. */
function heldPlan(io, write) {
  if (write.plan) return write.plan;
  const filed = store.textAt(io, planFile(write.id));
  if (filed === null && !write.fresh) throw fail('plan-unknown', write.id);
  const text = `${filed ?? ''}${store.lineEnd(filed ?? '')}${write.lines.join('')}`;
  const { rows, refused, lines } = store.rowsIn(write.id, text);
  return Object.assign(write, { plan: { rows, view: foldPlan(rows, refused, lines), ends: text.split('\n').length - 1 } }).plan;
}

/** A record held: its stored line after the ones before it. Where the plan was read, that one line is folded onto it (a line that
 * does not read is named, as the file's are); what the web said was of the plan before it. */
function hold(io, write, record) {
  const line = storedLine(record, io.clock.now());
  write.lines.push(line);
  write.web = null;
  if (!write.plan) return;
  write.plan.ends += 1;
  const { rows: [row], refused: [bad] } = bound.kept(line, 'Record');
  if (bad) write.plan.view.refused.push({ line: write.plan.ends, code: bad.code });
  if (!row) return;
  write.plan.rows.push(row);
  foldMore(write.plan.view, row, write.plan.ends);
}

/** The web as the files hold it, before this write: what the write's answer and its links to earlier plans read. */
function filedWeb(io, write) {
  write.webFiled ??= webWith(io, write, write.filed ? () => write.filed.view : null);
  return write.webFiled;
}
/** The web as the records held so far leave it; told again only after a record was held. */
function heldWeb(io, write) {
  write.web ??= write.lines.length ? webWith(io, write, () => heldPlan(io, write).view) : filedWeb(io, write);
  return write.web;
}
/** The plan as the records held so far leave it, with what was read here for it (its files, its contracts). */
const heldAsRead = (io, write) => ({ ...heldPlan(io, write).view,
  receipts: heldWeb(io, write).views.find((view) => view.id === write.id).receipts });
/** The web as it would be with `record` held too, on a trial copy of the write: nothing of it is kept or written. */
function heldTrial(io, write, record) {
  const trial = { ...write, lines: [...write.lines], plan: write.plan && structuredClone(write.plan), web: null };
  hold(io, trial, record);
  return heldWeb(io, trial);
}
/** What the rubric reads of the plan a write left, once it is committed (steps/ready planRubric): the plan, and the web with the
 * standards `asked` of it. */
const writtenReading = (io, write) => ({ branches: write.branches, plan: () => heldPlan(io, write).view,
  web: (asked) => webWith(io, write, () => heldPlan(io, write).view, asked) });

module.exports = { writeNew, writeTo, hold, heldPlan, heldAsRead, heldWeb, filedWeb, heldTrial, writtenReading };
