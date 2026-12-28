// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Rows in the person's own home, never in a repository (git would replace an ignored file); no home: whatever needs a yes is asked again.
const { storedLine } = require('../contracts/shapes.cjs');
const { STEP, WORDS } = require('../contracts/codes.cjs');
const { person: { saidAfter, isAiName }, lock: { withLock }, said: { agreementOf } } = require('@atlasbound/kit');
const { keptSaid } = require('../base/words.cjs');
const { isTime, isAfter } = require('../base/time.cjs');
const { files: { promises: KEPT }, rows: { session: ROW }, lockWaitMs: LOCK_WAIT_MS } = require('../contracts/home.json');
const { issuesIn, hasAddress, startIssue } = require('../core/issue.cjs');
const { bookHomeKey, homeNames, fileFor, isSessionName, ENDINGS, homeLines, homeRow, homeLine, VERSION } = require('./here.helpers.cjs');

// THE one reader of the home rows: each line a row of this version (contracts/home.json), any other line not read here and named by
// homeUnknown; a crash may tear the last line; a kept value is one line, so it is the first row
const hereRows = (io, name, bound = {}) => homeLines(io, name, bound).map(homeRow).filter(Boolean);
const hereHas = (io, name, match) => hereRows(io, name).some(match);
// THE writers, each by name: a row appended, one value kept, the rows written whole (under the lock: hereRewrite), a file let go
const hereAdd = (io, name, row) => io.home && io.home.append(bookHomeKey(io, name), homeLine({ ...row, at: io.clock.now() }));
const hereKeep = (io, name, value) => io.home && io.home.writeAtomic(bookHomeKey(io, name), homeLine({ ...value, at: io.clock.now() }));
const hereReplace = (io, name, rows) => io.home && io.home.writeAtomic(bookHomeKey(io, name), rows.map(homeLine).join(''));
const hereRemove = (io, name) => io.home && io.home.remove(bookHomeKey(io, name));
/** A store of rows written whole under its own lock (kit's): `change` takes the rows it holds (`bound` as hereRows) and gives the
 * rows it holds then, atomically, so two judgements at once never lose each other's rows between a read and a write. A holder is
 * waited for LOCK_WAIT_MS (contracts/home.json), then lock-held: a row is never worth a hang. */
const hereRewrite = (io, name, change, bound) => io.home && withLock({ ...io, fs: io.home }, bookHomeKey(io, `${name}.lock`),
  async () => hereReplace(io, name, change(hereRows(io, name, bound))), LOCK_WAIT_MS);
const hereValue = (io, name) => hereRows(io, name)[0] ?? null;
/** Each home file here with lines that are no row of this version (torn, not JSON, another version or none), and how many: what
 * hereRows does not read, named (debug decisionbook), never migrated. */
const homeUnknown = (io) => homeNames(io).filter((name) => ENDINGS.some((ending) => name.endsWith(ending))).sort()
  .map((file) => ({ file, rows: homeLines(io, file).filter((line) => line && !homeRow(line)).length })).filter((one) => one.rows > 0);

/** Every row every session of this repository kept on this machine. */
const sessionNames = (io) => homeNames(io).filter(isSessionName);
const everyRow = (io) => sessionNames(io).flatMap((name) => hereRows(io, name));
const sessionRows = (io, session) => (session ? hereRows(io, fileFor.session(session)) : []);
const sessionAdd = (io, session, row) => session && hereAdd(io, fileFor.session(session), row);
/** The person's prompt rows among a session's `rows`, oldest first; one whose sentences were let go (steps/closing) says none. */
const promptsIn = (rows) => rows.filter((row) => row.t === ROW.prompt).map((row) => ({ ...row, said: row.said ?? [] }));
const sessionReads = (io, session) => sessionRows(io, session).filter((row) => row.t === ROW.read).map(({ id, door }) => ({ id, door }));

function sessionRead(io, session, ids, door) {
  const read = sessionReads(io, session);
  [...new Set(ids)].filter((id) => !read.some((r) => r.id === id && r.door === door))
    .forEach((id) => sessionAdd(io, session, { t: ROW.read, id, door }));
}

/** The receipt of a search over the plans really run in this session (`find`, `show file:`): a row of its own kind, once a session;
 * an e2e intake reads it (readsByPlan). It names no plan: a search is no reading of one. */
