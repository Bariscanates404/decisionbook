// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `bugs [<plan>]`: the report page made again from the finding records of every plan here, or of one (core/bugpage), written to the
// page's folder, which ignores itself: a page made again is never a change of the work tree, and the issue bodies `bug issue` keeps sit
// beside it.
const { errors: { fail } } = require('@atlasbound/kit');
const { PAGE, evidenceFolder } = require('../contracts/bug.cjs');
const { DIR } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { bugsPage } = require('../core/bugpage.cjs');
const { findingsOf, unreadShots } = require('./bug.cjs');
const store = require('./store.cjs');

/** The page's folder, made where it is not: its .gitignore ignores everything in it, itself too. */
const pageStore = (io) => io.fs.createExclusive(`${PAGE}/.gitignore`, '*\n');

async function bugsWritten({ rest: [plan, ...more] }, io) {
  if (more.length) throw fail('plan-args', WORDS.bug.usage.bugs);
  if (plan) store.readPlan(io, plan); // a plan not here is refused by its one reader
  const { found, refused } = findingsOf(io, plan ? [plan] : undefined);
  // each finding as the page reads it: found when its first record was written, its folder as the page's folder links it
  const unread = unreadShots(io, io.session); // the screenshots a run took here that could not be read: said so, not as no run's
  const bugs = found.map(({ plan: holder, bug }) => ({ bug: { ...bug, at: bug.found },
    dir: `..${evidenceFolder(holder, bug.id).slice(DIR.length)}`, bytes: Object.fromEntries(bug.evidence.map((one) => [one.file, one.bytes])), unread }));
  pageStore(io);
  const file = `${PAGE}/index.html`;
  io.fs.writeAtomic(file, bugsPage({ bugs, now: io.clock.now() }));
  return { out: { file, count: found.length, refused }, code: 'bugs-page' };
}

module.exports = { pageStore, bugsWritten };
