// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A plan's measures, folded from its own records and nothing else (no trace, no session, no model): that it is measured work, the
// seconds from its opening to its first READY and to its first close, and each gap found in it, once by its id. A measure's event id is
// fixed by the plan, its kind and a gap's id, so the same fold gives the same record and a repeat is never a second one. Only a plan
// opened at or after `since` (when measuring began) yields any, so nothing is measured back; and none before its first READY.
const { hash: { sha256 }, text: { lines: { dayOf } } } = require('@atlasbound/kit');
const { isBefore, isTime, secondsBetween } = require('../base/text.cjs');

const SCHEMA = 'measurement/1';
const SOURCE = 'decisionbook-record/1'; // what a measure is folded from: the plan's own records
const TIMED = [['ready-seconds', 'builtAt'], ['closed-seconds', 'closedAt']]; // each kind, and the first moment the fold kept for it
const NO_GAP = 'na'; // a gap item that says the gap does not apply to this change: no gap was there

/** One measure of `view`, its day the day the plan was opened; valid where its value cannot be below zero (a clock set back can). */
const measureOf = (view, { kind, value, unit, gap = '' }) => ({ schema: SCHEMA, event: sha256(`${view.id}\n${kind}\n${gap}`), plan: view.id,
  kind, value, unit, day: dayOf(view.at), source: SOURCE, valid: Number.isFinite(value) && value >= 0 });

/** planMeasures(view, since) -> [measure]: none for a plan never READY, with no opening time, or opened before `since` (or with none). */
function planMeasures(view, since) {
  if (!isTime(since) || !isTime(view.at) || isBefore(view.at, since) || !isTime(view.builtAt)) return [];
  const timed = TIMED.filter(([, field]) => isTime(view[field]))
    .map(([kind, field]) => ({ kind, value: secondsBetween(view.at, view[field]), unit: 'seconds' }));
  const gaps = view.gaps.filter((g) => g.status !== NO_GAP).map((g) => ({ kind: 'gap', value: 1, unit: 'gap', gap: g.gap }));
  return [{ kind: 'work', value: 1, unit: 'plan' }, ...timed, ...gaps].map((one) => measureOf(view, one));
}

module.exports = { planMeasures };
