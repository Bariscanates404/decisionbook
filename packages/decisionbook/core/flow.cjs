// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A plan's flow as numbers and nothing else of it: what it took until it first became READY, what it took until it was closed
// (its review runs too), and how many open plans stopped on the way. No id, text, name or path is read into any of them.
const { PLAN } = require('../contracts/planstate.cjs');
const { ASKED, questionsIn } = require('../contracts/line.cjs');
const { isBookFile } = require('../contracts/shapes.cjs');
const { secondsSince, daysBetween, isTime } = require('../base/time.cjs');
const { ages: { staleDays: STALE_DAYS } } = require('../contracts/bounds.json');

/** A plan as it first becomes READY at `now`: the seconds since it was opened, its research records, its questions, those a person
 * answered, and those routed to someone else. */
const readyFlow = (view, now) => ({ ...(isTime(view.at) && { seconds: secondsSince(view.at, now) }),
  research: view.research.length + view.pointers.length, questions: view.questions.length,
  answered: questionsIn(view, [ASKED.answered]).length, routed: view.questions.filter((q) => q.to).length });

/** A plan as it is closed at `now`: the seconds since it first became READY (none for one closed before any READY), the seconds since
 * it was opened (`total`), and the later sessions that went on with it. */
const closedFlow = (view, now) => ({ ...(isTime(view.builtAt) && { seconds: secondsSince(view.builtAt, now) }),
  ...(isTime(view.at) && { total: secondsSince(view.at, now) }), resumes: view.resumes.length });

/** The lines a plan's own commits (`own`, each with git's lines per file: file -> [added, removed]) added and removed in the work's
 * files, the store's own records (the plan's file, the policy) never counted, as close names the work's files; a commit read without
 * its counts: none, never a guess. */
function linesFlow(own) {
  if (!own.length || !own.every((c) => c.lines && typeof c.lines === 'object')) return {};
  const work = own.flatMap((c) => Object.entries(c.lines).filter(([file]) => !isBookFile(file)).map(([, counts]) => counts));
  return { added: work.reduce((n, [added]) => n + added, 0), removed: work.reduce((n, [, removed]) => n + removed, 0) };
}

/** The review runs of a plan as numbers (its `review` records): how many ran, how many passed, and the findings they named. */
const reviewsFlow = (view) => ({ reviews: view.reviews.length, review_passes: view.reviews.filter((r) => r.verdict === 'pass').length,
  findings_important: view.reviews.reduce((n, r) => n + r.important, 0), findings_minor: view.reviews.reduce((n, r) => n + r.minor, 0) });

/** The open plans older than seven days, by where they stopped: never READY (`stale_draft`), READY and never closed (`stale_ready`). */
function staleFlow(views, now) {
  const stopped = (stage) => views.filter((v) => v.stage === stage && isTime(v.at) && daysBetween(v.at, now) > STALE_DAYS).length;
  return { stale_draft: stopped(PLAN.draft), stale_ready: stopped(PLAN.ready) };
}

module.exports = { readyFlow, closedFlow, linesFlow, reviewsFlow, staleFlow };
