// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. G5, the close of a plan with findings: none is left open. Each is issued, dropped, blocked, a duplicate, or decided by the person
// (their own decision of key finding.<id>); a reproduced finding that is not issued is still open. Refused with 'close-findings-open'.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { personsOwn } = require('../contracts/line.cjs');

const W = WORDS.bug.gate;
const KEY = 'finding.';

/** The findings of `bugs` (one plan's, folded) left open at the close of `view`, in words; [] when none is. */
const unsettled = (bugs, view) => bugs.filter((bug) => bug.outcome.state === 'open'
  && !view.decisions.some((d) => d.key === `${KEY}${bug.id}` && personsOwn(d)))
  .map((bug) => filled(W.open, { bug: bug.id, state: bug.verified?.result ?? bug.outcome.state, title: bug.title }));

module.exports = { unsettled };
