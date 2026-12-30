// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What the person's words are judged on (core/heard), read ONCE per write from this session's rows in their home: who they are, their
// prompts, each turn that ended, what they were asked of whose their words are, and who acts where a judgement reads it. THE writer of the
// rows beside their prompts: a turn that ended, its end judged, such a question put to them. It decides nothing.
const { rows: { session: ROW } } = require('../contracts/home.json');
const { whoseListing } = require('../core/text/refused.cjs');
const { sessionRows, sessionAdd, personOf } = require('./here.cjs');
const { promptsIn } = require('../core/prompts.cjs');

/** A turn ended: the plan as it is then was before the person, and its end is being judged (steps/stop) until keepJudged says it was. */
const keepTurn = (io, session) => sessionAdd(io, session, { t: ROW.turn });
const keepJudged = (io, session) => sessionAdd(io, session, { t: ROW.judged });
/** Whether the last turn's end was never judged to its end (cut by its deadline, or a read failed): what it held was not said. */
function turnUnjudged(io, session) {
  return sessionRows(io, session).findLast((row) => [ROW.turn, ROW.judged].includes(row.t))?.t === ROW.turn;
}
/** The words of a write the person is asked about before they are someone else's (core/heard `asks`), kept once as put to them in the chat.
 * (An earlier release put them in the host's prompt on the call and kept that as another row, `whose-shown`: allowed or denied, it is no
 * question here, so it is asked anew.) */
function keepQuestion(io, session, asks) {
  const rows = sessionRows(io, session);
  const items = [...new Map(asks.map((one) => [`${one.who}\n${one.said}`, one])).values()];
  const listing = whoseListing(items);
  const isPut = rows.some((row) => row.t === ROW.whoseAsked && row.listing === listing);
  if (!isPut) sessionAdd(io, session, { t: ROW.whoseAsked, items, listing });
}
/** A reading made at most once a judgement, where one asks for it. */
const readOnce = (read) => {
  let value;
  return () => {
    value ??= read();
    return value;
  };
};

/** The evidence of one write, read once -> { person, heard, turns, asked, actorOnce }: the person by name, their prompts of this
 * session oldest first (null outside a session: the only messages a record made as theirs may quote), each turn that ended, every
 * question of whose their words are as it was put to them, and the one asking of who acts (actedBy). */
async function sessionEvidence(io) {
  const rows = sessionRows(io, io.session);
  const heard = io.session ? promptsIn(rows) : null;
  const kept = (kind) => rows.filter((row) => row.t === kind);
  return { person: await personOf(io), heard, turns: kept(ROW.turn), asked: kept(ROW.whoseAsked),
    actorOnce: readOnce(() => io.actor(heard)) };
}
/** `evidence` with who acts (`actor`: the root's one answer over the prompts): asked here, by the step, for a judgement that reads it;
 * the root is asked once a write, and never by a write none of whose records is judged by who acts. */
const actedBy = (evidence) => ({ ...evidence, actor: evidence.actorOnce() });

module.exports = { readOnce, sessionEvidence, actedBy, keepTurn, keepJudged, turnUnjudged, keepQuestion };
