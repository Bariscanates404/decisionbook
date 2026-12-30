// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Where a repository's reports and deletion requests go: THE one decision (the data home). The machine's ATLASBOUND_DATA_HOME is a lock:
// where the repository's mark or the clone's connection names another server, nothing goes anywhere (`conflict`). A clone this machine
// connected to a Team server, and on: that server, through the Team module's answers (`dataHome`, `dataHomePost`: the clone's own token,
// order and lock), its queue bound to the organisation it first reported to. A repository's committed mark is untrusted: it only holds
// (nothing is sent to the server it names), a connection file a commit brought is such a mark, and so does a clone once connected while
// its connection or the Team module is off or gone, and a linked worktree of it. None of them: AtlasBound's own address (WIRE.url).
const { errors: { thrownCode }, home: { HOME, dataHomeOf, homeText, connectedAs } } = require('@atlasbound/kit');
const { WIRE, PATHS, VENDOR, validate } = require('../contracts/shapes.cjs');
const { TEXT, sentence, reportsHeldWhy } = require('../contracts/codes.cjs');
const { recordAt, writeRecord } = require('../contracts/helpers.cjs');
const { queued, dropWaiting } = require('./collect.cjs');

const offIn = ({ on }) => new Map([[true, 'module'], [false, 'connection']]).get(on) ?? 'unread'; // by the clone's connection file
/** What the repository `fs` reads says by itself -> { as: how it is connected (kit connectedAs), kept: what its connection file holds, {}
 * where it does not read, mark: its committed mark, else the server that a connection file no connect wrote here names }. */
function marksIn({ fs }) {
  const as = connectedAs(fs);
  const isRead = thrownCode(() => fs.readText(HOME.connection, { noLink: true })) === null; // a link in its place does not
  const kept = isRead ? recordAt(fs, HOME.connection, {}) : {};
  const brought = as === 'brought' ? dataHomeOf(homeText(kept.server), null) : null;
  return { as, kept, mark: dataHomeOf(fs.readText(HOME.file), null) ?? brought };
}
/** The home of a clone no Team server answers for: held by the mark, or by how it is connected (`off`: `module` | `connection`, what is
 * off in it; `unread`: its file does not say, or the Team module says so; `unconnected`: it holds none of its own); else AtlasBound's. */
function homeUnanswered({ as, kept, mark }, off = null) {
  if (!mark && !as) return { to: 'vendor', server: WIRE.url || null };
  return { to: 'held', server: (mark ?? kept).server ?? null, off: as === 'here' ? off ?? offIn(kept) : 'unconnected' };
}

/** The home of a clone its Team module answers for: that server; held where the module does not say how long its server keeps a report
 * (one older than this release), for the person could not be told. */
const homeAnswered = ({ server, binding, keepDays }) => (Number.isInteger(keepDays) ? { to: 'team', server, binding, keepDays }
  : { to: 'held', server, off: 'unsaid' });

/** This repository's data home -> { to: 'team' | 'held' | 'conflict' | 'vendor', server, binding?, keepDays?, off?, other? }; in a conflict
 * `server` is the machine's, `other` the one this clone is connected to, else the one the repository's mark names. */
async function homeOf(io) {
  const machine = dataHomeOf(null, io.env.get(HOME.env));
  const [here, answer] = io.root ? [marksIn(io), await io.dataHome?.()] : [{ as: null, mark: null }];
  const connected = answer?.server ? answer : null;
  const other = machine && [connected, here.mark].find((one) => one && one.server !== machine.server);
  if (other) return { to: 'conflict', server: machine.server, other: other.server };
  if (connected) return homeAnswered(connected);
  return homeUnanswered({ ...here, mark: machine ?? here.mark }, answer?.off);
}

/** The queue of a Team home bound to the organisation it reports to: the first report binds it; a clone now connected to another
 * organisation of a server drops every report that waited there for the first, never replayed elsewhere -> how many were dropped.
 * `before`: the organisation a release that noted no home of a period had bound it to, or null (forgetsOf). */
function queueBound(io, home) {
  const { binding: bound = null, before = bound } = recordAt(io.fs, PATHS.home, {});
  if (bound === home.binding) return 0;
  const dropped = bound === null ? 0 : dropWaiting(io, (item) => item.home === toldName(home));
  writeRecord(io.fs, PATHS.home, { binding: home.binding, before });
  return dropped;
}

/** The name a person is told a home by (core/consent `told`): the server that is its data home, connected or held for it, VENDOR for
 * none; a conflict of two is a place of its own. */
const toldName = ({ to, server }) => ({ vendor: VENDOR, conflict: to }[to] ?? server ?? 'unknown');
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

/** Where the reports go, as status and setup say it: the clone's Team server, held here with why, AtlasBound's address, or nowhere in a
 * build with none (`types`: codes reportsHeldWhy). */
function goesLine(home, types) {
  const server = home.server ?? 'unknown';
  if (home.to === 'team') return sentence('goesTeam', { server });
  if (home.to === 'held') return sentence('held', { server, why: reportsHeldWhy(home.off, types) });
  if (home.to === 'conflict') return homeSaid(home, {});
  return WIRE.url ? sentence('goes', { url: WIRE.url }) : TEXT.noAddress;
}

/** The one line of where everything goes, for the doctor and a conflict (`types`: codes reportsHeldWhy). */
function homeSaid(home, { on, types }) {
  if (home.to === 'conflict') return sentence('conflict', { machine: home.server ?? 'an address that does not read', here: home.other ?? 'an address that does not read' });
  if (home.to !== 'vendor') return `data home: ${home.server ?? 'unknown'} (everything goes here)${home.to === 'held' ? `; held: ${reportsHeldWhy(home.off, types)}` : ''}`;
  const at = WIRE.url ? `, to ${new URL(WIRE.url).host}` : '';
  return `data home: none (vendor telemetry: ${on ? `on${at}` : 'off'})`;
}

module.exports = { homeOf, toldName, homeName, forgetsOf, queueBound, senderOf, goesLine, homeSaid };
