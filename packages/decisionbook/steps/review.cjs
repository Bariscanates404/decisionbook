// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE review steps' two ends at the host (core/review), each step run by its own agent (contracts/method `reviewSteps`): SubagentStart
// hands the agent the pack of the branch's READY plan for the step of its id its run serves, so the session that calls it cannot trim it
// (a step the plan does not run now: why, and nothing kept); SubagentStop reads the agent's last message, and the product itself writes
// the `review` record (a type only its verb writes: no session sends one) with the step's place, the verdict, the counts, the model
// family the agent's own transcript names, whether it loaded the skill its step names (its Skill call there) and the tree it reviewed.
// A message with no VERDICT line writes nothing; what the review spent is counted into the plan either way.
const { transcript: { agentTurns }, errors: { fail } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { familyOf } = require('../core/method.cjs');
const { isMadeReady } = require('../contracts/planstate.cjs');
const { toldCauses } = require('../core/gate.cjs');
const { causeText } = require('../core/text/gate.cjs');
const { methodMovedWhy } = require('../core/text/method.cjs');
const { reviewRead, reviewPack, stepServed, roundOf, notServedWhy, reviewStates } = require('../core/review.cjs');
const { isTime, secondsSince } = require('../base/time.cjs');
const METHOD = require('../contracts/method.json');
const { transcriptPart } = require('./model.cjs');
const { countTurns, turnsSpent } = require('./usage.cjs');
const { branchWork, planBuilt } = require('./closing.cjs');
const { proofTree, keepRun } = require('./tree.cjs');
const store = require('./store.cjs');
const { seamsNow } = require('./seam.cjs');

const none = { out: { code: 'review-none' }, code: 'review-none' };
// the review step an agent runs, by the agent's name
const HUNT = METHOD.bugHunt.step;
const STEP_OF = Object.fromEntries(Object.entries(METHOD.reviewSteps).map(([step, agent]) => [agent, step]));
// the bug hunt's lens worker is handed its step's pack at its start (its stop keeps no record: what it spent is counted into the plan)
const PACKED_FOR = { ...STEP_OF, [METHOD.bugHunt.lens]: HUNT };

/** SubagentStart of a review step's agent: the pack of the branch's READY plan for the step of its id its run serves; a step its method
 * names but the plan does not run now: why; none READY, or no such step: nothing. */
async function reviewStarts(event, io) {
  const view = await planBuilt(io);
  const id = PACKED_FOR[event.agent_type];
  const proof = view && id ? await proofTree(io, view) : null;
  const served = proof && stepServed(view, proof.tree, id);
  const why = proof && !served && notServedWhy(view, id);
  if (why) return { out: { code: 'review-not-run', plan: view.id, context: why }, code: 'review-not-run' };
  if (!served) return none;
  const seams = served[0].step === HUNT ? await seamsNow(io, view) : null;
  return { out: { code: 'review-pack', plan: view.id, context: reviewPack(view, proof, served, seams).join('\n') }, code: 'review-pack' };
}

// what the agent's own rows say of its run: its model family and effort level, and whether it called the Skill tool for `skill`; no
// row read (its transcript outside the person's home, or no path handed): the load is unread, never said as not loaded
function agentRun(turns, skill) {
  const loaded = turns.some((turn) => turn.tools.some((tool) => tool.name === 'Skill' && tool.input.skill === skill?.name));
  const effort = turns.findLast((turn) => turn.effort)?.effort;
  return { family: familyOf(turns.findLast((turn) => turn.model)?.model), ...(effort && { effort }),
    ...(skill && { skill: (!turns.length && 'unread') || (loaded ? 'loaded' : 'not-loaded') }) };
}

// what one run of the agent's step `served` took, as numbers: its round, its seconds from its own first row to `now`, its tokens and,
// where every row has a price, its cost in cents
function runNumbers(view, served, turns, now) {
  const first = turns.find((turn) => isTime(turn.at))?.at;
  return { round: roundOf(view, served), ...(first && { seconds: secondsSince(first, now) }), ...turnsSpent(turns) };
}

/** What every review agent's stop reads first: the branch's READY plan and the agent's own rows (its transcript's first MiB, where the
 * skill it was told to load first stands), with what the run spent counted into the plan. -> { view, turns } */
async function agentEnded(event, io) {
  const view = await planBuilt(io);
  const path = event.agent_transcript_path;
  const turns = view ? agentTurns(transcriptPart(io, path, 'head')) : [];
  if (view && path) countTurns(io, view.id, { source: String(path), turns, phase: 'review' }); // what the review spent
  return { view, turns };
}

/** The trace code of whether the agent loaded the skill its step names, where it names one and its rows were read. */
const SKILL_CODE = { loaded: 'skill-review-loaded', 'not-loaded': 'skill-review-unloaded' };
const skillCodes = (run) => (SKILL_CODE[run.skill] ? { [SKILL_CODE[run.skill]]: 1 } : {});

/** THE record of a review an agent ran: `said` (its verdict and counts, `more`: what its step adds) kept on the plan with the step's place,
 * what the agent's rows say of its run and the tree it reviewed; its run kept as one of that tree's. -> the stop's answer */
function keepReview(io, { view, served, proof, turns, said, more = {} }) {
  const [step, place] = served;
  const run = agentRun(turns, step.skill);
  const passed = said.verdict === 'pass';
  keepRun(io, view.id, { command: `review ${step.step}`, green: passed }, proof);
  store.put(io, view.id, { t: 'review', step: step.step, place, by: 'agent', ...said, ...run, tree: proof.tree, ...more });
  const n = { passed: Number(passed), important: said.important, minor: said.minor, ...runNumbers(view, served, turns, io.clock.now()) };
  const code = `review-${said.verdict}`;
  return { out: { code, plan: view.id }, code, n, codes: { [`step-${step.step}`]: 1, ...skillCodes(run) } };
}

/** SubagentStop of a review step's agent: its answer kept as the plan's review record of the step its run serves, by the product, and
 * the run's numbers traced by its step (whether it passed, its findings, its round, seconds, tokens, cost); no answer read: nothing
 * kept. */
async function reviewEnds(event, io) {
  const { view, turns } = await agentEnded(event, io);
  const said = reviewRead(event.last_assistant_message);
  if (!view || !said.verdict) return { out: { code: 'review-unread' }, code: 'review-unread' };
  const proof = await proofTree(io, view);
  const served = STEP_OF[event.agent_type] && stepServed(view, proof.tree, STEP_OF[event.agent_type]);
  return served ? keepReview(io, { view, served, proof, turns, said }) : none;
}

/** What a review of a READY plan says first: `held`, every cause that holds it, as its close would refuse it; `unresolved`, why its method
 * does not resolve here, so that no step of it is known. */
function holdsReview(view) {
  const held = isMadeReady(view) ? toldCauses(view).map(causeText).join(' ; ') : '';
  return { ...(held && { held }), ...(view.ready && view.method?.refusal && { unresolved: methodMovedWhy(view) }) };
}
/** `review <id>`: each review step of the plan as it stands on its work now (owed or done, an agent's rounds, or why it does not run
 * here), and the pack the review agent is handed for the first agent's step still owed. Looks only. */
async function reviewShow({ rest: [id] }, io) {
  if (!id) throw fail('plan-args', WORDS.usage.review);
  store.readPlan(io, id); // a plan not here is refused by its one reader
  const view = (await branchWork(io, { config: store.bookConfig(io) })).web.views.find((v) => v.id === id);
  const proof = await proofTree(io, view);
  const served = stepServed(view, proof.tree);
  const seams = served?.[0].step === HUNT ? await seamsNow(io, view) : null;
  const out = { id, method: view.method?.id ?? null, steps: reviewStates(view, proof.tree),
    pack: served ? reviewPack(view, proof, served, seams) : [], ...holdsReview(view) };
  return { out, code: 'review-shown' };
}

module.exports = { reviewStarts, reviewEnds, reviewShow, agentEnded, keepReview, none, HUNT, STEP_OF };
