// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The rows of the inbox: what of the plans here waits for a person, each row what it waits on, in the one order they are said.
const { UNANSWERED, questionState, holdsClose, conflictsIn, lineIn } = require('../contracts/line.cjs');
const { isDraft, isMadeReady, isAside, isOpenState, isUnsealed } = require('../contracts/planstate.cjs');
const { openLines } = require('./text/open.cjs');
const { heldCauses } = require('./rubric.cjs');

const WAITS = ['unread', 'trust', 'lost', 'question', 'parked', 'ready', 'aside']; // the order the rows are said in

/** A plan's rows that wait for a person, each { id, branch, title, waits } and what it waits on. */
function waitingOf(v) {
  const row = { id: v.id, branch: v.branch, title: v.title };
  // each open question, but one parked with someone else (a row of its own); of a plan built from, also one answered that holds its close
  const questions = v.questions.map((q) => [q, questionState(v, q)])
    .filter(([q, { state }]) => (UNANSWERED.includes(state) ? !q.to : !isDraft(v) && holdsClose(v, q)))
    .map(([q, { later, assumed }]) => ({ ...row, waits: 'question', q: q.q, text: q.text, proposal: q.proposal, later, assumed }));
  if (isDraft(v)) return questions;
  // parked: an older READY of its branch; held: it covers no edit, and by what (core/rubric heldCauses: every cause, by the gate's codes)
  // one unsealed waits for the one commit of its record
  if (isMadeReady(v)) {
    const heldBy = heldCauses(v).map((cause) => cause.code);
    return [...questions, { ...row, waits: 'ready', held: heldBy.length > 0, heldBy, unsealed: isUnsealed(v) }];
  }
  return isAside(v) ? [{ ...row, waits: 'aside', said: v.aside.said, asideBy: v.aside.by }] : [];
}

/** Each conflict an open plan's line is in (core/validity), once however many plans it runs through: one question for the person,
 * which holds. Its row stands with the first of its open plans, one of `branch` where there is one. */
function conflictRows(views, branch) {
  const open = views.filter((v) => isOpenState(v.state));
  return conflictsIn(open.flatMap((v) => v.decisions)).map((conflict) => {
    const holders = open.filter((v) => conflict.plans.includes(v.id));
    const v = holders.find((holder) => holder.branch === branch) ?? holders[0];
    return { id: v.id, branch: v.branch, title: v.title, waits: 'question', q: lineIn(conflict, v.id).key, conflict };
  });
}

/** The open items as rows, each with the one line every reader says: a plan file not read (its branch cannot be) and the trust list are
 * here; a lost plan's row stands for the plan. */
function itemRows(web, items, branch) {
  const lines = openLines(items);
  const branchOf = (id) => web.views.find((v) => v.id === id).branch;
  return [...items.unread.map(({ id }) => ({ id, branch, waits: 'unread' })), ...items.trust.map(() => ({ id: null, branch, waits: 'trust' })),
    ...items.lost.map((l) => ({ id: l.plan, branch: branchOf(l.plan), waits: 'lost' }))].map((row, i) => ({ ...row, line: lines[i] }));
}

/** The plans whose own rows are said: a lost plan's item stands for it, and where the person set it aside that row too (aside clears no
 * item). */
const plansTold = (web, items) => web.views.filter((v) => isAside(v) || !items.lost.some((l) => l.plan === v.id));
/** Every row of `web`, on `branch` or off it (`items`: steps/touch openItems; `told`: plansTold; `parked`: the questions of those that wait
 * with a teammate), by what it waits on. */
function inboxRows(web, { branch, items, told, parked }) {
  const all = [...itemRows(web, items, branch), ...conflictRows(told, branch), ...told.flatMap(waitingOf),
    ...parked.map((row) => ({ ...row, waits: 'parked' }))];
  return WAITS.flatMap((waits) => all.filter((r) => r.waits === waits));
}

module.exports = { plansTold, inboxRows };
