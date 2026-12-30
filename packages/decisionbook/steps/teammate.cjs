// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whose a plan and a line of it are to this clone, as git says: the one answer the open plan's readers, `new`, `close`, a compared link
// and a decision written over a line all ask, and the author by which a reader names a teammate instead of "the person".
const { isTheirs, decisionRef, sameSlot, headsOf, conflictsIn, UNANSWERED, questionState, questionsIn } = require('../contracts/line.cjs');
const { isAside, isClosed } = require('../contracts/planstate.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { sameName } = require('../base/words.cjs');
const { errors: { fail }, hash: { sha256 }, person: { typedFor } } = require('@atlasbound/kit');
const { teammates } = require('../core/text/refused.cjs');
const { isTeammates } = require('../core/sessionwork.cjs');
const { scopeOf } = require('../core/fold.cjs');
const { isMade } = require('../core/prompts.cjs');
const { teamsNote } = require('../core/teamnote.cjs');
const { everyRow, personOf, actorOf } = require('./here.cjs');
const { sentQuestions } = require('./host.cjs');
const store = require('./store.cjs');
const trust = require('./trust.cjs');
// a plan is this clone's work too once a session here made it or the person's yes to it is kept here (steps/trust: the yes the gate
// reads); a record an AI adds takes nothing up, and with no home no yes is kept: git alone says whose it is
const takenUp = (io, id) => Boolean(io.home) && (everyRow(io).some((row) => isMade(row) && row.id === id)
  || trust.isTrusted(io, store.readPlan(io, id)));

/** Each of `lines` ({ plan, line }: a line of a plan's file; the line that replaced it and the keep on it, where it holds them) as a new
 * row, one that another author than this clone commits as committed with who (`author`); one blame per plan file, and kit's git port reads
 * both sides as blame names an author. No author: this clone's own (not committed yet, its own commit), or git names no one here. */
async function withAuthors(io, lines) {
  const every = lines.flatMap((d) => [d, d.replaced, d.kept]).filter(Boolean);
  const me = every.length ? (await io.git.me()).mail : null;
  const files = [...new Set(every.map((d) => planFile(d.plan)))];
  const blameOf = async (file) => (me ? store.blameHeld(io, file) : []);
  const blamed = new Map(await Promise.all(files.map(async (file) => [file, await blameOf(file)])));
  const named = (d, held = blamed.get(planFile(d.plan))[d.line - 1]) => (isTeammates(held?.mail, me) ? { ...d, author: held.author } : d);
  return lines.map((d) => ({ ...named(d), ...(d.replaced && { replaced: named(d.replaced) }), ...(d.kept && { kept: named(d.kept) }) }));
}
/** `web` with whose each line of its conflicts is, for a reader that says them: a conflict stays one object on every line it is on. */
async function withWhose(io, web) {
  const conflicts = conflictsIn(web.decisions);
  if (!conflicts.length) return web;
  const lines = await withAuthors(io, conflicts.flatMap((conflict) => conflict.lines));
  const told = new Map(conflicts.map((conflict) => [conflict, { ...conflict, lines: lines.splice(0, conflict.lines.length) }]));
  const inPlace = (row) => (row.conflict ? { ...row, conflict: told.get(row.conflict) } : row);
  const unmet = (row) => (row.changed ? { ...row, changed: row.changed.map(inPlace) } : row); // the row of the decisions a plan meets
  return { ...web, decisions: web.decisions.map(inPlace), views: web.views.map((v) => ({ ...v, decisions: v.decisions.map(inPlace),
    changed: v.changed.map(inPlace), unmet: v.unmet.map(unmet) })) };
}

/** THE answer to whose a plan is to this clone's sessions, and whose one `line` of it is -> the other author, where it is a teammate's.
 * A plan is read by its first line, its plan record, and only while no session here took it up. null: this clone's own. */
async function teammateOf(io, id, line = null) {
  if (line === null && takenUp(io, id)) return null;
  const [read] = await withAuthors(io, [{ plan: id, line: line ?? 1 }]);
  return read.author ?? null;
}

/** THE questions that wait with a teammate, for every reader (start, `inbox`): each question of a plan in `views` but one set aside parked
 * with someone (`to`) no human answered yet, whoever wrote it, on any branch: a teammate who pulled it sees it too. `mine`: it waits for
 * the person here; `author`: who asked, if another clone committed it; `later`: the person's word that put it off, so it holds the close;
 * `unsent`: why Team could not send it, so nobody has it (null: not so); `goes`: Team sends it from here by itself, and `sent`: with whom
 * it is through Team (teamsNote), as no closed plan's.
 * -> [{ id, branch, title, q, text, to, source, later, mine, author?, unsent, goes, sent }] */
async function parkedWaiting(io, views) {
  const person = await personOf(io);
  const asked = await withAuthors(io, views.filter((v) => !isAside(v)).flatMap((v) => questionsIn(v, UNANSWERED)
    .filter((q) => q.to).map((q) => ({ plan: v.id, line: q.line, v, q }))));
  const waiting = asked.map(({ v, q, author }) => {
    const mine = Boolean(person) && sameName(q.to, person);
    return { v, q, author, mine, isSentHere: !mine && !author && !isClosed(v) };
  });
  const notes = sentQuestions(io, waiting.filter(({ isSentHere }) => isSentHere)
    .map(({ v, q }) => ({ plan: v.id, q: q.q, asked: q.to, sha256: sha256(q.text), files: scopeOf(v) })));
  return waiting.map(({ v, q, author, mine, isSentHere }) => {
    const { unsent, goes, sent } = teamsNote(notes, v.id, q);
    const { later } = questionState(v, q);
    return { id: v.id, branch: v.branch, title: v.title, q: q.q, text: q.text, to: q.to, source: q.source, later, mine,
      ...(author && { author }), unsent, goes: goes && isSentHere, sent: isSentHere ? sent : null };
  });
}

/** The person's lines of `d`'s key standing in `view` (contracts/line headsOf): what a person's line of that key written now replaces. */
const standingLinesOf = (view, d) => (isTheirs(d) ? headsOf(view.decisions.filter((o) => isTheirs(o) && sameSlot(o, d))) : []);

/** A person's decision written over a teammate's standing line of its key in the plan's file (`filed`: the plan as its file holds it;
 * none: a new) is refused, whoever sends it: `<plan>/<key>` would name the new line in every record that named the old one, and no
 * merge would show two people disagreed. -> [code, detail] | null */
async function teammatesLineRefused(io, filed, value) {
  if (!filed) return null;
  const standing = await withAuthors(io, standingLinesOf(filed.view, value));
  const [theirs] = standing.filter((d) => d.author);
  return theirs ? teammates('decision-teammates', decisionRef({ plan: filed.view.id, key: value.key }), theirs.author) : null;
}

async function closedToTheAi(io, id, code) { // a teammate's plan `id` an AI session acts on is refused (`code`), naming whose it is
  const teammate = actorOf(io).who !== 'terminal' && await teammateOf(io, id);
  if (teammate) throw fail(...teammates(code, id, teammate, typedFor(io)));
}
module.exports = { teammateOf, withAuthors, withWhose, parkedWaiting, standingLinesOf, teammatesLineRefused, closedToTheAi };
