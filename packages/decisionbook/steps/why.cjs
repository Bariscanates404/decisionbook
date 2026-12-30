// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `why <file>[:<line>]`: git blame names the commit that last changed the line (no line: each commit of the file); the closed plan whose
// `closed` record lists it, or whose work rode in it (steps/close) or was written again by a rebase or a squash, says why, with its
// decisions in the person's words and what replaced each. A commit no closed plan lists, a line not committed, a file git does not hold:
// each said so, never guessed. Reads only.
const { errors: { fail }, paths: { join }, text: { lines: { filled } } } = require('@atlasbound/kit');
const { citedPlace } = require('../base/words.cjs');
const { isShown } = require('../contracts/line.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { openLines } = require('../core/text/open.cjs');
const { closeAsShipped } = require('./close.cjs');
const { placedWork } = require('./closing.cjs');
const { openItems } = require('./touch.cjs');
const { WORDS } = require('../contracts/codes.cjs');

/** Each decision of a plan, with the decisions that replaced it since, in order (`then`). */
function replacedChain(web, id) {
  const byRef = new Map(web.decisions.map((d) => [d.ref, d])); // a revised one gives way to its last writing
  return web.decisions.filter((d) => d.plan === id && isShown(d)).map((d) => {
    const then = [];
    for (let next = byRef.get(d.supersededBy); next && !then.includes(next); next = byRef.get(next.supersededBy)) then.push(next);
    return { ...d, then };
  });
}

/** `<file>[:<line>]` -> { file, line }; no word is plan-args. */
function whyPlace(word = '') {
  const { file: typed, line } = citedPlace(word) ?? { file: word, line: null };
  const file = typed && join('', typed);
  if (!file) throw fail('plan-args', WORDS.usage.why); // no word, or a path that leaves the repository
  return { file, line };
}

/** Each closed plan with its own commits as git holds them now: only a plan whose riding work holds `file` is read from git. */
const closedPlans = (io, web, file) => Promise.all(web.views.filter((v) => v.closed).map(async (v) => (
  { v, own: ((v.closed.rides || []).includes(file) ? await closeAsShipped(io, v) : v.closed).own })));
/** Whether closed plan `v` shipped `commit` under a sha history holds no more: a rebase wrote it again (its subject), or a squash put it
 * and the plan's record in one. */
async function isRewritten(io, { v, own }, commit) {
  const files = await io.git.filesOf(commit.sha);
  const same = own.filter((one) => one.subject === commit.subject || files.includes(planFile(v.id)));
  return (await Promise.all(same.map(({ sha }) => io.git.under(sha)))).includes(false);
}
/** The closed plans that shipped `commit` to `file` -> [{ v, how? }]: those whose close names it, or could not tell whose it is; where none
 * does, those it was written again for. */
async function shippersOf(io, closed, { commit, file }) {
  const named = closed.filter(({ own }) => own.some((c) => c.sha === commit.sha)).map(({ v }) => ({ v }));
  const unsure = closed.filter(({ v }) => v.closed.unsure?.some((c) => c.sha === commit.sha)).map(({ v }) => ({ v, how: WORDS.whyUnsure }));
  if (named.length || unsure.length) return [...named, ...unsure];
  const near = closed.filter(({ v }) => v.closed.files.includes(file));
  const again = await Promise.all(near.map((one) => isRewritten(io, one, commit)));
  return near.filter((_, i) => again[i]).map(({ v }) => ({ v, how: WORDS.whyRewritten }));
}

async function why({ rest }, io) {
  const { file, line } = whyPlace(rest[0]);
  const text = (await io.git.tracked([file])).includes(file) ? io.fs.readText(file) : null;
  if (text === null) return { out: { file, line, held: false, commits: [] }, code: 'plan-shown', n: { commits: 0 } };
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  if (line !== null && (line < 1 || line > lines)) throw fail('plan-args', filled(WORDS.whyLines, { file, lines, usage: WORDS.usage.why }));
  const { web } = await placedWork(io);
  const items = await openItems(io, web);
  const blamed = new Map((await io.git.blame(file, line)).map((c) => [c.sha, c])); // each commit once
  const closed = await closedPlans(io, web, file);
  const told = ({ v, how }) => ({ id: v.id, title: v.title, state: v.state, ...(how && { how }), open: openLines(items, [v.id]),
    decisions: replacedChain(web, v.id) });
  const commits = await Promise.all([...blamed.values()].map(async (commit) => ({ ...commit, // a line not committed: no plan
    plans: commit.sha ? (await shippersOf(io, closed, { commit, file })).map(told) : [] })));
  const n = { commits: commits.length, plans: commits.flatMap((c) => c.plans).length };
  return { out: { file, line, held: true, commits }, code: 'plan-shown', n };
}

module.exports = { why };
