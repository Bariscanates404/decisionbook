// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A person's decision as a merge would meet it: held on a trial copy of the write (never written), the web read once more, and its
// line's `meets` (core/validity's own rule: other plans' live lines of its key and scope, on files that meet) handed to core/whose.
const { hold, heldWeb } = require('./held.cjs');

/** The refs of the other plans' lines `record` (signed as whose it is) would meet once held in `write`. */
function meetsOnceHeld(io, write, record) {
  const trial = { ...write, lines: [...write.lines], plan: write.plan && structuredClone(write.plan), web: null };
  hold(io, trial, record);
  const own = heldWeb(io, trial).decisions.filter((d) => d.plan === write.id && d.key === record.key);
  return own.reduce((last, d) => (d.line > last.line ? d : last), own[0])?.meets ?? [];
}

module.exports = { meetsOnceHeld };
