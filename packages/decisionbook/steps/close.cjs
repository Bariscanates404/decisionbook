// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// `close <id>`: record what shipped, the plan's own commits, and who closed it, and print the one commit of the record; work not committed
// yet is refused with the commit the person makes first, and nothing is written. Only a READY plan that nothing holds, on its own branch
// (only there is HEAD's line its work); a teammate's by a person, never an AI session; one no commit holds yet gives way to the next; one
// with a finding left open, an issue unchecked, a hunt finding no record keeps or a test kept red for no issued finding is refused.
const { errors: { fail }, text: { lines: { filled } }, person: { typedFor } } = require('@atlasbound/kit');
const { WORDS, shortOf } = require('../contracts/codes.cjs');
const { isClosedFiled, isAsideFiled } = require('../contracts/planstate.cjs');
const { ASKED, questionsIn, holdsClose } = require('../contracts/line.cjs');
const { planFile } = require('../contracts/shapes.cjs');
const { oneSpaced } = require('../base/words.cjs');
const { creditedOf, closedOf, sinceHead, issuesOf } = require('../core/close.cjs');
const { closedFlow, linesFlow, reviewsFlow } = require('../core/flow.cjs');
const { closeElsewhere } = require('../core/text/refused.cjs');
const { workCommit, recordCommit } = require('../core/text/state.cjs');
const { causeText } = require('../core/text/gate.cjs');
const { toldCauses } = require('../core/gate.cjs');
const { openQuestionText } = require('../core/text/records.cjs');
const { openLines } = require('../core/text/open.cjs');
const { AI } = require('../core/whose.cjs');
const { personOf, promptedSince } = require('./here.cjs');
const { keepClosed, closingPlan } = require('./closing.cjs');
const { closeLine, closesAfterGone } = require('./branchof.cjs');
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

/** What plan `view` shipped, on the branch it is the work of (steps/branchof): the commits a close names, and those it says it could not
 * tell (core/close creditedOf). -> { closed: as the record holds them, line, start: the commit it began at, where this clone lacks it } */
async function shippedHere(io, view) {
  const here = await io.git.branch();
  if (here !== view.branch && !(await closesAfterGone(io, view))) throw fail('plan-close-off-branch', closeElsewhere(view, here));
  const asked = await closeLine(io, view, here);
  const closed = closedOf(view, creditedOf(view, asked), { count: asked.line.length, head: await io.git.head(), branch: here });
  return { closed, line: asked.line, ...(asked.isLost && { start: sinceHead(view) }) };
}

/** A plan with a question that holds its close (contracts/line holdsClose) is not closed, whatever the closer says shipped. */
function answeredOrRefused(view) {
  const open = view.questions.filter((q) => holdsClose(view, q)).map((q) => openQuestionText(view, q));
  if (open.length) throw fail('ready-open-question', filled(WORDS.closeOpen, { id: view.id, questions: open.join('; ') }));
}
/** The commit's subject as the closer words it (`--subject`), one line; none given: the plan's title stands, unless a question of
 * the plan is still unanswered: then the title may name a part that was left out, and the closer says what shipped. */
function closeSubject(view, flags) {
  if (isAsideFiled(view)) throw fail('plan-set-aside', filled(WORDS.closeAside, { id: view.id })); // nor did one they set aside
  if (!view.ready) throw fail('plan-not-ready', `${view.id}: ${WORDS.closeDraft}`); // a plan never READY shipped nothing
  const said = typeof flags.subject === 'string' ? oneSpaced(flags.subject.split('\n')[0]) : ''; // one line, plain spaces
  const open = questionsIn(view, [ASKED.waiting]).map((q) => q.q); // any other unanswered one held the close (answeredOrRefused)
  if (!said && open.length) throw fail('plan-close-subject', `${view.id}: ${open.join(', ')}: ${shortOf('plan-close-subject')}`);
  return said ? { subject: said } : {};
}
/** Done as plan `view`'s method asks, or refused with what is owed: what holds its edits holds its close, each cause with what lifts it
 * (core/gate toldCauses); each command it must see green ran green on the tree it ships (steps/check); each review step it names passed on
 * that tree. `gives`: one no commit holds gives way to this close, and stands where this one is refused.
 * -> { browser: its proof's codes, tree: the one it ships } */
