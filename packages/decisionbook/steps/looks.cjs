// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A look in a source the team named, as a write records it: judged on the card it names and on what the plan's sessions called and read
// (their receipts: steps/receipts, steps/here); and, where a source could not be used, what the person is to hear.
const { isLook } = require('../contracts/shapes.cjs');
const { ANSWERED } = require('../contracts/sources.cjs');
const { sourceNamed } = require('../core/sources.cjs');
const { lookUnmade } = require('../core/looks.cjs');
const { boundHere } = require('./bindings.cjs');
const { readsByPlan } = require('./here.cjs');
const store = require('./store.cjs');

/** A look in no source the team named here is refused (thrown, as every reader of the cards does), and so is one that says it answered
 * where nothing of plan `id`'s sessions shows it was made (core/looks). -> [code, detail] | null */
function lookRefused(io, id, record, heard) {
  if (!isLook(record)) return null;
  sourceNamed(store.teamSources(io), record.source);
  return lookUnmade(record, boundHere(io)[record.source] ?? null, { ...readsByPlan(io)(id), heard });
}
/** The sources these records say could not be used, each with its name and its line for one who has no access. */
const unusedSources = (io, records) => records.filter((record) => isLook(record) && !ANSWERED.includes(record.state))
  .map(({ source, state }) => ({ state, ...sourceNamed(store.teamSources(io), source) }));

module.exports = { lookRefused, unusedSources };
