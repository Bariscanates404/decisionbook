// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `inbox`: what waits for the person, read from the repository's plans, written nowhere: the open items (steps/touch), each conflict once,
// a draft's open questions, questions parked with a teammate (the one who talks to them brings the answer), a READY plan not closed (or its
// close in no commit yet), a plan set aside; this branch first, then other branches', each with who committed it.
const { planFile } = require('../contracts/shapes.cjs');
const { plansTold, inboxRows } = require('../core/inbox.cjs');
const { parkedWaiting } = require('./teammate.cjs');
const { branchWork } = require('./closing.cjs');
const { openItems } = require('./touch.cjs');

async function inbox(_args, io) {
  const { branch, web } = await branchWork(io);
  const items = await openItems(io, web);
  const told = plansTold(web, items);
  const rows = inboxRows(web, { branch, items, told, parked: await parkedWaiting(io, told) });
  const others = rows.filter((r) => r.branch !== branch);
  const ids = [...new Set(others.map((r) => r.id))];
  const by = new Map(await Promise.all(ids.map(async (id) => [id, await io.git.author(planFile(id))]))); // null: no commit holds it
  const pulled = others.map((r) => ({ ...r, by: by.get(r.id) }));
  const out = { branch, here: rows.filter((r) => r.branch === branch), pulled, refused: web.refused };
  return { out, code: 'plan-shown', n: { here: out.here.length, pulled: out.pulled.length } };
}

module.exports = { inbox };