async function doneOrRefused(io, view, { gives }) {
  const { id } = view;
  store.bookConfig(io); // a policy that does not read is refused by its name: no method and no zone is known
  const standing = gives ? `; ${filled(WORDS.closeStands, { commit: recordCommit(id) })}` : '';
  const refused = (code, why) => fail(code, `${id}: ${why}${standing}`);
  const held = toldCauses(view);
  if (held.length) throw fail(held[0].code, filled(WORDS.closeHeldBy, { id, why: held.map(causeText).join(' ; ') }));
  const { owed, said, codes: browser, moved } = await proofOwed(io, view);
  if (owed.length) throw refused('close-unproven', `${said}${moved}`);
  const proof = await proofTree(io, view);
  const unreviewed = reviewsOwed(view, proof.tree);
  if (unreviewed.length) throw refused('close-unreviewed', `${unreviewed.join(' ; ')}${movedSince(io, id, proof)}`);
  return { browser, tree: proof.tree };
}

async function close({ rest, flags = {} }, io) {
  if (!rest[0]) throw fail('plan-args', WORDS.usage.close);
  // one no commit holds gives way to this one; one held, or with a READY plan beside it since: nothing changes, its commit waits
  const { view, waits, gives } = await closingPlan(io, rest[0]);
  if (isClosedFiled(view) && !gives) return { out: { id: view.id, code: 'plan-close-done', waits }, code: 'plan-close-done', n: {} };
  const { rides, tree } = await workNow(io, view);
  if (view.ready) answeredOrRefused(view);
  const subject = closeSubject(view, flags);
  await closedToTheAi(io, view.id, 'plan-close-theirs');
  const shipped = await shippedHere(io, view);
  const work = { title: view.title, issues: issuesOf(view), rides, ...subject }; // not committed yet: its commit comes first
  if (rides.length) throw fail('plan-close-uncommitted', `${view.id}: ${shortOf('plan-close-uncommitted')}: ${workCommit(work)}`);
  const proven = await doneOrRefused(io, view, { gives });
  // its findings: each kept as a record, each opened issue checked, none left open, each test kept red tied to one issued (steps/finding)
  await closeFindings(io, view);
  return recorded(io, { view, gives, tree, subject, shipped, proven, by: await closerOf(io, view) });
}
/** What a close that nothing refuses leaves: its record in the plan's file, in place of one that gives way to it (`gives`), and its answer.
 * */
async function recorded(io, { view, gives, tree, subject, shipped: { closed, line, start }, proven, by }) {
  const n = { commits: line.length, own: closed.own.length, unsure: closed.unsure?.length ?? 0 };
  // nothing of its own committed yet: nothing is written, so a later close works and an earlier one stands
  if (!closed.own.length && !closed.unsure) return { out: { id: view.id, code: 'plan-close-empty', start }, code: 'plan-close-empty', n };
  if (gives) store.dropLine(io, view.id, view.closed.line);
  store.put(io, view.id, { t: 'closed', ...closed, by, ...subject });
  keepClosed(io, view.id, tree);
  closedCounted(io, view, { closed, line, ...proven });
  const open = openLines(await openItems(io, store.readWeb(io)), [view.id]); // closing it clears no open item of it
  const outOfGit = !(await io.git.unignored([planFile(view.id)])).length;
  const out = { id: view.id, code: 'plan-closed', ...closed, start, ...subject, title: view.title, issues: issuesOf(view), open, outOfGit };
  return { out, code: out.code, n, ...(closed.unsure && { codes: { 'plan-close-merged': 1 } }) };
}
/** The flow row of a close: what the run spent (tokens, a cost at list price), the lines its own commits changed, and that it is done (its
 * method's proof and review held), its review runs (passes, findings, cost), with the method it ran and each review step it did not run, by
 * why; an end-to-end plan's own numbers. */
function closedCounted(io, view, { closed, line, browser, tree }) {
  const lines = linesFlow(line.filter((c) => closed.own.some((own) => own.sha === c.sha)));
  const e2e = e2eFlow(view, { tree, tests: closed.tests.length, flakes: flakesSeen(io, view) });
  flowRow(io, view.id, { name: 'closed', n: { ...closedFlow(view, io.clock.now()), ...lines, ...spentOf(io, view.id, PHASES), done: 1,
    ...reviewsFlow(view), ...spentOf(io, view.id, ['review'], 'review_'), ...e2e.n }, codes: { ...methodCodes(view), ...skipCodes(view),
    ...browser, ...e2e.codes } });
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
