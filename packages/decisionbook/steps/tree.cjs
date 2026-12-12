// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The tree a plan's work stands on, read from git and the disk: what is committed since its head and what is not, the digest a run of
// its checks or a review proves, each run kept with that tree in the person's home, and which file moved it since the newest one.
const { text: { lines: { filled } }, hash: { sha256 }, paths: { inStore } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { isBookFile } = require('../contracts/shapes.cjs');
const { ownOf, sinceHead } = require('../core/close.cjs');
const { leadingFiles } = require('../core/text/open.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { part: PART } = require('../contracts/bounds.json');
const { fileFor } = require('./here.helpers.cjs');
const { hereRows, hereAdd } = require('./here.cjs');
const { entriesOf } = require('./tree.helpers.cjs');
const store = require('./store.cjs');

/** git's word on a plan's work now: HEAD's line since the plan's head, the files changed and not committed, those of them that are
 * the plan's work (`rides`), and these as the tree holds them in one digest: the state a turn's end was told of. */
async function workNow(io, view) {
  const commits = (await io.git.commits(sinceHead(view), { firstParent: true })) ?? [];
  const status = (await io.git.statusZ()).filter((row) => row.key);
  const changed = status.map((row) => row.key);
  const beside = store.readWeb(io).views.filter((v) => v.id !== view.id && v.stage !== 'closed'); // the plans open beside this one
  const { ofWork, unkept } = ownOf(view, beside); // the plan's work not committed yet: its planned files and tests, the store's never
  const rides = unkept(changed).filter(ofWork).sort();
  // a file git does not track is of the work only where the plan plans it or it is a test: a log, a screenshot, a folder beside it is not
  const loose = status.filter((row) => row.xy === '??' && !ofWork(row.key)).map((row) => row.key);
  return { commits, changed, rides, beside: loose, tree: sha256(JSON.stringify(await entriesOf(io, rides))) };
}
/** The tree a plan's work stands on: each file that differs from its head (committed, merges in, or not committed; a new file git does
 * not track only where it is the plan's work; the store's never), as one digest, the same before and after the commit that carries the
 * same bytes: what a run of its checks proves (steps/check). `parts`: each file's own short digest, so a later tree names what moved. */
async function proofTree(io, view) {
  const [{ changed, beside }, committed] = await Promise.all([workNow(io, view), io.git.changedSince(sinceHead(view))]);
  const files = [...new Set([...(committed ?? []), ...changed.filter((f) => !beside.includes(f))])]
    .filter((f) => !isBookFile(f) && !inStore(f)).sort();
  const entries = await entriesOf(io, files);
  const parts = Object.fromEntries(entries.map(([file, part]) => [file, sha256(JSON.stringify(part)).slice(0, PART)]));
  return { tree: sha256(JSON.stringify(entries)), files: files.length, names: files, parts };
}
/** A run kept for plan `id` in the person's home with the tree it ran on (`proof`: proofTree's): a check command or the browser proof as
 * it ended, a review step as it was judged. */
const keepRun = (io, id, { command, green }, { tree, parts }) => hereAdd(io, fileFor.proof(id),
  { t: ROW.check, command, green, tree, parts });
/** What moved plan `id`'s tree (`proof`: as it is now) since the newest run kept for it, in words; none kept, or this very tree: ''. */
function movedSince(io, id, { tree, parts }) {
  const last = hereRows(io, fileFor.proof(id)).findLast((row) => row.parts);
  const moved = last && last.tree !== tree ? [...new Set([...Object.keys(last.parts), ...Object.keys(parts)])]
    .filter((file) => last.parts[file] !== parts[file]).sort() : [];
  return moved.length ? filled(WORDS.proofMoved, { files: leadingFiles(moved) }) : '';
}

module.exports = { workNow, proofTree, keepRun, movedSince };
