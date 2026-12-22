// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The period, in the user's home beside the choice: a random id that changes every periodDays (and on reset), and a random token whose
// SHA-256 (`verifier`) rides each report so the server can check a later forget; the token itself leaves only in a forget request.
// Nothing of the machine, the person or the repository is in either. Beside it stand the homes its reports were handed to
// (steps/home homeName): a forget is one home's, and waits here until that server confirms it.
const { errors: { isFail } } = require('@atlasbound/kit');
const { PATHS, SCHEMA, WIRE, validate } = require('../contracts/shapes.cjs');
const { daysAgo, randomHex, writeRecord } = require('../contracts/helpers.cjs');
const { handedTo, periodEnded } = require('../core/leave.cjs');

const EMPTY = Object.freeze({ schema: SCHEMA.period, id: '', token: '', at: '', sent: false, homes: [], past: [], forget: [], expired: 0 });

/** The record, EMPTY when there is none, or null when one is there and does not read (a newer schema: nothing is made under it). */
function storedPeriod(io) {
  try {
    const text = io.home ? io.home.readText(PATHS.period, { noLink: true }) : null;
    const record = text === null ? EMPTY : validate.jsonOrNull(text);
    return record?.schema === SCHEMA.period && validate.refusal('Period', record) === null ? record : null;
  } catch (err) {
    if (!isFail(err)) throw err;
    return null;
  }
}

/** The period a report is made under: a new one when there is none (after a reset) or it is older than periodDays; null while the record
 * does not read. */
function periodNow(io) {
  const record = storedPeriod(io);
  const now = io.clock.now();
  if (!record || (record.id && daysAgo(record.at, now) < WIRE.periodDays)) return record;
  const started = { ...periodEnded(record, now, WIRE.retention.days), id: randomHex(16), token: randomHex(32), at: now };
  writeRecord(io.home, PATHS.period, started);
  return started;
}

/** `telemetry reset`: the period ends now (the next report starts a new one); with `forget`, the ended id and every past id that was
 * sent wait for deletion, once per home. -> how many were queued. */
function renew(io, { forget }) {
  const record = storedPeriod(io) ?? EMPTY;
  const ended = periodEnded(record, io.clock.now(), WIRE.retention.days);
  const queued = forget ? ended.past.flatMap((one) => handedTo(one).map((home) => ({ id: one.id, token: one.token, tries: 0, home }))) : [];
  writeRecord(io.home, PATHS.period, forget ? { ...EMPTY, forget: [...record.forget, ...queued], expired: record.expired } : ended);
  return queued.length;
}

/** The home record says a report under `id` was handed to the home named `home` (marked at the attempt: an answer may be lost). */
function markSent(io, id, home) {
  const record = storedPeriod(io);
  const mark = (one) => (one.id === id ? { ...one, sent: true, homes: [...new Set([...handedTo(one), home])] } : one);
  if (!record || (record.id === id && handedTo(record).includes(home))) return;
  writeRecord(io.home, PATHS.period, { ...mark(record), past: record.past.map(mark) });
}

const isDeleted = (status) => (status >= 200 && status < 300) || status === 404; // 404: that server holds nothing of it

/** Each waiting forget, `named` by its homes, that `isOwn` to the home `send` reaches (steps/home), once: confirmed (isDeleted) leaves the
 * list; another answer counts a try; past forgetTries it is dropped and counted as expired. Another home's waits for a clone of that
 * home. No sender (held, no address): nothing is dialled. */
async function forgetWaiting(io, send, { isOwn, named }) {
  const record = storedPeriod(io);
  if (!record?.forget.length || !send) return { done: 0, pending: record?.forget.length ?? 0 };
  const { own = [], others = [] } = Object.groupBy(record.forget.flatMap(named), (one) => (isOwn(one) ? 'own' : 'others'));
  const left = [];
  for (const one of own) {
    const body = JSON.stringify({ protocol: WIRE.protocol, forget: { period: one.id, token: one.token } });
    const status = await send('forget', body).then((res) => res.status, (err) => (isFail(err) ? 0 : Promise.reject(err)));
    if (!isDeleted(status)) left.push({ ...one, tries: one.tries + 1 });
  }
  const kept = left.filter((one) => one.tries < WIRE.limits.forgetTries);
  writeRecord(io.home, PATHS.period, { ...record, forget: [...others, ...kept], expired: record.expired + left.length - kept.length });
  return { done: own.length - left.length, pending: others.length + kept.length };
}

module.exports = { storedPeriod, periodNow, renew, markSent, forgetWaiting };