function sessionSearched(io, session) {
  if (!sessionRows(io, session).some((row) => row.t === ROW.searched)) sessionAdd(io, session, { t: ROW.searched });
}

// A read receipt: a file of this repository this session read (a Read, or a shell command that names it), with the tool it came
// through; once per session and file, one `research.read` row each. A write is no read; a tool's answer leaves none.
function keepReads(io, session, files, via) {
  const had = sessionRows(io, session).filter((row) => row.t === ROW.opened).map((row) => row.file);
  [...new Set(io.home && session ? files : [])].filter((file) => !had.includes(file)).forEach((file) => {
    sessionAdd(io, session, { t: ROW.opened, file, via });
    const code = via === 'Read' ? 'read-by-tool' : 'read-by-shell';
    io.trace.record({ run: io.run, step: STEP.read, ok: true, n: {}, codes: { [code]: 1 }, ref: { file, via, session } });
  });
}
// the words of the messages a plan was made from: in the session that opened it, the person's since the plan made before it there; a plan
// no session here opened is asked for by this session's, since its last plan
function askedWords(sessions, id) {
  const isMade = (row) => row.t === ROW.phase && row.phase === 'created';
  const made = (rows) => rows.findIndex((row) => isMade(row) && row.id === id);
  const opened = sessions.map(([, rows]) => rows).find((rows) => made(rows) >= 0);
  const rows = opened ? opened.slice(0, made(opened)) : sessions.find(([here]) => here)?.[1] ?? [];
  return promptsIn(rows.slice(rows.findLastIndex(isMade) + 1)).flatMap((row) => row.said.map(([text]) => text));
}
/** What was read in each plan's sessions (a session whose rows name the plan, and this one), per plan id: the files, the plans a
 * `show` gave in full, whether a search (`find`, `show file:`) really ran there, the tools and commands that answered there (steps/looks)
 * and the words that asked for it; no home: none. -> (id) => { read, shown, searched, called, asked } */
function readsByPlan(io) {
  const named = (rows, id) => rows.some((row) => row.id === id || Object.hasOwn(row.plans || {}, id));
  const sessions = sessionNames(io).map((name) => [io.session && name === fileFor.session(io.session), hereRows(io, name)]);
  const kept = (id, keep) => [...new Set(sessions.filter(([here, rows]) => here || named(rows, id)).flatMap(([, r]) => r.flatMap(keep)))];
  return (id) => ({ read: kept(id, (row) => (row.t === ROW.opened ? [row.file] : [])),
    shown: kept(id, (row) => (row.t === ROW.read && row.door === 'show' ? [row.id] : [])),
    searched: kept(id, (row) => (row.t === ROW.searched ? [row.t] : [])).length > 0,
    called: kept(id, (row) => (row.t === ROW.called && row.ok ? [row.tool] : [])), asked: askedWords(sessions, id) });
}

// how a session began (task, resume or other) and each person's /resume-handoff in it, a flag per row, never the prompt's words; no row: it
// cannot tell. a row per prompt, so the last one's time says when a person last had a turn
function begunOf(io, session) {
  const rows = promptsIn(sessionRows(io, session));
  return { as: rows[0]?.as ?? null, resumed: rows.some((row) => row.as === 'resume'), lastAt: rows.at(-1)?.at ?? null };
}
/** Whether `session` works on READY plan `view`: it made or built from it, wrote to it, the plan went READY while it ran, the person
 * resumed their handoff in it, or it began with no new task; no home or session: it does (limit: two sessions on one branch both do). */
function worksOn(io, session, view) {
  const on = (row) => row.id === view.id && (row.t === ROW.phase || (row.t === ROW.read && row.door === 'write'));
  const begun = begunOf(io, session);
  if (!io.home || !session || sessionRows(io, session).some(on) || begun.resumed || begun.as !== 'task') return true;
  const since = startedAt(io, session);
  return Boolean(since && view.ready && isAfter(view.ready.at, since));
}
// the decisions the plan pack said in this context, `<id>/<key>`; a compaction or clear (a `forgot` row) ends the context that held them
const SAID_BY = { [ROW.packed]: (said, row) => new Set([...said, ...row.refs]), [ROW.forgot]: () => new Set() };
const saidByPack = (io, session) => sessionRows(io, session)
  .reduce((said, row) => (SAID_BY[row.t] ? SAID_BY[row.t](said, row) : said), new Set());
