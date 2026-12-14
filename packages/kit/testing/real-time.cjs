// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The one way a test reads the real clock: work the product promises to end in time, run once, with room for a busy machine.
const assert = require('node:assert/strict');

const ROOM = 4; // a busy machine is slower than the promise; work that never ends is slower than this many times the promise

/** What `run` returns, a promise by what it settles to; red where it took longer than ROOM times `deadlineMs`, the time the product
 * promises. */
function realTimeOnce(deadlineMs, run) {
  const started = performance.now();
  const inTime = (result) => {
    const took = Math.round(performance.now() - started);
    assert.ok(took <= deadlineMs * ROOM, `took ${took} ms, promised in ${deadlineMs} ms`);
    return result;
  };
  const result = run();
  return typeof result?.then === 'function' ? result.then(inTime) : inTime(result);
}

module.exports = { realTimeOnce };
