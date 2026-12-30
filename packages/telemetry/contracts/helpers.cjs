// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Telemetry's helper module: the small helpers its core and steps share, each over what it is handed. What may leave is core/leave.cjs's.
const { traced, lock: { withLock }, errors: { fail, isFail } } = require('@atlasbound/kit');
const { PATHS, WIRE, validate } = require('./shapes.cjs');

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Days from `day` to `today` (a day or a time each). */
const daysAgo = (day, today) => (Date.parse(today) - Date.parse(day)) / DAY_MS;
/** `n` more of `kind` in a tally; nothing for zero. */
const addTo = (counts, kind, n) => Object.assign(counts, n > 0 ? { [kind]: (counts[kind] ?? 0) + n } : {});
/** A JSON record of a store (the repository's or the home's), or `fallback` when it is absent or does not read. */
const recordAt = (store, key, fallback = null) => validate.jsonOrNull(store.readText(key, { noLink: true }) ?? '') ?? fallback;
/** The last attempt here (`attempt.json`), or null. */
const attemptOf = (io) => {
  const held = recordAt(io.fs, PATHS.attempt);
  return held && validate.refusal('Attempt', held) === null ? held : null;
};
/** A JSON record written whole, as one line. */
const writeRecord = (store, key, value) => store.writeAtomic(key, `${JSON.stringify(value)}\n`);
/** The attempt made now, the next one `wait` ms on. */
const writeAttempt = (io, { code, fails, wait }, at = io.clock.now()) => writeRecord(io.fs, PATHS.attempt,
  { at, nextAt: Date.parse(at) + wait, fails, code });
/** A report file: line 1 its bytes, as written once; line 2 its state. */
const reportText = (line, state) => `${line}\n${JSON.stringify(state)}\n`;
/** Random bytes as hex: a report's id, a period's id and token. */
const randomHex = (bytes) => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(bytes))).toString('hex');
/** From `now` into the first hour of the UTC day `days` on, in ms (spread: many machines); 24 h would miss who starts earlier tomorrow. */
const untilDay = (now, days) => days * DAY_MS - (Date.parse(now) % DAY_MS) + Math.floor(Math.random() * WIRE.limits.jitterMinutes) * 60000;
/** A trace row's host event, as its closed list will word it. */
const hostEvent = (row) => row.ref?.event ?? 'other';
/** A state that does not report, and why. */
const closedState = (code, why = null) => ({ on: false, code, source: null, since: null, why });
/** A namespace's entry of a choice, or null. */
const choiceEntry = (choice, ns) => (Object.hasOwn(choice.modules, ns) ? choice.modules[ns] : null);
/** An on made under the current (core, namespace) policy pair. */
const onUnderPair = (entry, { wire, space }) => entry?.on === true && entry.core === wire.policy && entry.policy === space.policy;
/** Whether the notice a person saw covers a namespace: said under the current core policy and this namespace's current policy. */
const noticeCovers = (noticed, { wire, space }) => noticed?.core === wire.policy && noticed.policies?.[space.ns] === space.policy;

/** When the person was told of the data home `home` (by the notice, the question or a typed on), or null. */
const homeTold = ({ told }, home) => (Object.hasOwn(told, home) ? told[home].at : null);

/** The modules a person said no to for the data home `home`: a no holds for the place it was said for, as a yes does. */
const refusedAt = ({ refused }, home) => (Object.hasOwn(refused, home) ? refused[home].modules : []);
/** A command as core/consent choiceAfter takes it: over the namespaces registered now, at the time `at`, for the place told as `home`. */
const commandAt = ({ act, names, yes, spaces }, at, home) => ({ act, names, yes, at, home, core: WIRE.policy,
  here: Object.fromEntries(spaces.map((space) => [space.ns, space.policy])) });

/** Whether nothing is said of the choice: a build with no address, a switch, a record that does not read, your off. */
const isSilent = (held) => !WIRE.url || Boolean(held.killed || held.refused) || held.choice.all === 'off';

/** The namespaces one module word names (the namespace, or a package in it); no word: none named, so all. */
function modulesNamed(spaces, rest = []) {
  const found = rest.slice(0, 1).map((word) => spaces.find((space) => space.ns === word || space.packages.includes(word)));
  if (found.includes(undefined)) throw fail('telemetry-module-unknown', rest[0]);
  return found.map((space) => space.ns);
}

/** A step of its own trace record -> its `out`. */
const tracedOut = (io, name, fn) => (input, ctx) => traced(io, name, fn)(input, ctx).then((res) => res.out);
/** A coded failure as a coded answer (another process holding the sender lock: busy); an uncoded one goes on. */
function codedAnswer(err) {
  if (!isFail(err)) throw err;
  return { code: err.code === 'lock-held' ? 'telemetry-busy' : err.code };
}
/** `fn` under the one sender lock, never waited for. */
const withSendLock = (io, fn) => withLock(io, PATHS.lock, fn, 0);

module.exports = { DAY_MS, daysAgo, addTo, recordAt, attemptOf, writeRecord, writeAttempt, reportText, randomHex, untilDay, hostEvent,
  closedState, choiceEntry, onUnderPair, noticeCovers, homeTold, refusedAt, commandAt,
  isSilent, modulesNamed, tracedOut, codedAnswer, withSendLock };
