// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE tokens a plan spent and what they cost at list price, as numbers only, from the host's own transcripts (kit's one reader): at each
// turn's end the main-thread rows the plan's sessions wrote since the last one counted, and at a review agent's end the rows of its own
// transcript, are added to the plan's totals in the person's home: its planning (before READY), its building and its review apart. Each
// row is priced on its own (core/price); a row of a model with no price leaves the cost not measured, never a zero. A row the host writes
// late is counted at the next turn's end. Nothing of a row but its counts, its model, its speed and its place is read.
const { host: { mainTurns } } = require('@atlasbound/kit');
const { isAfter } = require('../base/time.cjs');
const { NO_SPEND, withTurn, spendNumbers } = require('../core/price.cjs');
const { fileFor } = require('./here.helpers.cjs');
const { hereKeep, hereValue } = require('./here.cjs');
const { transcriptPart } = require('./model.cjs');

const PHASES = ['plan', 'build', 'review'];

/** `turns` of `source` (a session, a review agent's transcript path) counted into plan `id`'s `phase` (plan, build, review), past the
 * last row counted from it. */
function countTurns(io, id, { source, turns, phase }) {
  const kept = hereValue(io, fileFor.usage(id)) ?? { sessions: {}, ...Object.fromEntries(PHASES.map((one) => [one, NO_SPEND])) };
  const since = kept.sessions[source];
  const fresh = turns.filter((turn) => turn.usage && turn.at && (!since || isAfter(turn.at, since)));
  if (!fresh.length) return;
  hereKeep(io, fileFor.usage(id), { ...kept, sessions: { ...kept.sessions, [source]: fresh.at(-1).at },
    [phase]: fresh.reduce(withTurn, kept[phase]) });
}

/** A turn's end under plan `view` (its planning while a draft, its building once READY): the session's new rows counted into it. */
function keepUsage(io, event, view) {
  if (!view || !event.session_id) return;
  countTurns(io, view.id, { source: event.session_id, turns: mainTurns(transcriptPart(io, event.transcript_path, 'tail')),
    phase: view.state === 'ready' ? 'build' : 'plan' });
}

/** What plan `id` spent in `phases`, as a flow row's numbers with `prefix`: its counts and, where every row had a price, its cost in
 * cents; none kept: none, never a zero. */
function spentOf(io, id, phases, prefix = '') {
  const kept = hereValue(io, fileFor.usage(id));
  if (!kept) return {};
  return spendNumbers(phases.map((phase) => kept[phase]).reduce((all, one) => Object.fromEntries(Object.keys(NO_SPEND)
    .map((key) => [key, all[key] + one[key]])), NO_SPEND), prefix);
}

/** What one run's `turns` (a review agent's own) spent, as numbers: its counts and, where every row had a price, its cost in cents. */
const turnsSpent = (turns) => spendNumbers(turns.filter((turn) => turn.usage).reduce(withTurn, NO_SPEND));

module.exports = { keepUsage, countTurns, spentOf, turnsSpent, PHASES };
