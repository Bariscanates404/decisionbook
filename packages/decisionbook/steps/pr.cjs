// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `pr [<id>|--branch]`: a pull request's description from the plan records: one plan, or every plan of this branch but one set aside or
// replaced (the default). Its goal, the decisions in the person's words with what they did not take, checks, commits. Reads only: it
// prints, it calls no service.
const { errors: { fail } } = require('@atlasbound/kit');
const { creditedOf, sinceHead } = require('../core/close.cjs');
const { withProposed } = require('../core/fold.cjs');
const { openLines } = require('../core/text/open.cjs');
const { isShown } = require('../contracts/line.cjs');
const { isGone } = require('../contracts/planstate.cjs');
const { closeAsShipped } = require('./close.cjs');
const store = require('./store.cjs');
const { openItems } = require('./touch.cjs');
const { placedWork } = require('./closing.cjs');
const { sharedLine } = require('./branchof.cjs');
const { WORDS } = require('../contracts/codes.cjs');

/** A plan's own commits: its close's (steps/close), else those a close would record now; null where it names no commit it began on. */
async function ownCommits(io, view, branch) {
  if (view.closed) return (await closeAsShipped(io, view)).own;
  const held = sinceHead(view) ? await sharedLine(io, view, branch) : null;
  return held?.line ? creditedOf(view, held).own.map(({ sha, subject }) => ({ sha, subject: subject || null })) : null;
}

async function pr({ rest, flags = {} }, io) {
  if (rest[0] && flags.branch) throw fail('plan-args', WORDS.usage.pr);
  if (rest[0]) store.readPlan(io, rest[0]); // an id that names no plan here is plan-unknown
  const { branch, web } = await placedWork(io);
  const views = web.views.filter((v) => (rest[0] ? v.id === rest[0] : v.branch === branch && !isGone(v)));
  const items = await openItems(io, web);
  const decided = (v) => withProposed(v, v.decisions.filter((d) => !d.proposed && isShown(d)));
  const plans = await Promise.all(views.map(async (v) => ({ id: v.id, title: v.title, state: v.state, why: v.why, success: v.success,
    open: openLines(items, [v.id]), goal: v.goal, decisions: decided(v), checks: v.checks, commits: await ownCommits(io, v, branch) })));
  return { out: { branch, plans }, code: 'plan-shown', n: { plans: plans.length } };
}

module.exports = { pr };
