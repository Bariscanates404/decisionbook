// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Closeout's attribution: a commit is the plan's own when its message names the plan id or one of its issues, else when it
// touches a planned file; any other commit is counted, never attributed. A close records committed work only: work not committed yet
// (a changed planned file, or a test) is what the person commits first, and a commit already made is never rewritten.
const { repo: { fileRole } } = require('@atlasbound/kit');
const { isBookFile, refValue } = require('../contracts/shapes.cjs');
const { mentions } = require('../base/words.cjs');
const { byTime } = require('../base/time.cjs');
const { globCovers } = require('../base/glob.cjs');
const { scopeOf } = require('./fold.cjs');

// the head a plan's own commits come after: its READY one, else the one it began on
const sinceHead = (view) => (view.ready ? view.ready.head : view.head);

const issuesOf = (view) => view.links.filter((l) => l.rel === 'for').map((l) => refValue(l.to));

// a commit is the plan's own by its words (it names the plan id or an issue of it: all its files are the work) or by a planned file it
// touches (then its files the plan plans, and tests, are the work; any other is a number); the store's files never count. `others`:
// the plans open beside it: a test one of them plans is that plan's work, not this one's, unless this plan plans it too
function ownOf(view, others = []) {
  const scope = scopeOf(view);
  const theirs = others.flatMap(scopeOf);
  const words = [view.id, ...issuesOf(view)];
  const named = (c) => words.some((w) => mentions(`${c.subject}\n${c.body}`, w));
  const planned = (f) => scope.some((glob) => globCovers(glob, f));
  const ofWork = (f) => planned(f) || (fileRole(f).role === 'test' && !theirs.some((glob) => globCovers(glob, f)));
  const unkept = (files) => files.filter((f) => !isBookFile(f));
  const workOf = (c) => unkept(c.files).filter((f) => named(c) || ofWork(f));
  return { isOwn: (c) => named(c) || c.files.some(planned), ofWork, unkept, workOf };
}
/** What a close records of `commits` (HEAD's line since the plan's head), at `head`: the plan's own commits, their work's files and
 * tests, any other file they touched as a number, every other commit as a number. */
function closedOf(view, commits, head = null) {
  const { isOwn, unkept, workOf } = ownOf(view);
  const own = commits.filter(isOwn);
  const touched = new Set(own.flatMap((c) => unkept(c.files))).size;
  const files = [...new Set(own.flatMap(workOf))].sort();
  return { head, own: own.map((c) => ({ sha: c.sha, subject: c.subject || null })), files,
    tests: files.filter((f) => fileRole(f).role === 'test'), ...(touched > files.length && { unplanned: touched - files.length }),
    other: commits.length - own.length };
}

function builtOf(web, view, commits) {
  const next = web.views.filter((v) => v.branch === view.branch && v.head && byTime(view, v) < 0).sort(byTime)[0];
  // began where this one did: nothing in between
  const end = next ? [...commits, { sha: sinceHead(view) }].findIndex((c) => c.sha === next.head) : 0;
  const { own, files: kept } = view.closed || closedOf(view, commits.slice(Math.max(end, 0)));
  const ownFiles = () => commits.filter((c) => own.some((o) => o.sha === c.sha)).flatMap((c) => c.files); // what an open plan built
  const files = view.closed ? kept : [...new Set(ownFiles())].sort();
  // its first planned glob's place; unplanned last
  const rank = (file) => [...scopeOf(view).map((glob) => globCovers(glob, file)), true].indexOf(true);
  return { own, files: files.filter((file) => !isBookFile(file)).sort((a, b) => rank(a) - rank(b)) };
}

module.exports = { closedOf, ownOf, sinceHead, builtOf, issuesOf };
