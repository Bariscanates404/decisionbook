// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// PURE. Closeout's attribution: a commit is the plan's own when its message names the plan id or one of its issues, else when it
// touches a planned file; any other commit is counted, never attributed. One git cannot tell whose it is (another branch holds it too, a
// merge brought it) is recorded apart, never credited. A close records committed work only: work not committed yet (a changed planned file,
// or a test) is what the person commits first, and a commit already made is never rewritten.
const { repo: { fileRole } } = require('@atlasbound/kit');
const { isBookFile, refValue, planFile } = require('../contracts/shapes.cjs');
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
/** What a commit says of where plan `view` is worked on: `isWork`, one of its own that changes more than the store's files; `holdsRecord`,
 * one that carries the plan's own file. */
function carriesOf(view) {
  const { isOwn, unkept } = ownOf(view);
  return { isWork: (c) => isOwn(c) && unkept(c.files).length > 0, holdsRecord: (c) => c.files.includes(planFile(view.id)) };
}
/** Whether the commits another branch holds too (`shared`: their shas) are the plan's for certain: one of them carries its record, and
 * each is that author's commit of its work or its record: a branch made for the work and a line brought forward to it are one line. */
function sharedWhole(view, commits, shared) {
  const { isWork, holdsRecord } = carriesOf(view);
  const both = shared.map((sha) => commits.find((c) => c.sha === sha));
  const record = both.find((c) => c && holdsRecord(c));
  return Boolean(record) && both.every((c) => c && (isWork(c) || holdsRecord(c)) && c.mail === record.mail);
}
/** Whether `commits` made after plan `view` was closed hold more of its work: one that touches a file it planned and the plan at work
 * beside it (`beside`) does not. */
function shippedMore(view, commits, beside) {
  const [mine, theirs] = [view, beside].map((one) => (file) => scopeOf(one).some((glob) => globCovers(glob, file)));
  return commits.some((c) => c.files.some((file) => mine(file) && !theirs(file)));
}
// one a rebase wrote again
const sameCommit = (a, b) => a.mail === b.mail && a.subject === b.subject && String(a.files) === String(b.files);
/** The plan's commits among those HEAD holds since it began (`line`: HEAD's own line, newest first; `merged`: what merges brought), named
 * and not. `own`: named for the plan, or on the line with no other branch holding it (`shared`: the shas one holds), or of a line that is
 * the plan's whole (sharedWhole). `unsure`: a commit of this person (`mail`) on its files that git cannot tell whose it is. One written
 * before the plan began and again by a rebase since (`before`) is neither; where that beginning is not known (`isLost`) no line is its
 * whole. */
function creditedOf(view, { line, merged = [], shared = [], before = [], mail = null, isLost = false }) {
  const { isOwn } = ownOf(view);
  const { holdsRecord } = carriesOf(view);
  const isWhole = !isLost && shared.length > 0 && sharedWhole(view, line, shared);
  const isNamed = (c) => mentions(`${c.subject}\n${c.body}`, view.id) || holdsRecord(c);
  const mine = [...line, ...merged].filter((c) => isOwn(c) && !before.some((old) => sameCommit(old, c)));
  const own = mine.filter((c) => isNamed(c) || (line.includes(c) && (isWhole || !shared.includes(c.sha))));
  const isOnLine = line.some((c) => own.includes(c)); // then what a merge brought is what it synced with
  return { own, unsure: mine.filter((c) => !own.includes(c) && c.mail === mail && (line.includes(c) || !isOnLine)) };
}
/** What a close records of plan `view`'s commits (`credited`: creditedOf, of a line of `count` commits), at `head` on `branch`: its own,
 * those it could not tell, their work's files and tests, any other file they touched as a number, every other commit of the line as a
 * number. */
function closedOf(view, { own, unsure }, { count, head = null, branch = null }) {
  const { unkept, workOf } = ownOf(view);
  const work = [...own, ...unsure];
  const touched = new Set(work.flatMap((c) => unkept(c.files))).size;
  const files = [...new Set(work.flatMap(workOf))].sort();
  const [named, untold] = [own, unsure].map((list) => list.map((c) => ({ sha: c.sha, subject: c.subject || null })));
  return { head, ...(branch && { branch }), own: named, ...(untold.length && { unsure: untold }), files,
    tests: files.filter((f) => fileRole(f).role === 'test'),
    ...(touched > files.length && { unplanned: touched - files.length }), other: Math.max(count - work.length, 0) };
}

/** What plan `view` built: what its close recorded, else what a close would credit now of the commits HEAD's line holds up to the next
 * plan of its branch (`line`, `shared`: steps/branchof sharedLine). -> { own, files: in the order it planned them } */
function builtOf(web, view, { line: commits = [], shared = [] } = {}) {
  const next = web.views.filter((v) => v.branch === view.branch && v.head && byTime(view, v) < 0).sort(byTime)[0];
  // began where this one did: nothing in between
  const end = next ? [...commits, { sha: sinceHead(view) }].findIndex((c) => c.sha === next.head) : 0;
  const line = commits.slice(Math.max(end, 0));
  const elsewhere = shared.filter((sha) => line.some((c) => c.sha === sha));
  const { own, files: kept } = view.closed || creditedOf(view, { line, shared: elsewhere });
  const ownFiles = () => commits.filter((c) => own.some((o) => o.sha === c.sha)).flatMap((c) => c.files); // what an open plan built
  const files = view.closed ? kept : [...new Set(ownFiles())].sort();
  // its first planned glob's place; unplanned last
  const rank = (file) => [...scopeOf(view).map((glob) => globCovers(glob, file)), true].indexOf(true);
  return { own, files: files.filter((file) => !isBookFile(file)).sort((a, b) => rank(a) - rank(b)) };
}

module.exports = { creditedOf, closedOf, ownOf, carriesOf, shippedMore, sinceHead, builtOf, issuesOf };
