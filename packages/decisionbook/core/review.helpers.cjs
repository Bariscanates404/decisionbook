// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. core/review's helper module, the pieces more than one of its judgements reads: a method's review steps by their place in its
// list, why a plan runs a step or not (its level, the person's own ask), how an agent's step ran (its fixes, its rounds, a pass within
// them), and whether a plan still owes a step on a tree.
const { text: { lines: { filled } } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const METHOD = require('../contracts/method.json');
const { method: BOUND } = require('../contracts/bounds.json');
const { isLive, isTheirs } = require('../contracts/line.cjs');

// whether a run (its family and effort as read) reviews at or above the step's model and effort; a word not read is never held
const ranOn = (step, one) => [[METHOD.families, one.family, step.model], [METHOD.efforts, one.effort, step.effort]]
  .every(([list, word, floor]) => !floor || !list.includes(word) || list.indexOf(word) >= list.indexOf(floor));

/** The review steps of a plan's method, each with its place in the method's list (from 1): [[step, place]]; none where it runs none. */
const reviewStepsOf = (view) => (view.method?.method?.review ?? []).map((step, i) => [step, i + 1]);

// the person's own live decision keyed contracts/method `asked` that asks the step `id` by its id: its value names the id, and their own
// words (where the line holds them) name it too, as a word of its own; free words that only mean it ask nothing
const askedBy = (id) => (d) => d.key === METHOD.asked && isLive(d) && isTheirs(d) && String(d.value).split(/[\s,]+/u).includes(id)
  && (typeof d.said !== 'string' || new RegExp(`(^|[^a-z0-9-])${id}([^a-z0-9-]|$)`, 'iu').test(d.said));
/** Why plan `view` does not run the review step `step`, else null: a small fix runs none (micro), but one that writes end-to-end tests
 * (its method's tests.mode e2e: its tests are judged in its review, and such a plan is mostly test files, a small fix by its paths); a
 * step `when: critical` runs on a critical plan alone (level); a step `when: asked` only where the person's own words ask for it by its id
 * (unasked). */
function skipOf(view, step) {
  if (view.level.level === 'micro' && view.method?.method?.tests?.mode !== 'e2e') return 'micro';
  if (step.when === 'critical' && view.level.level !== 'critical') return 'level';
  return step.when === 'asked' && !view.decisions.some(askedBy(step.step)) ? 'unasked' : null;
}
/** Why plan `view` does not run `step`, in words, else null. */
const skipWhy = (view, step, skip = skipOf(view, step)) => skip && filled(WORDS.reviewSkip[skip], { level: view.level.level,
  step: step.step });
/** The review steps plan `view` runs, each with its place in its method's list: [[step, place]]. */
const stepsRun = (view) => reviewStepsOf(view).filter(([step]) => !skipOf(view, step));

// why a run that answered pass does not count by its agent's own rows, else null: below the step's model or effort (below); the skill
// the step requires not loaded (skill), or not known because the agent's rows could not be read (unread)
const ranShort = (step, one) => (!ranOn(step, one) && 'below')
  || (step.skill?.required && one.skill !== 'loaded' ? (one.skill === 'unread' && 'unread') || 'skill' : null);
// why a run that answered pass is no pass of its step, else null: how it ran (ranShort), or what it judged: a hunt of end-to-end tests
// in which no oracle is covered by an assertion (unasserted: the tests assert nothing)
const noPass = (step, one) => ranShort(step, one) || (one.hunt?.e2e?.covered === 0 ? 'unasserted' : null);
const PERSONS = ['unread', 'unasserted']; // a pass no agent's further run can make count: the person decides

/** How the agent's step at `place` ran on plan `view`: the fix verdicts it gave, the rounds the step allows the AI (review, fix, review
 * again) before the person decides (none named: the most a method may name), whether it passed on `tree`, its agent running on the
 * step's model and effort or above and having loaded the skill the step requires, and where it did not, why its newest pass answer
 * there is none (`missed`: below, skill, unread; no such answer: null). -> { fixes, rounds, passed, missed } */
function agentRuns(view, [step, place], tree) {
  const rounds = step.rounds ?? BOUND.rounds;
  const runs = view.reviews.filter((r) => r.place === place);
  const answers = runs.filter((one) => one.verdict !== 'fix' && one.tree === tree).map((one) => noPass(step, one));
  const passed = answers.includes(null);
  return { fixes: runs.filter((one) => one.verdict === 'fix').length, rounds, passed, missed: passed ? null : answers.at(-1) ?? null };
}

/** Whether `view` still owes the step [step, place] on `tree`: an agent's, no pass on it; a person's, an agent's whose rounds all
 * asked for fixes and one whose pass there could not be judged (its rows unread) or judged nothing (no oracle of its end-to-end tests
 * covered by an assertion), no live decision of the person's own keyed contracts/method `reviewed` (no agent's pass settles those). */
const owes = (view, tree) => ([step, place]) => {
  const runs = step.by === 'agent' ? agentRuns(view, [step, place], tree) : null;
  return !runs || runs.fixes >= runs.rounds || PERSONS.includes(runs.missed)
    ? !view.decisions.some((d) => d.key === METHOD.reviewed && isLive(d) && isTheirs(d)) : !runs.passed;
};

/** A step as a refusal and the review verb name it: its place, its id, who reviews; an agent's with what its next run needs: the model
 * and the effort to start it with, or, where its pass on `tree` was none, the cause of that (its skill not loaded; its rows unread: the
 * person decides); an agent's whose rounds asked for fixes says the person decides it. */
function reviewLine(view, [step, place], tree) {
  const runs = step.by === 'agent' ? agentRuns(view, [step, place], tree) : null;
  const needs = runs ? filled(WORDS.reviewNeeds[runs.missed ?? 'below'], { model: step.model, effort: step.effort ?? WORDS.methodNone,
    skill: step.skill?.name ?? '' }) : '';
  const line = `${place} ${step.step} by ${step.by}${needs}`;
  return runs && runs.fixes >= runs.rounds ? filled(WORDS.reviewPersonDecides, { line, rounds: runs.rounds }) : line;
}

module.exports = { reviewStepsOf, skipOf, skipWhy, stepsRun, agentRuns, owes, reviewLine };
