// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The written-tests switch of a method (tests.mode written), said and traced, never gated: the first edit of a source file it covers,
// with no test written yet in the session, hears "write the failing test first, naming the decision it holds"; each covered write is
// kept in its order, test before code (tests-first) or code before any test (tests-after).
const { repo: { fileRole } } = require('@atlasbound/kit');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { WORDS } = require('../contracts/codes.cjs');
const { testsFirstFor } = require('../core/method.cjs');
const { sessionRows, sessionAdd } = require('./here.cjs');
const { planBuilt } = require('./closing.cjs');

/** An edit inside a READY plan whose method asks tests first for the file, a source file with no test written yet: it hears so. */
function testsFirstTold(io, event, traced, web) {
  const view = traced.out.code === 'gate-in-scope' && web?.views.find((v) => v.id === traced.out.plan);
  if (!view || !testsFirstFor(view, traced.out.file) || fileRole(traced.out.file).role === 'test' || sessionRows(io, event.session_id).some((row) => row.t === ROW.tested)) return traced;
  return { ...traced, out: { ...traced.out, context: WORDS.testsFirstNow }, codes: { ...traced.codes, 'tests-told': 1 } };
}

/** A write ran: where the branch's READY plan asks tests first for its file, the order it came in (a test kept as written). */
async function writeOrder(io, event, file) {
  const view = file && await planBuilt(io);
  if (!view || !testsFirstFor(view, file)) return {};
  if (fileRole(file).role === 'test') {
    sessionAdd(io, event.session_id, { t: ROW.tested });
    return {};
  }
  return { [sessionRows(io, event.session_id).some((row) => row.t === ROW.tested) ? 'tests-first' : 'tests-after']: 1 };
}

module.exports = { testsFirstTold, writeOrder };
