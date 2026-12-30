// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The review steps a method names (contracts/method `reviewSteps`: decisions-diff, bug-hunt, each run by its own agent): the pack
// an agent is handed at its start (the person's decisions in their words, the shapes, the checks and the decisions no check names, the
// files the work changed, then what its step asks: the work held against the decisions, or bugs hunted by running the changed code), the
// reading of the agent's last message (FINDING, DECISION and VERDICT lines; any other line is no answer), and which of a method's review
// steps a plan still owes on the tree it ships. A step is known by its place in the method's list; an agent's run serves the first step
// of its own id still owed, and where that step names a skill the pack says to load it first (a required one not loaded is no pass).
// An agent's step has its rounds: once that many of its runs asked for fixes, the person decides it (their own words), and no agent's
// pass counts. A step runs where its `when` holds (core/reviewsteps skipOf); one that does not is said with why, and traced.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { mentions } = require('../base/words.cjs');
const { isLive, isTheirs } = require('../contracts/line.cjs');
const { reviewStepsOf, skipOf, skipWhy, stepsRun, agentRuns, owes, reviewLine } = require('./reviewsteps.cjs');
const METHOD = require('../contracts/method.json');
const { seamLines } = require('./text/seam.cjs');
const { personSees } = require('./seam.cjs');
const { browserAsked } = require('./check.cjs');
const { scopeOf } = require('./fold.cjs');
const { termsRestedOn } = require('./pins.cjs');
const { e2ePack } = require('./e2e.cjs');
const { readResearch } = require('./ready.cjs');
const { answerRows } = require('./answer.cjs');

const HUNT = METHOD.bugHunt.step;

/** The agent's answer, as its rows say it (core/answer): { verdict: pass | fix | null (no VERDICT line, or a second one: no answer),
 * important, minor }. */
function reviewRead(message) {
  const { rows, twice } = answerRows(message, ['FINDING', 'DECISION', 'VERDICT'], ['VERDICT']);
  const words = rows.map(({ tag, fields }) => [tag, fields.map((part) => part.toLowerCase())]);
  const said = (kind, at, word) => words.filter(([one, parts]) => one === kind && parts[at] === word).length;
  const verdict = twice.length ? null : words.find(([kind]) => kind === 'VERDICT')?.[1][0];
  return { verdict: ['pass', 'fix'].includes(verdict) ? verdict : null, important: said('FINDING', 0, 'important'),
    minor: said('FINDING', 0, 'minor') };
}

/** The pack of `view` for its agent's step `served` ([step, place]), as lines: the skill the step names (loaded first), the plan as its
 * step names it, the person's decisions with their words, the shapes, the checks, the decisions no check names (where the review looks
 * first), the files the work changed since its head (`proof`: steps/tree proofTree); for the bug hunt the model its workers start on (the
 * step's, as the plan's method gives it: the lead starts every lens, the refuter and both final passes on it), the contract terms the
 * plan rests on and the seams of its work (`seams`, steps/seam), with an end-to-end plan's oracles, house rules and the rows its answer
 * adds (core/e2e); then what the step asks (contracts/words reviewPacks: decisions-diff, bug-hunt). */
function reviewPack(view, proof, [step], seams = null) {
  const files = [...proof.names, ...(proof.lost ? [WORDS.reviewNoHead] : [])];
  const theirs = view.decisions.filter((d) => isLive(d) && isTheirs(d));
  const checked = (d) => view.checks.some((c) => mentions(`${c.text} ${c.command ?? ''}`, d.key));
  const pack = WORDS.reviewPacks[step.step];
  // the bug hunt's own lines: the contract terms the plan rests on, the seams its work touches (steps/seam), the files a person sees
  const hunt = step.step === HUNT && seams ? [filled(WORDS.huntWorkers, { model: step.model }),
    ...termsRestedOn(view).map((term) => filled(WORDS.reviewRelied, { term })), ...seamLines(seams),
    ...e2ePack(view, readResearch(view))] : [];
  return [...(step.skill ? [filled(WORDS.reviewSkill, step.skill)] : []), filled(pack.head, { id: view.id, title: view.title }),
    WORDS.data,
    ...theirs.map((d) => filled(WORDS.reviewDecision, { key: d.key, value: d.value, said: d.said ?? '' })),
    ...view.shapes.map((one) => filled(WORDS.reviewShape, one)),
    ...view.checks.map((c) => filled(WORDS.reviewCheck, { id: c.id, text: c.text, command: c.command ?? '' })),
    filled(WORDS.reviewFocus, { keys: theirs.filter((d) => !checked(d)).map((d) => d.key).join(', ') || WORDS.methodNone }),
    filled(WORDS.reviewFiles, { files: files.join(', ') || WORDS.methodNone }), ...hunt, ...pack.ask];
}

