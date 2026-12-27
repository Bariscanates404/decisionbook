// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `close <id>`: record what shipped, the plan's own commits, and who closed it, and print the one commit of the record; work not committed
// yet is refused with the commit the person makes first, and nothing is written. Only a READY plan, on its own branch (only there is
// HEAD's line its work); a teammate's by a person, never an AI session; one no commit holds yet gives way to the next; one with a finding
// left open, an issue unchecked, a hunt finding no record keeps or a test kept red for no issued finding is refused.
const { errors: { fail }, text: { lines: { filled } }, person: { typedFor } } = require('@atlasbound/kit');
const { WORDS, shortOf } = require('../contracts/codes.cjs');
const { isAnswered, holdsClose } = require('../contracts/line.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { closedOf, sinceHead, issuesOf } = require('../core/close.cjs');
const { closedFlow, linesFlow, reviewsFlow } = require('../core/flow.cjs');
const { closeElsewhere, closeHeld } = require('../core/text/refused.cjs');
const { workCommit } = require('../core/text/state.cjs');
const { openQuestionText } = require('../core/text/records.cjs');
const { methodMovedWhy } = require('../core/text/method.cjs');
const { openLines } = require('../core/text/open.cjs');
const { AI } = require('../core/whose.cjs');
const { personOf, promptedSince } = require('./here.cjs');
const { isUnsealed, keepClosed, letGo } = require('./closing.cjs');
const { workNow, proofTree, movedSince } = require('./tree.cjs');
const { closedToTheAi } = require('./teammate.cjs');
const { flowRow } = require('./phase.cjs');
const store = require('./store.cjs');
const { proofOwed, flakesSeen } = require('./check.cjs');
const { e2eFlow } = require('../core/e2e.cjs');
const { reviewsOwed, skipCodes } = require('../core/review.cjs');
const { spentOf, PHASES } = require('./usage.cjs');
const { methodCodes } = require('../core/method.cjs');
const { openItems } = require('./touch.cjs');
const { closeFindings } = require('./finding.cjs');

/** Who a close is signed by: the person by name, at their terminal or in a session they prompted since the plan began (no one named
 * here: refused with the one way to give the name); any other session is the AI. */
async function closerOf(io, view) {
  if (promptedSince(io, view.at) !== 'yes') return AI;
  const person = await personOf(io);
  if (!person) throw fail('person-unnamed', shortOf('person-unnamed', typedFor(io)));
  return person;
}

/** HEAD, on the plan's own branch with no commit since the plan's head that another branch holds; else why nothing is recorded. */
async function ownLine(io, view) {
  const here = await io.git.branch();
  const head = await io.git.head();
  if (here !== view.branch) throw fail('plan-close-off-branch', closeElsewhere(view, here));
  const shared = await io.git.shared(sinceHead(view), here);
  if (!shared) throw fail('git-failed', filled(WORDS.closeNoHead, { id: view.id }));
  if (!shared[0]) return head;
  // git cannot tell how another branch came to hold this line, so every route is a condition the person checks
  const { detail, routes } = closeHeld(view, shared[0], head);
  throw Object.assign(fail('plan-close-merged', detail), { routes });
}

/** A plan with a question that holds its close (contracts/line holdsClose) is not closed, whatever the closer says shipped. */
function answeredOrRefused(view) {
  const open = view.questions.filter((q) => holdsClose(view, q)).map((q) => openQuestionText(view, q));
  if (open.length) throw fail('ready-open-question', filled(WORDS.closeOpen, { id: view.id, questions: open.join('; ') }));
}
/** The commit's subject as the closer words it (`--subject`), one line; none given: the plan's title stands, unless a question of
 * the plan is still unanswered: then the title may name a part that was left out, and the closer says what shipped. */
function closeSubject(view, flags) {
  if (!view.ready) throw fail('plan-not-ready', `${view.id}: ${WORDS.closeDraft}`); // a plan never READY shipped nothing
  // one line, plain spaces
  const said = typeof flags.subject === 'string' ? flags.subject.split(/[\r\n]/)[0].replace(/\s+/g, ' ').trim() : '';
  const open = view.questions.filter((q) => !isAnswered(view, q)).map((q) => q.q);
  if (!said && open.length) throw fail('plan-close-subject', `${view.id}: ${open.join(', ')}: ${shortOf('plan-close-subject')}`);
  return said ? { subject: said } : {};
}
/** Done as plan `id`'s method asks, or refused with what is owed: a method that does not resolve asks nothing, so nothing could be
 * proven (held as its edits are, until ready binds one that does); each command it must see green ran green on the tree it ships
 * (steps/check); each review step it names passed on that tree. -> { judged: the plan with its method, browser: its proof's codes,
 * shipped: the tree it ships } */
async function doneOrRefused(io, id) {
  const judged = store.readWeb(io, { config: store.bookConfig(io) }).views.find((v) => v.id === id);
  if (judged.method?.refusal) throw fail('plan-method-moved', `${id}: ${methodMovedWhy(judged)}`);
  const { owed, said, codes: browser, moved } = await proofOwed(io, judged);
  if (owed.length) throw fail('close-unproven', `${id}: ${said}${moved}`);
  const proof = await proofTree(io, judged);
  const unreviewed = reviewsOwed(judged, proof.tree);
  if (unreviewed.length) throw fail('close-unreviewed', `${id}: ${unreviewed.join(' ; ')}${movedSince(io, id, proof)}`);
  return { judged, browser, shipped: proof.tree };
}

async function close({ rest, flags = {} }, io) {
  if (!rest[0]) throw fail('plan-args', WORDS.usage.close);
  const view = store.readPlan(io, rest[0]);
  const { commits, changed, rides, tree } = await workNow(io, view);
  const unsealed = await isUnsealed(io, view, changed); // a close no commit holds: this one takes its place; one held: nothing changes
  if (view.stage === 'closed' && !unsealed) return { out: { id: view.id, code: 'plan-close-done' }, code: 'plan-close-done', n: {} };
  if (view.ready) answeredOrRefused(view);
  const subject = closeSubject(view, flags);
  await closedToTheAi(io, view.id, 'plan-close-theirs');
  const head = await ownLine(io, view);
  const work = { title: view.title, issues: issuesOf(view), rides, ...subject }; // not committed yet: its commit comes first
  if (rides.length) throw fail('plan-close-uncommitted', `${view.id}: ${shortOf('plan-close-uncommitted')}: ${workCommit(work)}`);
  const { judged, browser, shipped } = await doneOrRefused(io, view.id);
  // its findings: each kept as a record, each opened issue checked, none left open, each test kept red tied to one issued (steps/finding)
  await closeFindings(io, judged);
  const closed = closedOf(view, commits, head);
  const by = await closerOf(io, view);
  const n = { commits: commits.length, own: closed.own.length };
  // nothing of its own committed yet: nothing is written, so a later close works and an earlier one stands
  if (!closed.own.length) return { out: { id: view.id, code: 'plan-close-empty' }, code: 'plan-close-empty', n };
  if (unsealed) store.dropLine(io, view.id, view.closed.line);
  store.put(io, view.id, { t: 'closed', ...closed, by, ...subject });
  keepClosed(io, view.id, tree);
  letGo(io, view.id);
  // what the run spent (tokens, a cost at list price), the lines its own commits changed, and that it is done (its method's proof and
  // review held), its review runs (passes, findings, cost), with the method it ran and each review step it did not run, by why
  const lines = linesFlow(commits.filter((c) => closed.own.some((own) => own.sha === c.sha)));
  const e2e = e2eFlow(judged, { tree: shipped, tests: closed.tests.length, flakes: flakesSeen(io, judged) }); // end-to-end tests' numbers
  flowRow(io, view.id, { name: 'closed', n: { ...closedFlow(view, io.clock.now()), ...lines, ...spentOf(io, view.id, PHASES), done: 1,
    ...reviewsFlow(judged), ...spentOf(io, view.id, ['review'], 'review_'), ...e2e.n }, codes: { ...methodCodes(judged), ...skipCodes(judged),
    ...browser, ...e2e.codes } });
  const open = openLines(await openItems(io, store.readWeb(io)), [view.id]); // closing it clears no open item of it
  const outOfGit = !(await io.git.unignored([planFile(view.id)])).length;
  const out = { id: view.id, code: 'plan-closed', ...closed, ...subject, title: view.title, issues: issuesOf(view), open, outOfGit };
  return { out, code: out.code, n };
}

/** The commits that carry a close's riding work, newest first: the one holding the record's line (the commit the close printed) for the
 * riding files it changes; for a file committed apart, the first commit after the close's head to change it (history is walked for such a
 * file only). None found (that head no longer under HEAD: a rebase, a squash): the record's commit stands for all of the work. */
async function carriedBy(io, view) {
  const { closed } = view;
  const line = (await store.blameHeld(io, planFile(view.id)))[closed.line - 1];
  const record = line?.sha ? { ...line, files: await io.git.filesOf(line.sha) } : { files: [] };
  const apart = closed.rides.filter((file) => !record.files.includes(file));
  const since = apart.length && closed.head && await io.git.under(closed.head) ? (await io.git.commits(closed.head)).reverse() : [];
  const first = [...new Set(apart.map((file) => since.find((c) => c.files.includes(file))).filter(Boolean))].reverse();
  const carriers = record.sha && (apart.length < closed.rides.length || !first.length) ? [record, ...first] : first;
  return carriers.map(({ sha, subject }) => ({ sha, subject: subject || null }));
}

/** A closed plan's record as its readers take it: the commits that carry its riding work are its own too, read from git, never
 * stored; until one does, `waits` says so. */
async function closeAsShipped(io, view) {
  const { closed } = view;
  if (!closed.rides) return closed;
  const carried = await carriedBy(io, view);
  return carried.length ? { ...closed, own: [...carried, ...closed.own] } : { ...closed, waits: true };
}

module.exports = { close, closeAsShipped };
