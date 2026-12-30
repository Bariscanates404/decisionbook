// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. `debug decisionbook` as a person reads it: every plan on the branch with why it is or is not READY and whether a yes may be
// recorded, the plan files refused, what the session read and was told, the promises kept, and where the person's statements are.
const { text: { lines: { filled, counted } } } = require('@atlasbound/kit');
const { WORDS, shortOf, branchWord } = require('../../contracts/codes.cjs');
const { amendedText, levelLine } = require('./records.cjs');
const { stateLine } = require('./sources.cjs');

/** One plan: its state and level, the rubric rows a draft misses, a READY not confirmed on this machine, what changed
 * after the yes, and whether a person's prompt came after it in this session. */
function planStateLine(plan, session) {
  const missing = plan.unmet.length ? filled(WORDS.debugNotReady, { rows: plan.unmet.join(', ') }) : '';
  const askedOnce = plan.here === false ? `; ${WORDS.askedOnce}` : '';
  const asked = WORDS.prompted[plan.asked];
  const prompted = plan.asked ? `; ${filled(WORDS.promptedSince, { session, asked })}` : '';
  const amended = amendedText(plan.amended);
  return `${plan.id} ${plan.state}, ${levelLine(plan.level)}${missing}${askedOnce}${amended}${prompted}`;
}

/** How the asking session began, what it read and by which door, the decisions the pack said in it. */
function sessionLines({ session, began, read, packed }) {
  const resumed = began.resumed ? WORDS.saidYes : WORDS.saidNo;
  const start = filled(WORDS.sessionBegan, { session, as: began.as, resumed });
  const reads = read.map((r) => filled(WORDS.sessionRead, { session, door: r.door, id: r.id }));
  const pack = packed.length ? [filled(WORDS.sessionPack, { session, ids: packed.join(', ') })] : [];
  return [...(began.as ? [start] : []), ...reads, ...pack];
}

function promiseLine(p) {
  const names = p.names.join(', ') || WORDS.promiseModule;
  return filled(WORDS.promiseGives, { file: p.file, names, text: p.text, from: p.from });
}

function debugText(out) {
  const states = out.plans.map((plan) => planStateLine(plan, out.session));
  const plans = states.length ? states : [WORDS.noPlanHere];
  const refused = out.refused.map((r) => filled(WORDS.debugRefused, { id: r.id, code: r.code }));
  const promises = out.promises.map(promiseLine);
  const kept = out.kept.at ? filled(WORDS.keptAt, out.kept) : WORDS.keptNoHome;
  const journal = out.journal === 'read' ? [] : [WORDS.journal[out.journal]];
  const unknown = out.home.unknown.map((one) => filled(WORDS.homeUnknown, one));
  const branch = filled(WORDS.debugBranch, { branch: branchWord(out.branch) });
  return [branch, ...plans, ...refused, ...out.open, ...sessionLines(out), ...promises, kept, ...unknown, ...journal].join('\n');
}

/** The doctor's answer: how many plans read, or each file or line that does not (a policy, the sources file, then `open`: the open items'
 * own lines); then what is known of the team's sources, which never makes it a problem but where their file does not read. */
function doctorSaid({ refused, views }, open, { unreadable, ...sources }) {
  const policy = refused.filter((one) => one.code === 'policy-unreadable')
    .map(({ id, code }) => filled(WORDS.debugRepair, { id, code, what: shortOf(code) }));
  const torn = unreadable ? [`${shortOf('sources-unreadable')} (${unreadable})`] : [];
  const unread = [...policy, ...torn, ...open];
  const plans = unread.length ? unread : [filled(WORDS.debugPlansHere, { plans: counted(views.length, WORDS.planUnit) })];
  return { ok: !unread.length, says: [...plans, ...(unreadable || policy.length ? [] : [stateLine(sources)])].join('; ') };
}

module.exports = { debugText, doctorSaid };
