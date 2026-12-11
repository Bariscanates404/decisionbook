// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. A finding of a plan's work, as its plan's own records hold it (contracts/bug.json): its id, the bug record it starts as (the
// fields its finder gives, the commit and branch it was found on, open), what one try in the running app makes of it (reproduced stays
// open for its issue, not reproduced is dropped, not run is blocked with why), and the findings a plan's records fold into: the latest
// bug record of each id, with the latest evidence record of each of its files. Whether a reproduced claim holds is core/evidence's.
const { hash: { sha256 } } = require('@atlasbound/kit');
const { BUG } = require('../contracts/bug.cjs');

/** `bug-` and five hex of the moment and the title (`-2` on where taken): short enough to say, apart across clones. */
function bugIdOf(title, now, taken) {
  const base = `bug-${sha256(`${now}\n${title}`).slice(0, 5)}`;
  let n = 1;
  while (taken(n === 1 ? base : `${base}-${n}`)) n += 1;
  return n === 1 ? base : `${base}-${n}`;
}

/** The bug record a finding starts as: the fields `given` names of BUG.given (no other), its env filled with `found` (commit, branch)
 * where the finder named none. */
function bugRecord(given, { id, found }) {
  const kept = Object.fromEntries(BUG.given.filter((field) => given[field] !== undefined).map((field) => [field, given[field]]));
  const env = { ...Object.fromEntries(Object.entries(found).filter(([, value]) => value)), ...(given.env ?? {}) };
  return { t: 'bug', id, ...kept, ...(Object.keys(env).length && { env }), outcome: { state: 'open' } };
}

/** What one try makes of `bug`: verified as said; not reproduced drops it, not run blocks it on `why`, reproduced opens it for its
 * issue. */
function bugTried(bug, { result, how, why, now }) {
  const outcome = { 'not-reproduced': { state: 'dropped' }, 'not-run': { state: 'blocked', blocked_on: why } }[result]
    ?? (bug.outcome.state === 'issued' ? bug.outcome : { state: 'open' });
  return { ...bug, verified: { how, result, at: now, ...(why && { reason: why }) }, outcome };
}

/** The findings of one plan's records, in the order they were found: each id's latest bug record (`found`: the time of its first), with
 * `evidence`, the latest evidence record of each of its files. */
function bugsIn(rows) {
  const bugs = new Map();
  rows.filter((row) => row.t === 'bug')
    .forEach((row) => bugs.set(row.id, { ...row, found: bugs.get(row.id)?.found ?? row.at, evidence: [] }));
  rows.filter((row) => row.t === 'evidence' && bugs.has(row.bug)).forEach((row) => {
    const bug = bugs.get(row.bug);
    bug.evidence = [...bug.evidence.filter((one) => one.file !== row.file), row];
  });
  return [...bugs.values()];
}

/** The bug record a finding's view writes again: the view without what its fold added (`found`, `evidence`) or its line's time. */
const bugLine = (view) => Object.fromEntries(Object.entries(view).filter(([field]) => !['found', 'evidence', 'at'].includes(field)));

module.exports = { bugIdOf, bugRecord, bugTried, bugsIn, bugLine };
