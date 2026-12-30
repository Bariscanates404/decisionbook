// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The place this repository's usage is for: the name of the data home it has now (steps/home toldName) and since when, kept beside the
// queue. A report is made for the place it was counted in and goes to no other: another waits here for its own, and expires by the
// queue's bounds. What was counted before a place was seen is no report of it. A place whose reports were held here and that is connected
// now is said once, with how many days wait for it (`untold`: the day it was seen connected), before the first of them goes.
const { text: { lines: { dayOf, counted } }, trace: { TRACE_DIR } } = require('@atlasbound/kit');
const { PATHS, UNSENT } = require('../contracts/shapes.cjs');
const { recordAt, writeRecord } = require('../contracts/helpers.cjs');
const { sentence } = require('../contracts/codes.cjs');
const { toldName } = require('./home.cjs');
const { queued } = require('./collect.cjs');

/** The record of the place after `home` was seen at `now`: `was` as it is while nothing changed. */
function placeAfter(was, home, now) {
  const name = toldName(home);
  const held = home.to === 'held';
  if (was?.name !== name) return { name, since: now, held, untold: null };
  if (was.held === held) return was;
  return { ...was, held, untold: !held && home.to === 'team' ? dayOf(now) : null };
}
/** This repository's place now that `home` is its data home, written where it changed; a repository with no trace has none to keep, but
 * where its first row comes now (`isFirst`); one that never had another than AtlasBound's needs no record, for a process that finds another
 * says so before it counts (`placed`). */
function placeKept(io, home, isFirst = false) {
  const was = recordAt(io.fs, PATHS.place);
  if (was === null && home.to === 'vendor') return { name: toldName(home), since: '', held: false, untold: null };
  const place = placeAfter(was, home, io.clock.now());
  if (place !== was && (isFirst || io.fs.list(TRACE_DIR) !== null)) writeRecord(io.fs, PATHS.place, place);
  return place;
}

/** The line that says how many held days go to the place now that the clone is connected, once; null: none is to be said. */
function heldDaysLine(io, place) {
  if (place.untold === null) return null;
  const days = new Set(queued(io).items.filter((item) => UNSENT.includes(item.state) && item.home === place.name).map((item) => item.day));
  writeRecord(io.fs, PATHS.place, { ...place, untold: null });
  return days.size ? sentence('heldGoes', { days: counted(days.size, 'day'), server: place.name }) : null;
}

module.exports = { placeKept, heldDaysLine };
