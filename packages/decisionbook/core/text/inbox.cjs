// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. What `inbox` says: what waits for the person on this branch, then in the plans pulled from other branches, one line each, on one
// screen.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS, shortOf, SHOWN: { inbox: shown }, branchWord } = require('../../contracts/codes.cjs');
const { boundedLines } = require('./budget.cjs');
const { jsonCall } = require('./calls.cjs');
const { lineAs, parkedText, putOffSaid, teamLines } = require('./records.cjs');
const { heldTitles } = require('./gate.cjs');
const { says: { inbox: { bytes: INBOX_BYTES } } } = require('../../contracts/bounds.json');

/** An open question (records lineAs): its words, what was proposed, who put it off. */
const QUESTION_WAITING = {
  head: (r) => `${shown.q(r.q)}:`,
  line: (r) => `${shown.q(r.q)}: ${shown.text(r.text)}${
    r.proposal ? filled(WORDS.inboxProposed, { proposal: shown.proposal(r.proposal) }) : ''}${putOffSaid(r.later, r.assumed)}`,
};
const WAITING = {
  question: (r) => lineAs(r, QUESTION_WAITING),
  parked: parkedText,
  ready: (r) => filled((r.unsealed && WORDS.inboxUnsealed) || (r.held ? WORDS.inboxHeld : WORDS.inboxReady),
    { id: r.id, title: shown.title(r.title), held: r.held && heldTitles(r.heldBy) }),
  aside: (r) => filled(WORDS.inboxAside, { title: shown.title(r.title), by: shown.by(r.asideBy), said: shown.said(r.said) }),
};
const pulledFrom = (r) => (r.by === undefined ? '' : filled(WORDS.inboxOn, { branch: shown.branch(branchWord(r.branch)),
  by: r.by ? filled(WORDS.byWho, { who: shown.by(r.by) }) : '' }));
/** How many rows wait on each thing, and the open items among them (an unfinished merge, a lost plan) where there are any. */
function waitCounts(rows) {
  const items = rows.filter((r) => r.line).length;
  const count = (waits) => [waits, rows.filter((r) => r.waits === waits).length];
  return { ...Object.fromEntries(Object.keys(WAITING).map(count)), items: items ? filled(WORDS.inboxItems, { n: items }) : '' };
}
const inboxLine = (r) => r.line ?? `- ${r.id}${pulledFrom(r)} ${WAITING[r.waits](r)}`; // an open item's line names its plan itself

/** The policy where it does not read (`refused`), this branch's rows under their counts (none waits: that line), the pulled ones' rows. */
function inboxText({ branch, here, pulled, refused = [] }) {
  const policy = refused.filter(({ code }) => code === 'policy-unreadable').map(({ code }) => `${WORDS.tell} ${shortOf(code)}.`);
  const parts = [[here.length || policy.length ? WORDS.inboxHere : WORDS.inboxNone, here],
    ...(pulled.length ? [[WORDS.inboxPulled, pulled]] : [])];
  const said = shown.branch(branchWord(branch));
  const [head, ...list] = parts.flatMap(([words, rows]) => [filled(words, { branch: said, ...waitCounts(rows) }),
    ...rows.map(inboxLine)]);
  return boundedLines({ head: [...policy, head], list, tail: teamLines([...here, ...pulled]), max: INBOX_BYTES, more: jsonCall('inbox') }).join('\n');
}

module.exports = { inboxText };
