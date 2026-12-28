// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Where a repository's reports and deletion requests go: THE one decision (the data home). The machine's ATLASBOUND_DATA_HOME is a lock:
// where the repository's mark or the clone's connection names another server, nothing goes anywhere (`conflict`). A clone this machine
// connected to a Team server, and on: that server, through the Team module's answers (`dataHome`, `dataHomePost`: the clone's own token,
// order and lock), its queue bound to the organisation it first reported to. A repository's committed mark is untrusted: it only holds
// (nothing is sent to the server it names), and so does a clone once connected while its connection or the Team module is off or gone, and
// a linked worktree of it. None of them: AtlasBound's own address (WIRE.url), as before.
const { home: { HOME, dataHomeOf, connectedAs } } = require('@atlasbound/kit');
const { WIRE, PATHS, VENDOR, validate } = require('../contracts/shapes.cjs');
const { sentence, reportsHeldWhy } = require('../contracts/codes.cjs');
const { recordAt, writeRecord } = require('../contracts/helpers.cjs');
const { queued, dropWaiting } = require('./collect.cjs');

const offIn = ({ on }) => new Map([[true, 'module'], [false, 'connection']]).get(on) ?? 'unread'; // by the clone's connection file
/** The home of a clone the Team module gives no answer for: held by the mark, or by how it is connected (`off`: what is off in it,
 * `module` | `connection`; `unread`: its connection file is there and does not say on or off; `unconnected`: it holds none of its own);
 * AtlasBound's address where it was never connected. */
function homeUnanswered(io, mark) {
  const connected = io.root ? connectedAs(io.fs, io.root) : null;
  if (!mark && !connected) return { to: 'vendor', server: WIRE.url || null };
  const kept = connected === 'here' ? recordAt(io.fs, HOME.connection, {}) : null; // one that does not read holds too
  return { to: 'held', server: (mark ?? kept)?.server ?? null, off: kept ? offIn(kept) : 'unconnected' };
}

/** This repository's data home -> { to: 'team' | 'held' | 'conflict' | 'vendor', server, binding?, off?, other? }; in a conflict
 * `server` is the machine's, `other` the one this clone is connected to, else the one the repository's mark names. */
async function homeOf(io) {
  const machine = dataHomeOf(null, io.env.get(HOME.env));
  const repository = io.root ? dataHomeOf(io.fs.readText(HOME.file), null) : null;
  const connected = io.root && io.dataHome ? await io.dataHome() : null;
  const other = machine && [connected, repository].find((one) => one && one.server !== machine.server);
  if (other) return { to: 'conflict', server: machine.server, other: other.server };
  if (connected) return { to: 'team', server: connected.server, binding: connected.binding };
  return homeUnanswered(io, machine ?? repository);
}

/** The queue of a Team home bound to the organisation it reports to: the first report binds it; a clone now connected to another
 * organisation drops every report that waited for the first, which is never replayed elsewhere -> how many were dropped. `before`: the
 * organisation a release that noted no home of a period had bound it to, or null (forgetsOf). */
function queueBound(io, home) {
  const { binding: bound = null, before = bound } = recordAt(io.fs, PATHS.home, {});
  if (bound === home.binding) return 0;
  const dropped = bound === null ? 0 : dropWaiting(io, null);
  writeRecord(io.fs, PATHS.home, { binding: home.binding, before });
  return dropped;
}

/** The name a period and a deletion keep a home by: the organisation's binding, or VENDOR. */
const homeName = (home) => (home.to === 'team' ? home.binding : VENDOR);

/** Which waiting deletions are `home`'s: `isOwn`, by the home each names; `named`, one that names none by the homes it was sent to, in the
 * clone whose own reports went under its id: AtlasBound's, the only one the releases that noted none all knew, and the organisation one of
 * them bound this queue to. So no Team server's answer stands for AtlasBound's. */
function forgetsOf(io, home) {
  const isHere = ({ id }) => queued(io).items.some((item) => item.state !== 'prepared' && validate.jsonOrNull(item.line).period === id);
  const homes = () => {
    const { binding, before = binding } = recordAt(io.fs, PATHS.home, {});
    return [VENDOR, before].filter(Boolean);
  };
  return { isOwn: (one) => one.home === homeName(home),
    named: (one) => (one.home || !isHere(one) ? [one] : homes().map((to) => ({ ...one, home: to }))) };
}

/** How a request reaches `home`: `send(kind, body)` (kind reports | forget) -> { status, text, retryAfterS }; null where nothing may be
 * dialled (held, a conflict, a build with no address). */
function senderOf(home, io, net) {
  if (home.to === 'team') return (kind, body) => io.dataHomePost({ kind, body });
  if (home.to !== 'vendor' || !WIRE.url) return null;
  return (kind, body) => net.post(kind === 'forget' ? WIRE.forget : WIRE.url, body);
}

/** The one line of where everything goes, for the doctor and status (`types`: codes reportsHeldWhy). */
function homeSaid(home, { on, types }) {
  if (home.to === 'conflict') return sentence('conflict', { machine: home.server ?? 'an address that does not read', here: home.other ?? 'an address that does not read' });
  if (home.to !== 'vendor') return `data home: ${home.server ?? 'unknown'} (everything goes here)${home.to === 'held' ? `; held: ${reportsHeldWhy(home.off, types)}` : ''}`;
  return `data home: none (vendor telemetry: ${on ? 'on' : 'off'})`;
}

module.exports = { homeOf, homeName, forgetsOf, queueBound, senderOf, homeSaid };