/** The review steps a plan runs that it still owes on `tree` (the tree it ships), each by its place in the method's list: an agent's
 * needs a pass on that tree (with the skill it requires loaded); a person's, their own live decision keyed contracts/method `reviewed`. */
const reviewsOwed = (view, tree) => stepsRun(view).filter(owes(view, tree)).map(([step, place]) => reviewLine(view, [step, place], tree));

/** The first agent's step `view` runs whose newest run asked for a fix and that the person has not settled: its place, the fixes it
 * asked and its rounds, for the turn's end to say once per fix; none: null. -> { place, step, fixes, rounds } | null */
function reviewFixed(view) {
  const fixed = stepsRun(view).filter(([step]) => step.by === 'agent').filter(owes(view, null))
    .find(([, place]) => view.reviews.findLast((one) => one.place === place)?.verdict === 'fix');
  return fixed ? { place: fixed[1], step: fixed[0].step, ...agentRuns(view, fixed, null) } : null;
}

/** Each review step of `view` as it stands on `tree`, for the review verb: [{ line, owed, skip, fixes, rounds }] (`skip`: why it does not
 * run on this plan; an agent's fixes and rounds; a person's none). */
const reviewStates = (view, tree) => reviewStepsOf(view).map(([step, place]) => {
  const runs = step.by === 'agent' ? agentRuns(view, [step, place], tree) : null;
  const skip = skipWhy(view, step);
  return { line: reviewLine(view, [step, place], tree), owed: !skip && owes(view, tree)([step, place]), ...(skip && { skip }),
    ...(runs && { fixes: runs.fixes, rounds: runs.rounds }) };
});

/** The steps of `view`'s method that run on some plans only (`when` critical or asked), each as READY says it: whether it runs on this
 * plan, or why not. -> [line] */
const whenLines = (view) => [...reviewStepsOf(view).filter(([step]) => step.when && step.when !== 'always')
  .map(([step, place]) => filled(WORDS.reviewWhen, { place, step: step.step, by: step.by, when: WORDS.reviewWhenWord[step.when],
    state: skipWhy(view, step) ? filled(WORDS.reviewNotRun, { why: skipWhy(view, step) }) : WORDS.reviewRuns })), ...huntLines(view),
  ...browserLines(view)];

/** READY's line of the browser proof the plan's close will wait for: its method requires one, or asks it where the work touches a file a
 * person sees (when-ui) and the plan's own files hold one; with what to do where the session has no browser tool. */
const browserLines = (view) => (browserAsked(view, scopeOf(view).filter(personSees)) ? [view.method.method.done.browser] : [])
  .map((word) => filled(WORDS.readyBrowser, { when: WORDS.readyBrowserWhen[word], none: WORDS.readyBrowserNone[word] }));

/** READY's line of the bug hunt where the plan's method runs one (it writes end-to-end tests): the skill to load before the first edit. */
const huntLines = (view) => stepsRun(view).filter(([step]) => step.step === HUNT).slice(0, 1)
  .map(([step]) => filled(WORDS.bugHuntRuns, { skill: step.skill.name }));

/** The trace codes of the review steps a plan does not run, by why (review-skip-micro, -level, -unasked: how many). */
const skipCodes = (view) => reviewStepsOf(view).map(([step]) => skipOf(view, step)).filter(Boolean)
  .reduce((codes, skip) => ({ ...codes, [`review-skip-${skip}`]: (codes[`review-skip-${skip}`] ?? 0) + 1 }), {});

/** The agent's step a review run serves on `tree` (`id`: the step its agent runs; none named: any): the first the plan runs and still
 * owes there, else the first it runs; none where it runs no such agent's step. -> [step, place] | null */
const stepServed = (view, tree, id = null) => {
  const agents = stepsRun(view).filter(([step]) => step.by === 'agent' && (!id || step.step === id));
  return agents.find(owes(view, tree)) ?? agents[0] ?? null;
};

/** The round a new run of the agent's step `served` ([step, place]) of `view` is: the fixes its step asked so far, plus one. */
const roundOf = (view, served) => agentRuns(view, served, null).fixes + 1;

/** Why `view` runs no agent's step of `id` now, in words, where its method names one it does not run; else null. */
const notServedWhy = (view, id) => {
  const named = reviewStepsOf(view).filter(([step]) => step.by === 'agent' && step.step === id).map(([step]) => skipWhy(view, step));
  return named.length && named.every(Boolean) ? filled(WORDS.reviewNotHere, { id: view.id, step: id, why: named[0] }) : null;
};

module.exports = { reviewRead, reviewPack, reviewsOwed, stepServed, roundOf, notServedWhy, reviewFixed, reviewStates, whenLines,
  skipCodes };
