// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. G3, evidence by kind when a turn or an agent ends: every finding tried as reproduced holds the rule for its surface with the
// bytes on disk (core/evidence: a screen bug a screenshot and an item from inside the app, a bug with no screen a log, trace, REPL
// transcript or response and why no one sees it; each file sound, its sha256 the one its record kept; a stub never counts). A plan
// whose records do not read holds the end too: the gate fails closed on its own records. Refused with 'finding-evidence-missing'.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { bugProven } = require('./evidence.cjs');

const W = WORDS.bug.gate;

/** What `found` (each { plan, bug }) and `refused` (the plans that do not read, { plan, code }) lack -> { said: in words, ids: each such
 * plan and each finding that does not hold, as the ask names them }, both empty when every reproduced finding holds. `filesOf(plan,
 * bug)`: a finding's bytes as the disk holds them; `atCapture`: the screen runner's own end, which asks no runner's mark (its stop
 * writes its own); `unread`: the sha256 of each screenshot a run took here that could not be read. */
function unevidenced(found, refused, filesOf, { atCapture = false, unread = [] } = {}) {
  const tried = found.filter(({ bug }) => bug.verified?.result === 'reproduced' && ['open', 'issued'].includes(bug.outcome.state));
  const lacking = tried.map(({ plan, bug }) => ({ id: bug.id, whys: bugProven(bug, filesOf(plan, bug), atCapture, unread).problems }))
    .filter(({ whys }) => whys.length);
  return { ids: [...refused.map(({ plan }) => plan), ...lacking.map(({ id }) => id)],
    said: [...refused.map((one) => filled(W.unreadable, one)),
      ...lacking.flatMap(({ id, whys }) => whys.map((why) => filled(W.evidence, { bug: id, why })))] };
}

module.exports = { unevidenced };
