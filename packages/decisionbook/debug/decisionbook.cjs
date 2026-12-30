// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `debug decisionbook`: every plan on this branch, its state, the level code chose, what the rubric misses, the files refused. It only
// looks.
const { STEP } = require('../contracts/codes.cjs');
const { readPolicy, sourcesKnown } = require('../steps/store.cjs');
const { openItems } = require('../steps/touch.cjs');
const { branchWork, placedWork } = require('../steps/closing.cjs');
const { plansSaid } = require('../steps/plans.cjs');
const { openLines } = require('../core/text/open.cjs');
const { sessionReads, keptRows, keptAt, begunOf, saidByPack, homeUnknown } = require('../steps/here.cjs');
const { debugText, doctorSaid } = require('../core/text/debug.cjs');
const { tracedStep } = require('../run/verbs.cjs');
const { promisesHere, journalHere } = require('../steps/surface.cjs');

async function look(_args, io) {
  const { branch, web } = await branchWork(io);
  const plans = plansSaid(io, { branch, web });
  // the promise a test is held to
  const promises = (await promisesHere(io)).map(({ file, names, text, from }) => ({ file, names, text, from }));
  // no journal handed is an empty source, said, never an error; why, as the root says it (off by choice or not installed)
  const journal = (await journalHere(io)) !== null ? 'read' : io.absent('heard');
  const kept = { at: keptAt(io), rows: keptRows(io).length }; // where the person's kept statements are
  const packed = [...saidByPack(io, io.session)].map((ref) => ref.slice(ref.indexOf('/') + 1)); // the keys the pack said
  // of the session: flags, never a prompt's words
  const session = { session: io.session || null, began: begunOf(io, io.session), read: sessionReads(io, io.session) };
  const open = openLines(await openItems(io, web)); // every plan's, any branch: what the gate and the readers hold on
  const head = { schema: 'ab-debug/1', verb: 'decisionbook', branch, plans, refused: web.refused, open };
  const home = { unknown: homeUnknown(io) }; // the home lines no reader reads: torn, or not this version's rows
  const out = { ...head, ...session, promises, journal, kept, home, packed };
  return { out, code: 'plan-shown', n: { promises: promises.length } };
}

async function decisionbook(io, args) {
  const { out } = await tracedStep({ io, step: STEP.debug, fn: look })(args);
  return { out, text: `${debugText(out)}\n` };
}

async function bookDoctor(io) {
  const { web } = await placedWork(io);
  return doctorSaid(web, openLines({ ...await openItems(io, web), lost: [] }), sourcesKnown(io, readPolicy(io).config));
}

module.exports = { decisionbook, bookDoctor };
