// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE seams of a plan's work as the tree holds them now (core/seam): the lines its files changed since the plan's head, a file git does
// not track read whole; before any work, its planned files whole (research before writing). The contract terms it rests on (core/pins)
// fire the contract seam. `seams <id>` says them, the bug hunt's pack carries them.
const { errors: { fail } } = require('@atlasbound/kit');
const { WORDS } = require('../contracts/codes.cjs');
const { changedRows, wholeRows } = require('../core/changedrows.cjs');
const { seamsOf } = require('../core/seam.cjs');
const { sinceHead } = require('../core/close.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { termsRestedOn } = require('../core/pins.cjs');
const { isGlob } = require('../base/glob.cjs');
const { branchWork } = require('./closing.cjs');
const { proofTree } = require('./tree.cjs');
const store = require('./store.cjs');

/** The seams of `view`'s work now. `lost`: git holds the plan's head no more, so what its commits changed is not among them.
 * -> { from: work | planned | lost, names, seams, mandatory, base, ui } */
async function seamsNow(io, view) {
  const relied = termsRestedOn(view);
  const { names, lost } = await proofTree(io, view);
  if (!names.length && !lost) {
    const planned = scopeOf(view).filter((file) => !isGlob(file) && io.fs.exists(file) && io.fs.list(file) === null);
    return { from: 'planned', names: planned, ...seamsOf({ names: planned, rows: planned.flatMap((file) => wholeRows(file, io.fs.readText(file))), relied }) };
  }
  const tracked = await io.git.tracked(names);
  const rows = [...changedRows(await io.git.changedLines(sinceHead(view), tracked)),
    ...names.filter((file) => !tracked.includes(file)).flatMap((file) => wholeRows(file, io.fs.readText(file)))];
  return { from: lost ? 'lost' : 'work', names, ...seamsOf({ names, rows, relied }) };
}

/** `seams <id>`: the seams plan `id`'s work touches now and the lenses each makes mandatory in its bug hunt. Looks only. */
async function seamsShow({ rest: [id] }, io) {
  if (!id) throw fail('plan-args', WORDS.usage.seams);
  store.readPlan(io, id); // a plan not here is refused by its one reader
  const view = (await branchWork(io)).web.views.find((v) => v.id === id);
  return { out: { id, ...(await seamsNow(io, view)) }, code: 'seams-shown' };
}

module.exports = { seamsNow, seamsShow };
