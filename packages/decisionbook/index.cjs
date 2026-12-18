// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// @atlasbound/decisionbook: the `decisionbook` and `protect` verbs, the hook handlers, debug, the trace vocabulary, the published shapes.
// Imports kit, and treaty for the contract verbs.
const { SHAPES, DIR } = require('./contracts/shapes.cjs');
const { vocabulary, verbs, handlers, gateRead } = require('./run/verbs.cjs');
const { decisionbook, bookDoctor: doctor, plansHere } = require('./debug/decisionbook.cjs');
const { promptsOf } = require('./steps/here.cjs');
const { readWeb, planRows, plansOf } = require('./steps/store.cjs');
const { pinsHere } = require('./steps/relied.cjs');
const { relayedKept, relayedRead, relayedOffered } = require('./steps/relayed.cjs');
const { planMeasures } = require('./core/measure.cjs');
const { bookHomeKey } = require('./steps/here.helpers.cjs');
const codes = require('./contracts/codes.cjs');

// homeStores: this repository's folder in the person's home, the prompt statements DecisionBook kept among its rows (never in the
// repository)
module.exports = { SHAPES, codes, vocabulary, verbs, handlers, gateRead, doctor,
  homeStores: (io) => [bookHomeKey(io)], debug: { decisionbook },
  keptStores: { [DIR]: codes.WORDS.keptStore },
  // the answers package.json `atlasbound.provides` names that are not an entry function as it stands: this branch's plans (id, state,
  // level, what is unmet) as `debug decisionbook` counts them, for Handoff's note; the session's prompt rows, for `debug who`; the
  // measures of every plan here opened since `since`, from the plan files alone, for `atlasbound analytics`
  answers: { plans: (io) => plansHere(io), prompts: promptsOf,
    measures: (io, { since }) => plansOf(io).views.flatMap((view) => planMeasures(view, since)) },
  // for a reader of other trees, which writes nothing: the plans' folder, each plan as the verbs fold it, a plan's records, pins by name
  reader: { dir: DIR, web: (io) => readWeb(io), rows: (io, id) => planRows(io, id), pins: (io) => pinsHere(io) },
  // for a courier of contract files (DecisionBook Team): what a provider's offer carries of its own file at a commit of its clone, the
  // copy a consumer's machine keeps of one in the home for every reading here, and what a copy holds as its own signers verify it
  relayed: { offered: relayedOffered, kept: relayedKept, read: relayedRead,
    get seatKinds() { return require('@atlasbound/treaty').ENUMS.seatKind; } } }; // treaty's shapes load only where a signer is judged
