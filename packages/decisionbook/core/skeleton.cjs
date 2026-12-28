// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE; what a plan still needs at its level as fill-in records, built row by row from the rubric that decides READY (core/rubric: each
// row's `fill` beside its `holds`), so the shape handed is the shape READY reads. Every "" is the AI's to fill; the person's answers and
// yes are a separate part, never filled by the AI.
const { levelRows } = require('../contracts/rubric.cjs');
const { ROWS, unmet } = require('./rubric.cjs');
const { times, ai } = require('../base/fill.cjs');
const { raisesOf } = require('./looks.cjs');

/** The records `rows` (rubric ids) still need on `view` at `level`: { ai, person, rows } (rows: the ids that asked for any). `files`: the
 * paths to plan when the view plans none yet. */
function skeletonOf(view, level, { rows = null, files = [], danger = [] } = {}) {
  const wanted = rows && [...rows, ...rows.map((id) => ROWS[id].with).filter(Boolean)];
  const asked = levelRows(level, raisesOf(view)).filter((row) => !wanted || wanted.includes(row.id));
  const checksRow = asked.find((row) => row.id === 'checks');
  // the command row alone adds one check that carries it
  const commandOnly = !checksRow && asked.some((row) => row.id === 'command') ? 1 : 0;
  const added = checksRow ? checksRow.floor[level] - view.checks.length : commandOnly;
  const checks = [...view.checks.map((c) => c.id), ...times(added, (i) => `AC-${view.checks.length + i + 1}`)];
  const parts = asked.map(
    (row) => [row.id, ROWS[row.id].fill ? ROWS[row.id].fill(view, row.floor[level], { files, checks, danger, commandOnly }) : ai([])]);
  // a row the records of another fill (command: a check's) still counts as needed
  const missing = unmet(view, level, danger).map((u) => u.id);
  return { ai: parts.flatMap(([, p]) => p.ai), person: parts.flatMap(([, p]) => p.person),
    rows: parts.filter(([id, p]) => p.ai.length + p.person.length || missing.includes(id)).map(([id]) => id) };
}

module.exports = { skeletonOf };
