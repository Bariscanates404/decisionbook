// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// This branch's plans as Handoff's note asks them at every message (no walk, no trace row) and as `debug decisionbook` shows them: the
// state, the level, what is unmet or holds one, the decisions that stand and what is open.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { PLAN, isDraft, isMadeReady, isClosed } = require('../contracts/planstate.cjs');
const { isTheirs, UNANSWERED, questionsIn, isShown, conflictsIn, lineIn, isReplaced } = require('../contracts/line.cjs');
const { heldCauses } = require('../core/rubric.cjs');
const { heldTitles } = require('../core/text/gate.cjs');
const { openQuestionText } = require('../core/text/records.cjs');
const { promptedSince } = require('./here.cjs');
const { branchWork } = require('./closing.cjs');
const { isTrusted } = require('./trust.cjs');

const SAID_ABOVE = ['plan-conflict', 'ready-open-question']; // held causes whose conflict or question is a line of its own
/** The plans of `branch` in `web`, each with its state, what it lacks or is held by, and what of it is the person's. */
function plansSaid(io, { branch, web }) {
  return web.views.filter((v) => v.branch === branch).map((v) => [v, isMadeReady(v) ? heldCauses(v) : []]).map(([v, causes]) => ({
    id: v.id,
    state: isClosed(v) ? PLAN.closed : v.state, // one unsealed is worked under still, and closed all the same
    level: v.level,
    unmet: (isDraft(v) ? v.unmet : causes).map((row) => row.code), // of a READY plan what holds it, as the gate names it
    here: v.ready ? isTrusted(io, v) : null, // no yes here: asked once at the gate
    asked: io.session ? promptedSince(io, v.at) : null, // may a confirm be the person's yes in this session
    amended: v.amended, // what changed the plan after that yes
    // for Handoff's note: the person's decisions that stand (none replaced, none in a conflict), and the blocking questions asked of them
    decided: v.decisions.filter((d) => isShown(d) && !isReplaced(d) && isTheirs(d) && !d.conflict)
      .map((d) => ({ key: d.key, value: d.value, ...(d.said ? { said: d.said } : {}) })),
    open: [...conflictsIn(v.decisions).map((conflict) => filled(WORDS.debugConflict, { key: lineIn(conflict, v.id).key })),
      ...questionsIn(v, UNANSWERED).filter((q) => q.blocking).map((q) => openQuestionText(v, q)),
      ...causes.filter(({ code }) => !SAID_ABOVE.includes(code)).map(({ code }) => heldTitles([code]))],
  }));
}
const plansHere = async (io) => plansSaid(io, await branchWork(io));

module.exports = { plansHere, plansSaid };
