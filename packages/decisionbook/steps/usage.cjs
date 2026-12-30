// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE tokens a plan spent and what they cost at list price, as numbers only, from the host's own transcripts (kit's one reader): at each
// turn's end the main-thread rows the plan's sessions wrote since the last one counted, and at a review agent's end the rows of its own
// transcript, are summed into one more row of the plan's file in the person's home (appended: two agents that end at once are both
// counted): its planning (before READY), its building and its review apart. Each turn is priced on its own (core/price); a turn of a model
// with no price leaves the cost not measured, never a zero. One the host writes late is counted at the next turn's end. Nothing of it but
// its counts, its model, its speed and its place is read.
const { transcript: { mainTurns } } = require('@atlasbound/kit');
const { isAfter } = require('../base/time.cjs');
const { NO_SPEND, withTurn, spendNumbers } = require('../core/price.cjs');
const { fileFor } = require('./homerows.cjs');
const { hereAdd, hereRows } = require('./here.cjs');
const { transcriptPart } = require('./model.cjs');
const { isBuilding } = require('../contracts/planstate.cjs');

const PHASES = ['plan', 'build', 'review'];

/** `turns` of `source` (a session, a review agent's transcript path) counted into plan `id`'s `phase` (plan, build, review), past the
 * last row counted from it. */
function countTurns(io, id, { source, turns, phase }) {
  const since = hereRows(io, fileFor.usage(id)).findLast((row) => row.source === source)?.last;
  const fresh = turns.filter((turn) => turn.usage && turn.at && (!since || isAfter(turn.at, since)));
  if (fresh.length) hereAdd(io, fileFor.usage(id), { source, phase, last: fresh.at(-1).at, spent: fresh.reduce(withTurn, NO_SPEND) });
}

/** A turn's end under plan `view` (its planning while a draft, its building once READY): the session's new rows counted into it. */
function keepUsage(io, event, view) {
  if (!view || !event.session_id) return;
  countTurns(io, view.id, { source: event.session_id, turns: mainTurns(transcriptPart(io, event.transcript_path, 'tail')),
    phase: isBuilding(view) ? 'build' : 'plan' });
}

/** What plan `id` spent in `phases`, as a flow row's numbers with `prefix`: its counts and, where every row had a price, its cost in
 * cents; none kept: none, never a zero. */
function spentOf(io, id, phases, prefix = '') {
  const rows = hereRows(io, fileFor.usage(id));
  if (!rows.length) return {};
  return spendNumbers(rows.filter((row) => phases.includes(row.phase)).reduce((all, { spent }) => Object.fromEntries(Object.keys(NO_SPEND)
    .map((key) => [key, all[key] + spent[key]])), NO_SPEND), prefix);
}

/** What one run's `turns` (a review agent's own) spent, as numbers: its counts and, where every row had a price, its cost in cents. */
const turnsSpent = (turns) => spendNumbers(turns.filter((turn) => turn.usage).reduce(withTurn, NO_SPEND));

module.exports = { keepUsage, countTurns, spentOf, turnsSpent, PHASES };
