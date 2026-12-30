// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE rules of a record by its kind, one table: what the plan refuses of it beside its shape and whose it is, and how it is stored. A write
// (steps/batch) runs them in the one order below. An `ask` is one record of a write: { io, write (steps/held), view: the plan as the write
// leaves it so far, value: the record as it is signed (core/whose), decisions: the web's where it names files or asks, evidence
// (steps/heard), tracked: git's files where the write names one, yes: a confirm's judgement }.
const { person: { isAiName } } = require('@atlasbound/kit');
const { problemOf } = require('../base/refusal.cjs');
const { questionRefused, outcomeAssumed, noForkRefused } = require('../core/ready.cjs');
const { laterUnasked, skipUnasked } = require('../core/heard.cjs');
const { startGiven } = require('../core/agreement.cjs');
const { areaRefused } = require('../core/riskarea.cjs');
const { lookRefused } = require('./looks.cjs');
const { teammatesLineRefused } = require('./teammate.cjs');
const { uncited, comparedRefused, shapeRefused, ownActRefused, withWords, revisedAt, linkStored,
  researchStored } = require('./recordrules.helpers.cjs');

// each kind's own rules, in the order they are said, asked of a record whose form holds -> [code, detail] | null. `stored`: the record as
// its line holds it (none: as signed)
const RULES = new Map(Object.entries({
  research: { refused: [({ io, write, value, evidence }) => problemOf(() => lookRefused(io, write.id, value, evidence.heard)),
    (ask) => problemOf(() => uncited(ask))], stored: researchStored },
  question: { refused: [({ view, decisions, value }) => questionRefused(view, decisions, value)] },
  assumption: { refused: [({ view, value }) => outcomeAssumed(view, value)] },
  item: { refused: [({ view, value }) => noForkRefused(view, value), (ask) => problemOf(() => uncited(ask))] },
  decision: { refused: [({ io, write, value }) => teammatesLineRefused(io, write.filed, value),
    ({ view, value }) => areaRefused(view, value)],
    stored: async ({ io, view, value }) => ({ ...value, head: await io.git.head(), revises: revisedAt(view, value) }) },
  link: { refused: [comparedRefused], stored: linkStored },
  // what changed since the person saw the plan, and their whole words where this session holds them
  confirm: { refused: [({ yes }) => yes.refused],
    stored: ({ value, yes: { amended, request, open, said } }) => ({ ...value, amended, request, open,
      ...(said !== undefined && { said }) }) },
  aside: { refused: [ownActRefused], stored: withWords },
  // when the message was typed that also tells the work to begin: the product's, never the sender's
  later: { refused: [(ask) => laterUnasked(ask.view, ask.value) ?? ownActRefused(ask)],
    stored: (ask) => ({ ...withWords(ask), start: startGiven(ask.value, { view: ask.view, heard: ask.evidence.heard }) }) },
  skip: { refused: [(ask) => skipUnasked(ask.view, ask.value) ?? ownActRefused(ask)], stored: withWords },
  shape: { refused: [shapeRefused] },
  unlink: { refused: [({ value }) => (isAiName(value.by) ? ['unlink-by-person', value.by] : null)] }, // the person's, once it is signed
}));

/** Every reason record `ask.value` is refused: whose it is (`signed`: why it is not theirs, if so), then its kind's own.
 * -> [[code, detail]] */
async function recordRefused(ask, signed) {
  const found = [signed];
  for (const rule of RULES.get(ask.value.t)?.refused ?? []) found.push(await rule(ask));
  return found.filter(Boolean);
}
/** Record `ask.value` as its line holds it. */
const recordStored = async (ask) => RULES.get(ask.value.t)?.stored?.(ask) ?? ask.value;

module.exports = { recordRefused, recordStored };
