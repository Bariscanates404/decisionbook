// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE grounding sources' door (contracts/sources.json, read by the record's one validator in contracts/shapes): where the team's file of
// them is, every problem of that file, or of one card as sent, that keeps it from being read as what it says, and how a binding is read.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const SOURCES = require('./sources.json');
const { DIR, bound, strayFields } = require('./shapes.cjs');
const { WORDS: { sources: W } } = require('./codes.cjs');

const FILE = `${DIR}/sources.json`; // beside the policy, committed with the plans: written by the sources verbs alone

/** Every problem of `value` as `shape` (Sources: the file; SourceSent: one card): a field of another type, a word no card holds (a
 * misspelt one would be a rule that never applies), a `when` that names nothing. [] when it holds. */
function sourceProblems(shape, value) {
  const shaped = [...bound.problems(shape, value), ...strayFields(shape, value)];
  return shaped.length ? shaped : (value.sources ?? [value])
    .filter(({ when }) => when && ![when.paths, when.prefixes].some((list) => list?.length)).map(({ id }) => filled(W.whenEmpty, { id }));
}

/** How a machine reaches a source, as typed (`mcp:<server>`, `url`) -> { door, name } (name null where the door takes none); null where
 * it names no door there is, or a door without the name it takes. */
function viaRead(via) {
  const at = via.indexOf(':');
  const [door, name] = at < 0 ? [via, null] : [via.slice(0, at), via.slice(at + 1).trim()];
  return Object.hasOwn(SOURCES.doors, door) && SOURCES.doors[door] === Boolean(name) ? { door, name } : null;
}

module.exports = { SCHEMA: SOURCES.schema, SCAN: SOURCES.scan, ANSWERED: SOURCES.states.answered, FILE, sourceProblems, viaRead };
