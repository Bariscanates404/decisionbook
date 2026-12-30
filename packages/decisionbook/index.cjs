// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// @atlasbound/decisionbook: the `decisionbook` and `protect` verbs, the hook handlers, debug, the trace vocabulary, the published shapes.
// Imports kit, and treaty for the contract verbs.
const { SHAPES, DIR } = require('./contracts/shapes.cjs');
const { vocabulary, verbs, handlers, gateRead, shellGateRead } = require('./run/verbs.cjs');
const { decisionbook, bookDoctor: doctor } = require('./debug/decisionbook.cjs');
const { plansHere } = require('./steps/plans.cjs');
const { promptsOf } = require('./steps/here.cjs');
const { readWeb, planRows, plansOf } = require('./steps/store.cjs');
const { pinsHere } = require('./steps/relied.cjs');
const { relayedKept, relayedRead, relayedOffered } = require('./steps/relayed.cjs');
const { planMeasures } = require('./core/measure.cjs');
const { bookHomeKey } = require('./steps/homerows.cjs');
const { anyOverlap, overlapCells } = require('./base/glob.cjs');
const { isOpenState } = require('./contracts/planstate.cjs');
const { decisionPlace } = require('./core/fold.cjs');
const codes = require('./contracts/codes.cjs');

// homeStores: this repository's folder in the person's home, the prompt statements DecisionBook kept among its rows (never in the
// repository)
module.exports = { SHAPES, codes, vocabulary, verbs, handlers, gateRead, shellGateRead, doctor,
  homeStores: (io) => [bookHomeKey(io)], debug: { decisionbook },
  keptStores: { [DIR]: codes.WORDS.keptStore },
  // the answers package.json `atlasbound.provides` names that are not an entry function as it stands: this branch's plans (id, state,
  // level, what is unmet) as `debug decisionbook` counts them, for Handoff's note; the session's prompt rows, for `debug who`; the
  // measures of every plan here opened since `since`, from the plan files alone, for `atlasbound analytics`
  answers: { plans: plansHere, prompts: promptsOf,
    measures: (io, { since }) => plansOf(io).views.flatMap((view) => planMeasures(view, since)) },
  // for a reader of other trees, which writes nothing: the plans' folder, each plan as the verbs fold it, a plan's records, pins by name;
  // `overlap`: whether two plans' files or globs meet, and `overlapCells`, what that costs; `isOpenState`: whether a plan's state is an
  // open one; `decisionPlace`: the files a decision record names as its place
  reader: { dir: DIR, web: (io) => readWeb(io), rows: (io, id) => planRows(io, id), pins: (io) => pinsHere(io),
    overlap: anyOverlap, overlapCells, isOpenState, decisionPlace },
  // for a courier of contract files (DecisionBook Team): what a provider's offer carries of its own file at a commit of its clone, the
  // copy a consumer's machine keeps of one in the home for every reading here, and what a copy holds as its own signers verify it
  relayed: { offered: relayedOffered, kept: relayedKept, read: relayedRead,
    get seatKinds() { return require('@atlasbound/treaty').ENUMS.seatKind; } } }; // treaty's shapes load only where a signer is judged
