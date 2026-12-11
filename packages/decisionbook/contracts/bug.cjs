// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE finding records' door (contracts/bug.json, read by the record's one validator in contracts/shapes): where a finding's evidence files
// sit beside its plan, the report page's folder, and every problem of a bug record as written: its shape, a key no shape names, and the
// lines a shape alone cannot say (one line of a title, the unseen line of a bug with no screen, the why of a blocked one).
const BUG = require('./bug.json');
const { DIR, SHAPES, bound } = require('./shapes.cjs');

const EVIDENCE = `${DIR}/evidence`; // beside the plans, as their methods are: committed with the plan, written by the verbs alone
const PAGE = `${DIR}/bugs`; // the report page's folder: it ignores itself, so a page made again is never a change of the work tree
/** The folder of a finding's evidence files: under the evidence folder, by its plan's id, then its own. */
const evidenceFolder = (plan, bug) => `${EVIDENCE}/${plan}/${bug}`;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u; // an evidence file's own name in its folder: no folder, no leading dot
// a finding's id as core/bug bugIdOf makes it: `bug-`, five hex, `-<n>` where that was taken. THE one spelling of its form
const ID = 'bug-[0-9a-f]{5}(?:-\\d+)?';
const IS_ID = new RegExp(`^${ID}$`, 'u');
const IDS = new RegExp(`(?<![\\w-])${ID}(?![\\w-])`, 'gu');
/** Whether `text` says why: the one length a reason holds wherever a why is asked (a blocked finding, an unseen bug, a try not run, an
 * oracle blocked or not covered), its ends' blanks aside. */
const saysWhy = (text) => String(text ?? '').trim().length >= BUG.bounds.reason;
/** Whether `word` is a finding's id. */
const isBugId = (word) => IS_ID.test(String(word ?? ''));
/** The finding ids `text` names, each once, in its order (an id inside a longer word is none). */
const bugIdsIn = (text) => [...new Set(String(text ?? '').match(IDS) ?? [])];

/** Every key `value` holds at any depth that shape `type` does not name, as `<Shape>.<key>`. */
function findingStrays(type, value) {
  const name = type.replace(/\?$/, '').replace(/\[\]$/, '');
  if (type.replace(/\?$/, '').endsWith('[]')) return (Array.isArray(value) ? value : []).flatMap((one) => findingStrays(name, one));
  const fields = SHAPES[name];
  if (!fields || !value || typeof value !== 'object' || Array.isArray(value)) return [];
  const odd = Object.keys(value).filter((key) => !Object.hasOwn(fields, key)).map((key) => `${name}.${key} is not a field`);
  return [...odd, ...Object.entries(fields).flatMap(([field, t]) => findingStrays(t, value[field]))];
}

/** Every problem of bug record `bug` as it is written; [] when it holds. */
function bugProblems(bug) {
  const shaped = [...bound.problems('bug', bug), ...findingStrays('bug', bug)];
  if (shaped.length) return shaped;
  const { bounds } = BUG;
  return [
    ...(/[\n\r]/u.test(bug.title) || bug.title.length > bounds.title ? [`bug.title is one line of at most ${bounds.title} characters`] : []),
    ...(bug.steps.length < 1 || bug.steps.length > bounds.steps ? [`bug.steps holds 1 to ${bounds.steps} steps`] : []),
    ...(bug.surface === 'none' && !saysWhy(bug.unseen) ? [`bug.unseen says in ${bounds.reason}+ characters why no one sees it`] : []),
    ...(bug.outcome.state === 'blocked' && !saysWhy(bug.outcome.blocked_on) ? [`bug.outcome.blocked_on says why in ${bounds.reason}+ characters`] : []),
  ];
}

module.exports = { BUG, PAGE, NAME, evidenceFolder, bugProblems, saysWhy, isBugId, bugIdsIn };
