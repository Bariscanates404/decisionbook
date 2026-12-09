// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// steps/contract's helper module: a looking verb's reader, and the pins it names read through it, one way for show and check.
const { scopeOf } = require('../core/fold.cjs');
const store = require('./store.cjs');
const { pinsAsked, createReader } = require('./relied.cjs');

/** The reader a looking verb reads with: offline where `--offline` says so for this run, else as the clone's switch says. */
const readerOf = (io, flags) => createReader(io, flags.offline ? { offline: true } : {});
/** The pins a looking verb names (none: every one), those applying to the paths of `--plan` where it names one, each read. */
function pinsRead(io, { rest, flags }) {
  const planned = flags.plan ? scopeOf(store.readPlan(io, flags.plan)) : null;
  return readerOf(io, flags).pins(pinsAsked(io, rest, planned));
}

module.exports = { readerOf, pinsRead };
