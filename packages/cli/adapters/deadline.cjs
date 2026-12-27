// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE deadline of one hook call: the one clock every wait of the port and of its handlers is counted on, made once per call from the
// event's row. Its times are contracts/shapes PORT_TIMES. A wait cut by it says so by name (hook-timeout), never silently.
const { errors: { fail } } = require('@atlasbound/kit');
const { PORT_GATE, PORT_TIMES: TIMES } = require('../contracts/shapes.cjs');

/** What `promise` gives (a value, or a promise), or after `ms` a hook-timeout naming `label`. */
const cutAfter = (promise, ms, label) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(fail('hook-timeout', label)), ms);
  Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer));
});

/** A time on `clock` to end by -> `left()`: the ms to it; `past()`: whether it passed; `share(ms)`: a time `ms` from now to end by,
 * never later than this one. */
function endingAt(clock, until) {
  const left = () => until - clock.elapsedMs();
  return Object.freeze({ left, past: () => left() < 0, share: (ms) => endingAt(clock, Math.min(until, clock.elapsedMs() + ms)) });
}

/** The deadline of the call of `event`: the host's timeout of its row among `rows` (the rows that wake the port; the port's own row
 * where none names the event) less the spare, counted `from` (the host's call: its process's start). Beside left, past and share:
 * `cut(label, promise)`: a wait that ends by it; `cutHandler(label, promise, seconds)`: a handler's, which ends sooner by its own
 * row's timeout; `read()`: the port's own read of a shell command, and `handler()`: a handler's own deadline, each a share of it;
 * `stopLeft()`: how long a child a cut handler left may still be awaited. */
function deadlineOf(clock, rows, event, from) {
  const { timeout } = rows.find((row) => row.event === event) ?? PORT_GATE;
  const whole = endingAt(clock, from + timeout * 1000 - TIMES.spare);
  const cutBy = (label, promise, ms) => cutAfter(promise, Math.max(0, Math.min(ms, whole.left())), label); // past the deadline: at once
  return Object.freeze({ ...whole,
    cut: (label, promise) => cutBy(label, promise, Infinity),
    cutHandler: (label, promise, seconds) => cutBy(label, promise, Math.max(TIMES.cutLeast, seconds * 1000 - TIMES.cutSpare)),
    read: () => whole.share(TIMES.read),
    handler: () => whole.share(TIMES.handler),
    stopLeft: () => Math.max(0, whole.left() + TIMES.spare * TIMES.stopShare) });
}

module.exports = { deadlineOf };
