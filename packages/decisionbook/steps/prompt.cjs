// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
const { host: { personWords }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { isBuilding, isUnsealed } = require('../contracts/planstate.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { keepPrompt, sessionRows, worksOn } = require('./here.cjs');
const { isTaskPrompt, promptAs, promptsIn } = require('../core/prompts.cjs');
const { NEXT, promptWay, whoseRule } = require('../core/promptway.cjs');
const { openFor } = require('./open.cjs');
const { parkedWaiting } = require('./teammate.cjs');
const { plansAtWork } = require('../core/web.cjs');
const { unreadOurs } = require('../core/text/open.cjs');
const { otherTaskWhy } = require('../core/text/gate.cjs');
const { startText, startSaid, sharedPart, scopeLine } = require('../core/text/start.cjs');
const { slashLoad } = require('./skill.cjs');
const { guardCount } = require('../core/policy.cjs');
const { openItems } = require('./touch.cjs');
const { namedFiles } = require('./area.cjs');
const { branchSaid } = require('./start.cjs');
const store = require('./store.cjs');
const { branchWork } = require('./closing.cjs');

// The person's message is kept as its row, so a record made as theirs can quote it; what it answers is their AI's to record (ADR I-31).
// /resume-handoff adds DecisionBook's part; a task prompt on a guarded branch is told to plan first, or its open plan (ADR I-16): the
// message's words decide nothing of that plan. `rule`: the say item of whose words a decision holds (said after the caller's); `next`: what
// the answer gives after this (core/promptway NEXT).
async function planPrompt(event, io) {
  const text = String(event.prompt || '').trim();
  const as = promptAs(text);
  await keepPrompt(io, event.session_id, { as, text: personWords(text, io.fs.list) });
  slashLoad(io, event.session_id, text); // a skill the person loaded by its slash command
  const context = as === 'resume' ? sharedPart((await branchSaid(io, { task: text })).out.text) : null;
  if (context) return { out: { code: 'prompt-resume', context }, code: 'prompt-resume', next: NEXT.nothing };
  const { draft, next, ...out } = isTaskPrompt(text) ? await taskSaid(text, io,
    { session: event.session_id, heard: promptsIn(sessionRows(io, event.session_id)) })
    : { code: 'prompt-passed', next: NEXT.nothing }; // a slash command or a short reply asks for no work
  const { branch, web } = store.keepsPlan(io) ? await branchWork(io) : {};
  const rule = web ? whoseRule(plansAtWork(web, branch), next === NEXT.pack) : [];
  return { out, code: out.code, ...(draft && { codes: { 'draft-shown': 1 } }), rule, next };
}

const policyNudges = ({ config }) => !config || guardCount(config) > 0; // a policy that does not read guards everything, so it nudges
/** How a task meets the branch's READY plan: frozen, the work goes on from it (`goesOn`); one already closed is done, and one a session
 * with a task of its own does not work on stands beside that task (`none`: what it is told, core/promptway). */
function readyMet(io, session, plan) {
  if (isUnsealed(plan)) return { none: filled(WORDS.closedNew, { id: plan.id }) };
  return worksOn(io, session, plan) ? { goesOn: true } : { none: otherTaskWhy(plan) };
}
/** What a message that asks for work is told. -> { code, context?, say?, draft?, next } */
async function taskSaid(text, io, { session, heard }) {
  const policy = store.readPolicy(io);
  if (!policyNudges(policy)) return { code: 'prompt-passed', context: scopeLine(policy.config), next: NEXT.cards }; // no plan is asked for
  const { branch, web } = await branchWork(io);
  const items = await openItems(io, web);
  const [torn] = unreadOurs(items.unread);
  // it may be this work's plan: said instead of any way to a plan
  if (torn) return { code: torn.code, context: torn.why, next: NEXT.cards };
  const { open, whose } = await openFor(io, { web, items, branch }, text); // a draft said in its one line
  const ready = open && isBuilding(open) ? readyMet(io, session, open) : null;
  if (ready?.goesOn) return { code: 'prompt-passed', next: NEXT.cards }; // the session's start gave it, the work goes on from it
  const met = ready ?? { open, whose };
  return withDraftSaid(io, promptWay({ config: policy.config, named: namedFiles(io, text), heard, ...met }), { ...met, branch, web });
}
/** The way to a plan with the branch's draft, where it holds one, said in its one line. */
async function withDraftSaid(io, way, { open, whose, branch, web }) {
  if (!open) return way;
  const parked = way.draft ? [] : await parkedWaiting(io, web.views); // this session's own draft: its start said them
  return { ...way, say: [startSaid(startText(open, branch, { whose, parked }), whose)] };
}

module.exports = { planPrompt };
