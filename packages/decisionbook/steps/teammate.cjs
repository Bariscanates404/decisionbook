// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Whose a plan and a line of it are to this clone, as git says: the one answer the open plan's readers, `new`, `close`, a compared link
// and a decision written over a line all ask, and the mark by which a reader names a teammate instead of "the person".
const { isTheirs, sameSlot, headsOf, isAnswered } = require('../contracts/line.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { sameName } = require('../base/words.cjs');
const { errors: { fail }, hash: { sha256 }, person: { typedFor } } = require('@atlasbound/kit');
const { teammates } = require('../core/text/refused.cjs');
const { isTeammates } = require('../core/sessionwork.cjs');
const { everyRow, personOf, actorOf } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { sentQuestions } = require('./host.cjs');
const store = require('./store.cjs');
const trust = require('./trust.cjs');
// a plan is this clone's work too once a session here made it or the person's yes to it is kept here (steps/trust: the yes the gate
// reads); a record an AI adds takes nothing up, and with no home no yes is kept: git alone says whose it is
const takenUp = (io, id) => Boolean(io.home) && (everyRow(io).some((row) => row.t === ROW.phase && row.id === id && row.phase === 'created')
  || trust.isTrusted(io, store.readPlan(io, id)));

/** Each of `lines` ({ plan, line }: a line of a plan's file; the line that replaced it and the keep on it, where it holds them) that
 * another author than this clone commits as committed is marked with who (`author`); one blame per plan file, and kit's git port reads both
 * sides as blame names an author. Unmarked: this clone's own (not committed yet, its own commit), or git names no one here. -> lines */
async function markTeammates(io, lines) {
  const every = lines.flatMap((d) => [d, d.replaced, d.kept]).filter(Boolean);
  const me = every.length ? (await io.git.me()).mail : null;
  const files = [...new Set(every.map((d) => planFile(d.plan)))];
  const blameOf = async (file) => (me ? store.blameHeld(io, file) : []);
  const blamed = new Map(await Promise.all(files.map(async (file) => [file, await blameOf(file)])));
  every.map((d) => [d, blamed.get(planFile(d.plan))[d.line - 1]]).filter(([, held]) => isTeammates(held?.mail, me))
    .forEach(([d, held]) => Object.assign(d, { author: held.author }));
  return lines;
}

/** THE answer to whose a plan is to this clone's sessions, and whose one `line` of it is -> the other author, where it is a teammate's.
 * A plan is read by its first line, its plan record, and only while no session here took it up. null: this clone's own. */
async function teammateOf(io, id, line = null) {
  if (line === null && takenUp(io, id)) return null;
  const [read] = await markTeammates(io, [{ plan: id, line: line ?? 1 }]);
  return read.author ?? null;
}

/** Why Team could not send question `q` of plan `id`, by its own note of this clone's questions (`sent`: steps/host sentQuestions): only
 * while the question is the one it refused, the same words to the same one; null: it was sent, or nothing is noted. */
function unsentWhy(sent, id, q) {
  const refused = sent.find((one) => one.state === 'refused' && one.plan === id && one.q === q.q && one.asked === q.to
    && one.sha256 === sha256(q.text));
  return refused ? refused.detail ?? refused.code : null;
}
const DROPPED = ['aside']; // a plan set aside is history; a question of any other plan waits until answered, closed or not
/** THE questions that wait with a teammate, for every reader (start, `inbox`): each question of a plan in `views` but one set aside parked
 * with someone (`to`) no human answered yet, whoever wrote it, on any branch: a teammate who pulled it sees it too. `mine`: it waits for
 * the person here; `author`: who asked, if another clone committed it; `unsent`: why Team could not send it, so nobody has it (null: not
 * so). -> [{ id, branch, title, q, text, to, source, mine, author?, unsent }] */
async function parkedWaiting(io, views) {
  const person = await personOf(io);
  const sent = sentQuestions(io);
  const asked = await markTeammates(io, views.filter((v) => !DROPPED.includes(v.state)).flatMap((v) => v.questions
    .filter((q) => q.to && !isAnswered(v, q)).map((q) => ({ plan: v.id, line: q.line, branch: v.branch, title: v.title, q }))));
  return asked.map(({ plan, branch, title, q, author }) => ({ id: plan, branch, title, q: q.q, text: q.text, to: q.to, source: q.source,
    mine: Boolean(person) && sameName(q.to, person), ...(author && { author }), unsent: unsentWhy(sent, plan, q) }));
}

/** The person's lines of `d`'s key standing in `view` (contracts/line headsOf): what a person's line of that key written now replaces. */
const standingLinesOf = (view, d) => (isTheirs(d) ? headsOf(view.decisions.filter((o) => isTheirs(o) && sameSlot(o, d))) : []);

/** A person's decision written over a teammate's standing line of its key in the plan's file (`filed`: the plan as its file holds it;
 * none: a new) is refused, whoever sends it: `<plan>/<key>` would name the new line in every record that named the old one, and no
 * merge would show two people disagreed. -> [code, detail] | null */
async function teammatesLineRefused(io, filed, value) {
  if (!filed || value.t !== 'decision') return null;
  const standing = await markTeammates(io, standingLinesOf(filed.view, value));
  const [theirs] = standing.filter((d) => d.author);
  return theirs ? teammates('decision-teammates', `${filed.view.id}/${value.key}`, theirs.author) : null;
}

async function closedToTheAi(io, id, code) { // a teammate's plan `id` an AI session acts on is refused (`code`), naming whose it is
  const teammate = actorOf(io).who !== 'terminal' && await teammateOf(io, id);
  if (teammate) throw fail(...teammates(code, id, teammate, typedFor(io)));
}
module.exports = { teammateOf, markTeammates, parkedWaiting, standingLinesOf, teammatesLineRefused, closedToTheAi };
