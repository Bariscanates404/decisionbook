// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. The issue a piece of work starts from, read only where the person names it as the work (README: `issue #12`, `GH-12`, `fix #12
// and #13`, this repository's issue address; a branch's `issue-12`, `gh-12`); any other number is none. After a verb of work it is the
// task, read before a mention ("how issue #3 did it"); a new plan is linked only where one issue is named so, never by a guess. The verbs
// are English alone: elsewhere `issue #12`, `GH-12` or the address does it (`#12を`, not `#12ではなく`); `3件` is a count, `#12 件名` none.
const { said: { SPACED, halfWidth } } = require('@atlasbound/kit');
const COUNTER = '\\s*(?:[件個つ人名回度日時分秒週月年行列本点枚台社種倍割円項万千百箇]|[かカヶヵ][所月国])';
const NUMBER = `([1-9]\\d{0,6})(?!\\d|${SPACED}|\\s*(?:以外|(?:の件)?(?:では|じゃ)[なあ]))(?:(?<=[#/-]\\d+)|(?!${COUNTER}))`;
const VERBS = 'fix(?:es)?|closes?|resolves?|implement|do|get|take|start|develop|tackle|continue|finish|work(?:ing)? on';
const NOT = '(?<!\\b(?:not?|never|unlike|except|without)\\s+(?:the\\s+)?)'; // "not issue #12": named as what the work is not
const LISTED = `${NUMBER}((?:\\s*(?:,|and|&|or|、|と|や)\\s*#?${NUMBER})*)`;
const NAMED = new RegExp(`${NOT}(?<!${SPACED}|[_/-])(?:issues?\\s*#?|gh-|(?:${VERBS})\\s+#)${LISTED}`, 'giu');
const TASK = new RegExp(`${NOT}(?<!${SPACED}|[_/-])(?:${VERBS})\\s+(?:(?:the|this|that)\\s+)?(?:issues?\\s*#?|gh-|#)${LISTED}`, 'giu');
const ADDRESS = new RegExp(`[\\w.-]+/([\\w.-]+/[\\w.-]+)(?:/-)?/issues/${NUMBER}`, 'giu'); // GitLab writes `/-` before the place
const IN_BRANCH = new RegExp(`(?:^|[-_/])(?:issues?|gh)[-_/]?${NUMBER}(?![.])`, 'iu');

/** Whether a text holds an issue's address, so its reader asks git which repository this is. */
const hasAddress = (text) => text.includes('/issues/');
/** The repository a remote's address names, `<account>/<name>` in lower case; null where it names none. */
const repoNamed = (remote) => /([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/u.exec(remote ?? '')?.[1].toLowerCase() ?? null;

/** The issues a message names, each once, in the order named: `issues` every one, `task` the ones named right after a verb of work
 * (its task, whatever else it mentions). `remote`: this clone's origin, or null: an address counts only where it is an issue of
 * that repository. -> { issues: [n], task: [n] } */
function issuesIn(message, remote = null) {
  const text = halfWidth(message).replace(/`[^`]*`/g, ' ');
  const [named, task] = [NAMED, TASK].map((how) => [...text.matchAll(how)]
    .map((found) => [found.index, `${found[1]} ${found[2]}`.match(/\d+/g).map(Number)]));
  const addressed = [...text.matchAll(ADDRESS)].filter((found) => found[1].toLowerCase() === repoNamed(remote))
    .map((found) => [found.index, [Number(found[2])]]);
  const inOrder = (hits) => [...new Set(hits.sort(([x], [y]) => x - y).flatMap(([, issues]) => issues))];
  return { issues: inOrder([...named, ...addressed]), task: inOrder(task) };
}

/** `named`: the issues of the first message that named any as its task since this session last started a plan, else of the first that
 * named any ([] where none did); `branch`: HEAD's branch, or null. -> { issue, from: 'message' | 'branch' } | null */
function startIssue(named, branch) {
  if (named.length) return named.length === 1 ? { issue: named[0], from: 'message' } : null;
  const found = IN_BRANCH.exec(branch ?? '');
  return found ? { issue: Number(found[1]), from: 'branch' } : null;
}

module.exports = { issuesIn, hasAddress, startIssue };