/** The rule of whose words a decision holds, for the answer of a verb that opens a plan in a context no message brought it to (one about
 * unprotected files alone gives it to nobody): once a context, its row kept here as the prompt keeps its own. -> [the rule] | [] */
function ruleOwed(io) {
  const rows = sessionRows(io, io.session);
  const context = rows.slice(rows.findLastIndex((row) => row.t === ROW.forgot) + 1);
  if (!io.home || !io.session || context.some((row) => row.t === ROW.ruled)) return [];
  ruleGiven(io, io.session);
  return [WORDS.whoseGuide];
}
const ruleGiven = (io, session) => sessionAdd(io, session, { t: ROW.ruled });
const FORGETS = ['compact', 'clear']; // a SessionStart source whose context no longer holds what was said
const contextEnds = (io, event) => FORGETS.includes(event.source) && sessionAdd(io, event.session_id, { t: ROW.forgot });
// a prompt's row: its flag, its sentences (in the person's home: they find a `said` as theirs and whose it is), what the message agrees to,
// judged here, on the text as it was typed, line ends and quotation marks in it (kit agreementOf), and the issues it names
// (core/issue: `task` the work to do), numbers alone; git says which repository this is only for a message with an address
async function keepPrompt(io, session, { as, text }) {
  const { issues, task } = issuesIn(text, hasAddress(text) ? await io.git.origin() : null);
  sessionAdd(io, session, { t: ROW.prompt, as, said: keptSaid(text), agrees: agreementOf(text) ?? undefined,
    ...(issues.length && { issues }), ...(task.length && { task }) });
}
/** The issue this session's work starts from: the task message's, else the first message since its last plan naming one as the work,
 * else the first naming any (a mere mention is no task), else HEAD's branch's; null where none or several. -> { issue, from } | null */
function startedFrom(io, branch, rows = sessionRows(io, io.session)) {
  const since = promptsIn(rows.slice(rows.findLastIndex((row) => row.t === ROW.phase && row.phase === 'created') + 1));
  return startIssue(since.find((row) => row.task)?.task ?? since.find((row) => row.issues)?.issues ?? [], branch);
}
/** The person's prompts this session's rows hold, oldest first: the only messages a record made as theirs may quote (core/heard); another
 * session's prompt (one the AI could start) never counts; null outside a session. */
const promptsOf = (io) => (io.session ? promptsIn(sessionRows(io, io.session)) : null);
/** Who acts here, by kit's one answer (the root's `io.actor`) over those rows. */
const actorOf = (io) => io.actor(promptsOf(io));
/** Who the person working here is, by name: the root's one answer (`io.identity`: the name kept on their machine since setup, an account
 * where a root holds one), which every record of theirs carries; null where no one is named, or the name is one the AI goes by. */
async function personOf(io) {
  const who = await io.identity();
  return who?.name && !isAiName(who.name) ? who.name : null;
}
/** Whether a person stands behind an act on what was made at `at` (a plan's `new`): yes, no, or unknown, never a yes (kit's rule). */
const promptedSince = (io, at) => saidAfter(actorOf(io), at);

// DecisionBook's own ear, the statements kept from prompts, in this repository's home folder; no home: nothing is kept
const keptRows = (io) => hereRows(io, KEPT);
const keepRows = (io, rows) => io.home
  && io.home.writeAtomic(bookHomeKey(io, KEPT), rows.map((row) => storedLine({ v: VERSION, ...row }, row.at)).join(''));
const keptAt = (io) => (io.home ? `~/${bookHomeKey(io, KEPT)}` : null);

const keptStart = (io, session) => (session ? hereValue(io, fileFor.start(session)) : null);
const startedAt = (io, session) => [(keptStart(io, session) || {}).at].find(isTime) || null;

module.exports = { everyRow, homeUnknown, hereRows, hereHas, hereAdd, hereRewrite, hereReplace, hereRemove, hereValue, hereKeep,
  sessionRows, sessionAdd, sessionReads, sessionRead, sessionSearched, keepReads, readsByPlan, saidByPack, ruleOwed, ruleGiven,
  contextEnds, keepPrompt, startedFrom, promptsIn, promptsOf, actorOf, personOf, promptedSince, begunOf, worksOn, keptRows, keepRows,
  keptAt, keptStart, startedAt, sessionNames };
