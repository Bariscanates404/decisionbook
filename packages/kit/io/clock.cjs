// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE clock owner: the only reader of wall and monotonic time; nothing content-addressed may contain a value from here.
const now = () => new Date().toISOString();
const elapsedMs = () => performance.now();
const isoAt = (ms) => new Date(ms).toISOString(); // a moment counted in ms, written as the clock writes one
/** A moment counted in ms as this machine's own local calendar day (YYYY-MM-DD), the minute of that day, and its time as HH:MM. */
function localAt(ms) {
  const moment = new Date(ms);
  const twoDigits = (value) => String(value).padStart(2, '0');
  return { day: `${moment.getFullYear()}-${twoDigits(moment.getMonth() + 1)}-${twoDigits(moment.getDate())}`,
    minute: moment.getHours() * 60 + moment.getMinutes(), time: `${twoDigits(moment.getHours())}:${twoDigits(moment.getMinutes())}` };
}
const sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

module.exports = { now, elapsedMs, sleep, isoAt, localAt };
