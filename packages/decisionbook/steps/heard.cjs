// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the person's words are judged on (core/heard), read ONCE per write from this session's rows in their home: who they are, their
// prompts, each turn that ended, the host's prompts they allowed, and who acts where a judgement reads it. THE writer of the three rows
// beside their prompts: a turn that ended, a host's prompt put to them on a record call, one they allowed. It decides nothing.
const { rows: { session: ROW } } = require('../contracts/home.json');
const { sessionRows, sessionAdd, personOf, promptsIn } = require('./here.cjs');

/** A turn ended: the plan as it is then was before the person. */
const keepTurn = (io, session) => sessionAdd(io, session, { t: ROW.turn });
/** A listing of teammate words put to the person as the host's prompt (steps/shell), kept so (`shown`; once allowed: `allowed`). */
const keepShown = (io, session, { items, listing }) => sessionAdd(io, session, { t: ROW.shown, items, listing });
/** Whether `listing` stands denied among a session's `rows`: put to the person, and no message of theirs since. */
function standsDenied(rows, listing) {
  const last = rows.findLastIndex((row) => row.t === ROW.shown && row.listing === listing);
  return last >= 0 && !promptsIn(rows.slice(last)).length;
}
/** The prompts the person allowed, among a session's `rows`. */
const allowedIn = (rows) => rows.filter((row) => row.t === ROW.allowed);
/** A verb runs on its call's prompt: one put to the person since the last call was allowed (no call since), and is kept so here.
 * -> every prompt allowed in the session */
function keepAllowed(io, session, rows) {
  const now = rows.slice(rows.findLastIndex((row) => row.t === ROW.call) + 1).filter((row) => row.t === ROW.shown)
    .map((row) => ({ ...row, t: ROW.allowed }));
  now.forEach((row) => sessionAdd(io, session, row));
  return [...allowedIn(rows), ...now];
}

/** A reading made at most once a judgement, where one asks for it. */
const readOnce = (read) => {
  let value;
  return () => {
    value ??= read();
    return value;
  };
};

/** The evidence of one write, read once -> { person, heard, turns, allowed, actorOnce }: the person by name, their prompts of this
 * session oldest first (null outside a session: the only messages a record made as theirs may quote), each turn that ended, every
 * prompt they allowed (this call's kept so), and the one asking of who acts (actedBy). */
async function sessionEvidence(io) {
  const rows = sessionRows(io, io.session);
  const heard = io.session ? promptsIn(rows) : null;
  return { person: await personOf(io), heard, turns: rows.filter((row) => row.t === ROW.turn), allowed: keepAllowed(io, io.session, rows),
    actorOnce: readOnce(() => io.actor(heard)) };
}
/** `evidence` with who acts (`actor`: the root's one answer over the prompts): asked here, by the step, for a judgement that reads it;
 * the root is asked once a write, and never by a write none of whose records is judged by who acts. */
const actedBy = (evidence) => ({ ...evidence, actor: evidence.actorOnce() });

module.exports = { readOnce, sessionEvidence, actedBy, keepTurn, keepShown, standsDenied, allowedIn };
