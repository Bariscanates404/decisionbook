// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The review verb's answer as lines: the plan's review steps as they stand on its work now, then the pack its agent is handed.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../../contracts/codes.cjs');

// a step's state: not run here and why; owed or done, and where an agent's runs asked for fixes, how many of its rounds
const stateOf = ({ owed, skip, fixes, rounds }) => (skip ? filled(WORDS.reviewNotRun, { why: skip })
  : [WORDS.reviewStepState[owed ? 'owed' : 'done'], ...(fixes ? [filled(WORDS.reviewStepState.rounds, { fixes, rounds })] : [])].join(', '));

/** `review <id>` -> its text. */
function reviewShowText({ id, method, steps, pack, held }) {
  if (!steps.length) return filled(held ? WORDS.reviewShowHeld : WORDS.reviewShowNone, { id, why: held });
  return [filled(WORDS.reviewShowHead, { id, method }), ...steps.map((one) => `  ${one.line}: ${stateOf(one)}`),
    ...(pack.length ? [WORDS.reviewShowPack, ...pack] : [])].join('\n');
}

module.exports = { reviewShowText };
