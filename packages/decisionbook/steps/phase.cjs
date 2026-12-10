// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A plan's phases in the trace (created, READY, the first write allowed under it): one `plan.phase` row each per plan and session, with
// the seconds, the person's turns and the tool calls DecisionBook saw since the phase before (no session or home: none). And one
// `plan.flow` row of numbers (core/flow) when it first becomes READY and when it is closed, whoever does it.
const { isBefore, secondsBetween } = require('../base/time.cjs');
const { STEP } = require('../contracts/codes.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { sessionRows, sessionAdd } = require('./here.cjs');

const SEEN = [ROW.call, ROW.file]; // a shell command's row, and the row steps/recall keeps of each file read or edited

/** One tool call DecisionBook saw in this session: counted, nothing of it kept. */
const sawCall = (io, session) => sessionAdd(io, session, { t: ROW.call });

/** `name`: created | ready | first-write. */
function phase(io, { session_id: session = io.session }, id, name) {
  const rows = sessionRows(io, session);
  if (!io.home || !session || rows.some((row) => row.t === ROW.phase && row.id === id && row.phase === name)) return;
  const from = rows.findLast((row) => row.t === ROW.phase && row.id === id) || rows[0];
  const since = from ? rows.filter((row) => !isBefore(row.at, from.at)) : [];
  const now = io.clock.now();
  const n = { seconds: from ? secondsBetween(from.at, now) : 0,
    turns: since.filter((row) => row.t === ROW.prompt).length, calls: since.filter((row) => SEEN.includes(row.t)).length };
  sessionAdd(io, session, { t: ROW.phase, id, phase: name });
  io.trace.record({ run: io.run, step: STEP.phase, ok: true, n, codes: { [`phase-${name}`]: 1 }, ref: { plan: id, session } });
}

/** `name`: ready | closed; `n`: that moment's numbers (core/flow); `codes`: what else the row names (the method it ran). */
const flowRow = (io, id, { name, n, codes = {} }) => io.trace.record({ run: io.run, step: STEP.flow, ok: true, n,
  codes: { [`flow-${name}`]: 1, ...codes },
  ref: { plan: id, session: io.session ?? null } });

module.exports = { phase, flowRow, sawCall };
