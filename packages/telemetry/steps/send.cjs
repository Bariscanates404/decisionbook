// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The attempt: drop what may no longer leave; with no address stop there (nothing is dialled); else the waiting forgets, then the oldest
// reports as one request whose body is their stored bytes joined, the choice read again right before the post. Each report is marked
// attempted (and its period sent) before the post, so a lost answer resends the same id and bytes. Only the answer's closed words are kept.
const { errors: { isFail } } = require('@atlasbound/kit');
const { WIRE, UNSENT, validate } = require('../contracts/shapes.cjs');
const { DAY_MS, attemptOf, writeAttempt, untilDay } = require('../contracts/helpers.cjs');
const { leavingNow, requestFrom } = require('../core/leave.cjs');
const { queued, restate, boundQueue, addHealth } = require('./collect.cjs');
const { storedPeriod, markSent, forgetWaiting } = require('./period.cjs');
const { senderOf, queueBound, homeName, forgetsOf } = require('./home.cjs');

const { limits } = WIRE;
const RESULT = { stored: 'received', duplicate: 'received', rejected: 'rejected', gone: 'rejected' };

/** Whether the next attempt is not due yet, by the last one's record; a person's `telemetry send` waits only for a 429's. */
function heldBack(io, daily) {
  const last = attemptOf(io);
  return last && last.nextAt > Date.parse(io.clock.now()) && (daily || last.code === 'telemetry-throttled');
}

/** The request the next attempt would post, after the drop the sender makes (`drop`: a report that may no longer leave is deleted). */
function nextRequest(io, { states, place }, drop) {
  const { keeps, goes } = leavingNow(states, storedPeriod(io), place);
  return requestFrom((drop ? boundQueue(io, keeps) : queued(io).items).filter(goes));
}

/** What waits and was received here, the last attempt, and the forgets that wait; null outside a repository (none is kept there). */
function storeSummary(io) {
  if (!io.root) return null;
  const { items } = queued(io);
  const { forget = [], expired = 0 } = storedPeriod(io) ?? {};
  const count = (states) => items.filter((item) => states.includes(item.state)).length;
  return { waiting: count(UNSENT), received: count(['received']), last: attemptOf(io), forget: forget.length, expired };
}

// The next attempt by the answer: 429 waits its Retry-After (at least 24 h); network, 5xx or a 200 that names none of the batch backs
// off, doubling to a week; another 4xx refuses the batch for good; 200 marks what it names. Each wait but a 429's ends on a UTC day.
function outcomeOfPost(io, batch, res, fails) {
  if (res.status === 429) return { code: 'telemetry-throttled', fails, wait: Math.max(DAY_MS, (res.retryAfterS ?? 0) * 1000) };
  const refused = ![0, 200].includes(res.status) && res.status < 500;
  const results = res.status === 200 ? validate.jsonOrNull(res.text)?.results : null;
  const said = new Map((Array.isArray(results) ? results : []).map((one) => [one?.id, RESULT[one?.status]]));
  const ended = batch.map((item) => [item, refused ? 'rejected' : said.get(validate.jsonOrNull(item.line).id)]).filter(([, state]) => state);
  if (!ended.length) {
    addHealth(io, { send_failed: 1 });
    return { code: 'telemetry-failed', fails: fails + 1, wait: untilDay(io.clock.now(), Math.min(2 ** fails, limits.retryDays)) };
  }
  ended.forEach(([item, state]) => restate(io, item, state));
  addHealth(io, { rejected: Number(refused) });
  return { code: refused ? 'telemetry-rejected' : 'telemetry-sent', fails: 0, wait: untilDay(io.clock.now(), 1), sent: ended.length };
}

// Up to the post: the drop, the forgets, the batch, the choice read again -> { batch, body }, or { code } when nothing is posted: a home
// marked and not connected holds them here (telemetry-held), a build with no address dials nothing (no-endpoint).
async function readyBatch(io, { statesNow, period, home, send, place }) {
  const kept = boundQueue(io, leavingNow(statesNow(), period, place).keeps);
  if (!send) return { code: { held: 'telemetry-held', conflict: 'data-home-conflict' }[home.to] ?? 'no-endpoint' };
  await forgetWaiting(io, send, forgetsOf(io, home));
  const still = leavingNow(statesNow(), period, place);
  kept.filter((item) => UNSENT.includes(item.state) && !still.keeps(item)).forEach((item) => io.fs.remove(item.key)); // history stays
  const { batch, body } = requestFrom(kept.filter(still.goes));
  return batch.length ? { batch, body } : { code: 'telemetry-nothing' };
}

/** One attempt. `statesNow()` reads the choice (again right before the post) for the data home `home`, this repository's `place`; `ctx.net`
 * the one port. */
async function attempt({ statesNow, home, place }, io, ctx) {
  const period = storedPeriod(io);
  const fails = attemptOf(io)?.fails ?? 0;
  writeAttempt(io, { code: 'telemetry-failed', fails, wait: untilDay(io.clock.now(), 1) }); // so one killed in its request was made
  if (home.to === 'team') queueBound(io, home);
  const send = senderOf(home, io, ctx.net);
  const ready = await readyBatch(io, { statesNow, period, home, send, place });
  let next = { code: ready.code, fails, wait: untilDay(io.clock.now(), 1) };
  if (ready.batch) {
    const marked = ready.batch.map((item) => ({ ...item, attempts: item.attempts + 1 }));
    marked.forEach((item) => restate(io, item, 'attempted'));
    markSent(io, period.id, homeName(home));
    const res = await send('reports', ready.body).catch((err) => (isFail(err) ? { status: 0 } : Promise.reject(err)));
    next = outcomeOfPost(io, marked, res, fails);
  }
  writeAttempt(io, next);
  return { out: { code: next.code, sent: next.sent ?? 0 }, n: { sent: next.sent ?? 0, fails: next.fails }, codes: { [next.code]: 1 } };
}

module.exports = { attempt, heldBack, nextRequest, storeSummary };
