// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// THE reader and writer of finding records, in the one store: a finding is a bug record of the plan whose work found it, appended to
// that plan's own file (steps/store put), its evidence files beside the plan (contracts/bug evidenceFolder); every reader folds the
// plan's records again (core/bug bugsIn). `bug add` keeps a finding the moment it is found, `bug show` says what its evidence proves
// now, `bug list` names the findings of every plan or of one.
const { errors: { fail }, text: { lines: { filled } }, hash: { sha256 } } = require('@atlasbound/kit');
const { BUG, bugProblems, evidenceFolder } = require('../contracts/bug.cjs');
const { isClosedFiled } = require('../contracts/planstate.cjs');
const { bound, planFile } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const { orRefused } = require('../base/refusal.cjs');
const { bugIdOf, bugRecord, bugsIn, bugLine } = require('../core/bug.cjs');
const { bugProven, evidenceCounted } = require('../core/evidence.cjs');
const { keptCodes } = require('../core/bugcount.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { sessionRows } = require('./here.cjs');
const store = require('./store.cjs');

const W = WORDS.bug;

/** The findings of the plans `ids` (none named: every plan here), each { plan, bug }, and what of them does not read (steps/store
 * unreadPlans): a finding may be there. `plans`: them as read. */
function findingsOf(io, ids = store.planIds(io)) {
  const plans = store.plansRead(ids, (id) => ({ id, ...store.planRows(io, id) }));
  return { found: plans.views.flatMap(({ id, rows }) => bugsIn(rows).map((bug) => ({ plan: id, bug }))), plans,
    refused: store.unreadPlans(plans) };
}
/** What an issue opened with no label and no built body is held for: each finding with no issue (open, or set aside) that a plan not
 * closed here keeps, and each file or line that does not read and can be this work's (it may keep one). */
async function findingsWaiting(io) {
  const closed = store.readWeb(io).views.filter(isClosedFiled).map((v) => v.id);
  const { found, plans } = findingsOf(io, store.planIds(io).filter((id) => !closed.includes(id)));
  return [...(await store.unreadHere(io, plans)).filter((one) => one.ours).map((one) => one.why),
    ...found.filter(({ bug }) => ['open', 'blocked'].includes(bug.outcome.state)).map(({ bug }) => bug.id)];
}
/** Finding `id` and the plan that holds it; one no plan holds is refused: as unknown where every plan here reads, else naming each
 * file or line that does not read (it may be there: an error is never read as absent). */
function findingOf(io, id) {
  const { found, refused } = findingsOf(io);
  const one = found.find(({ bug }) => bug.id === id);
  if (one) return one;
  if (!refused.length) throw fail('bug-unknown', filled(W.unknown, { id }));
  throw fail('bug-unread', filled(W.unread, { id, plans: refused.map((one) => one.why).join('; ') }));
}
/** A finding record appended to plan `plan`'s file, judged first: a bug record whole (contracts/bug), an evidence record by its shape. */
function findingPut(io, plan, record) {
  const problems = record.t === 'bug' ? bugProblems(record) : bound.problems('evidence', record);
  if (problems.length) throw fail('bug-invalid', problems.join('; '));
  store.put(io, plan, record);
}
/** The bytes of each file finding `bug` of plan `plan` keeps, as its folder holds them now (null where none is; false where the disk
 * refuses to read it as kept: a link, a second hard link). */
const findingFiles = (io, plan, bug) => Object.fromEntries(bug.evidence.map(({ file }) => [file,
  orRefused(() => io.fs.readBytes(`${evidenceFolder(plan, bug.id)}/${file}`), () => false)]));

/** The sha256 of each screenshot a screen runner's run of `session` took that could not be read here (its row keeps the path it was
 * handed: steps/capture), as the disk holds the file now. */
const unreadShots = (io, session) => sessionRows(io, session).filter((row) => row.t === ROW.screen && row.unread)
  .map((row) => io.fs.readBytes(row.unread)).filter(Boolean).map((bytes) => sha256(bytes));
/** What finding `bug` of plan `plan` proves at an end, with its files as the disk holds them and the unread runs of `session` (none
 * named: the acting one's). */
const findingProven = (io, plan, bug, session = io.session) => bugProven(bug, findingFiles(io, plan, bug), false, unreadShots(io, session));

/** The finding an issue stands on, refused with why where it is none: a product finding, reproduced, its evidence on disk as kept. Its
 * issue's build and its check both rest on it: no check, and no waiver, makes an untried finding issued. -> { plan, bug } (`bug` with
 * the evidence that counts alone: a screenshot no screen runner's run took is no part of an issue). */
function findingGround(io, id) {
  const { plan, bug } = findingOf(io, id);
  if (!BUG.issued.includes(bug.class)) throw fail('issue-refused', filled(W.issue.notIssued, { id, class: bug.class }));
  const { problems } = findingProven(io, plan, bug);
  if (bug.verified?.result !== 'reproduced' || problems.length) {
    throw fail('issue-refused', filled(W.issue.unproven, { id, why: problems.join('; ') || W.issue.notTried }));
  }
  return { plan, bug: { ...bug, evidence: evidenceCounted(bug) } };
}
/** Where the evidence of finding `id` of plan `plan` stands in git: the newest commit that holds its folder and its plan's file, whether
 * either has changes no commit holds, whether a remote branch holds that commit. */
async function findingHeld(io, plan, id) {
  const keys = [evidenceFolder(plan, id), planFile(plan)];
  const dirty = (await io.git.statusZ()).some((row) => keys.some((key) => row.key === key || row.key.startsWith(`${key}/`)));
  const commit = await io.git.lastCommit(keys);
  return { keys, dirty, commit, pushed: Boolean(commit) && (await io.git.onRemote(commit)) };
}

/** `bug add <plan> <record>`: a finding of that plan's work kept as its bug record the moment it is found, open, on the commit and
 * branch it was found on. */
async function bugAdd({ rest: [plan, json, ...more] }, io) {
  if (!plan || json === undefined || more.length) throw fail('plan-args', W.usage.add);
  store.readPlan(io, plan); // a plan not here is refused by its one reader
  const given = bound.json(json, 'bug-invalid');
  if (!given || typeof given !== 'object' || Array.isArray(given)) throw fail('bug-invalid', W.notRecord);
  const ids = new Set(findingsOf(io).found.map(({ bug }) => bug.id));
  const id = bugIdOf(String(given.title ?? ''), io.clock.now(), (one) => ids.has(one));
  const bug = bugRecord(given, { id, found: { commit: await io.git.head(), branch: await io.git.branch() } });
  findingPut(io, plan, bug);
  return { out: { bug: id, title: bug.title, plan }, code: 'bug-added', codes: keptCodes(bug) };
}

/** `bug show <id>`: the finding as its plan holds it now and what its evidence proves (each file sound, on disk and unchanged; the rule
 * for its surface). */
async function bugShow({ rest: [id, ...more] }, io) {
  if (!id || more.length) throw fail('plan-args', W.usage.show);
  const { plan, bug } = findingOf(io, id);
  const { problems } = findingProven(io, plan, bug);
  const { refused } = findingsOf(io, [plan]);
  return { out: { plan, record: bug, folder: evidenceFolder(plan, id), problems, refused, unread: unreadShots(io, io.session) }, code: 'bug-shown' };
}

/** `bug list [<plan>]`: the findings of every plan here, or of one, in the order they were found, and what of them does not read. */
async function bugList({ rest: [plan, ...more] }, io) {
  if (more.length) throw fail('plan-args', W.usage.list);
  if (plan) store.readPlan(io, plan);
  const { found, refused } = findingsOf(io, plan ? [plan] : undefined);
  return { out: { found, refused }, code: 'bugs-listed' };
}

/** Finding `bug` of plan `plan` written again whole as its latest record. */
const findingAgain = (io, plan, bug) => findingPut(io, plan, bugLine(bug));

module.exports = { findingsOf, findingsWaiting, findingOf, findingPut, findingFiles, findingProven, unreadShots,
  findingGround, findingAgain, findingHeld, bugAdd, bugShow, bugList };
