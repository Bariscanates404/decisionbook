// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The issue of a reproduced product finding, from its record alone: `bug issue <id>` builds the title and body (core/bugissue), each
// evidence file linked at the commit that holds it, judges the body by the format judge, keeps it in the page's folder and prints the
// exact commands that would open it; it opens nothing, pushes nothing and commits nothing. `bug check <id>` reads the issue back as the
// host holds it (the JSON of `gh issue view <n> --json number,title,body,labels`) and judges it (core/issuecheck); where it fails, the
// person's own typed words in this chat may waive it for an issue they changed by hand; a pass or a waiver marks the finding issued.
const { errors: { fail }, text: { lines: { filled } }, hash: { sha256 } } = require('@atlasbound/kit');
const { PAGE, evidenceFolder } = require('../contracts/bug.cjs');
const { bound } = require('../contracts/shapes.cjs');
const { WORDS } = require('../contracts/codes.cjs');
const ISSUE = require('../contracts/issue.json');
const { originOf } = require('../core/link.cjs');
const { issueOf, issueFormatProblems } = require('../core/bugissue.cjs');
const { issueSkillLoaded, issueLinks, issueCheckProblems, issueWaived } = require('../core/issuecheck.cjs');
const { findingGround, findingAgain, findingHeld } = require('./bug.cjs');
const { skillsLoaded } = require('./skill.cjs');
const { promptsOf, sessionRows } = require('./here.cjs');
const { rows: { session: ROW } } = require('../contracts/home.json');
const { isAfter } = require('../base/time.cjs');
const { pageStore } = require('./report.cjs');

const W = WORDS.bug.issue;

// why commit `commit` does not show `path` as finding `bug` keeps it (`folder`: its evidence folder), asked of git itself: it holds no
// such file (one the repository ignores never reaches a commit), another file than the one kept, or no remote branch holds it; else null
async function unheldWhy(io, { commit, path }, bug, folder) {
  const at = await io.git.fileAt(commit, path);
  const kept = bug.evidence.find((one) => `${folder}/${one.file}` === path);
  if (!at.bytes) return filled(W.notHeld, { path, commit: commit.slice(0, 7) });
  if (kept && sha256(at.bytes) !== kept.sha256) return filled(W.heldOther, { path, commit: commit.slice(0, 7) });
  return (await io.git.onRemote(commit)) ? null : filled(WORDS.bug.check.unpushed, { commit: commit.slice(0, 7) });
}

/** What an issue of finding `id` rests on, each refused with why: the finding's ground, an origin on GitHub (github.com, or the host
 * the person's gh is set for) or GitLab, its evidence and plan committed, each kept file in that commit as kept.
 * -> { plan, bug, origin, held } */
async function issueGround(io, id) {
  const { plan, bug } = findingGround(io, id);
  const url = await io.git.origin();
  const { host, served } = await io.tracker.host();
  const origin = originOf(url, served);
  if (!origin) throw fail('evidence-host', filled(W.host, { origin: url ?? W.noOrigin, id, host: host ?? W.itsHost }));
  const held = await findingHeld(io, plan, id);
  if (held.dirty || !held.commit) throw fail('evidence-uncommitted', filled(W.commitFirst, { id, keys: held.keys.join(' ') }));
  const folder = evidenceFolder(plan, id);
  for (const { file } of bug.evidence) {
    const at = await io.git.fileAt(held.commit, `${folder}/${file}`);
    if (!at.bytes) throw fail('evidence-uncommitted', filled(W.notHeld, { path: `${folder}/${file}`, commit: held.commit.slice(0, 7) }));
  }
  return { plan, bug, origin, held };
}

/** `bug issue <id>`: the issue body of a reproduced product finding, judged, kept, with the commands that would open it. */
async function bugIssue({ rest: [id, ...more] }, io) {
  if (!id || more.length) throw fail('plan-args', W.usage);
  const { plan, bug, origin, held } = await issueGround(io, id);
  const built = issueOf(bug, { origin, commit: held.commit, folder: evidenceFolder(plan, id), plan });
  const unfit = issueFormatProblems(built);
  if (unfit.length) throw fail('issue-refused', filled(W.unfit, { id, why: unfit.join('; ') }));
  const file = `${PAGE}/${id}.md`;
  pageStore(io);
  io.fs.writeAtomic(file, built.body);
  const branch = await io.git.branch();
  const commands = [...(held.pushed ? [] : [filled(W.push, { branch: branch ?? 'HEAD' })]),
    filled(W.create, { title: `'${built.title.replace(/'/gu, "'\\''")}'`, file, label: ISSUE.label })]; // one shell word
  return { out: { bug: id, plan, file, ...built, commands, skill: issueSkillLoaded(skillsLoaded(io, io.session)) }, code: 'issue-built' };
}

/** The issue `json` holds (gh issue view's JSON): its number, title, body and labels; anything else is refused by its usage. */
function issueRead(json) {
  const issue = json === undefined ? null : bound.json(json, 'plan-args');
  if (!issue || typeof issue !== 'object' || !Number.isInteger(issue.number)) throw fail('plan-args', W.checkUsage);
  return issue;
}

/** Whether the person's own words in this chat waive the check of issue `number`: each sentence of the prompts they typed since
 * `opened` (when that issue opened: an earlier word names no issue that existed), judged one by one (a subagent types none here; the
 * gate that runs inside one hands `subagent`). */
const issueWaiverOf = (io, number, opened) => issueWaived({ number, subagent: false,
  said: (promptsOf(io) ?? []).filter((row) => isAfter(row.at, opened))
    .flatMap((row) => row.said.map(([words]) => ({ by: 'person', text: words }))) });

// when issue `number` opened from finding `bug`'s built body: as this session's shell hook kept it (steps/check), else as the record
// names it (its line's time); no such issue opened here: refused, whatever the JSON says
function openedAt(io, bug, number) {
  const kept = sessionRows(io, io.session).find((row) => row.t === ROW.issue && row.bug === bug.id && row.number === number)?.at;
  const named = bug.outcome.issue === `#${number}` ? bug.at : null;
  if (!kept && !named) throw fail('issue-refused', filled(W.notOpened, { id: bug.id, number }));
  return kept ?? named;
}
// git's word on each evidence link of `issue`'s body, asked once per link: (link) => why it does not show the file as kept, or null
async function linkedBy(io, issue, bug, plan) {
  const folder = evidenceFolder(plan, bug.id);
  const whys = new Map();
  for (const one of issueLinks(issue, folder)) whys.set(`${one.commit}:${one.path}`, await unheldWhy(io, one, bug, folder));
  return (one) => whys.get(`${one.commit}:${one.path}`) ?? null;
}

// an issue that does not hold: its finding, where it was issued, is open again with its issue named
function issueUnfit(io, { plan, bug, issue, problems, why }) {
  if (bug.outcome.state === 'issued') findingAgain(io, plan, { ...bug, outcome: { state: 'open', issue: `#${issue.number}` } });
  return { out: { bug: bug.id, issue: issue.number, problems, why }, code: 'issue-unfit' };
}

/** `bug check <id> <issue JSON>`: the issue as the host holds it, judged against its finding; a pass, or the person's own waiver of an
 * issue they changed by hand, marks the finding issued. It stands on the finding's ground (a product finding, reproduced, its evidence
 * as kept) and on an issue that opened from this finding's built body (the record names it, or this session's shell hook kept it):
 * any other number is refused before a problem or a waiver is read. */
async function bugCheck({ rest: [id, json, ...more] }, io) {
  if (!id || more.length) throw fail('plan-args', W.checkUsage);
  const issue = issueRead(json);
  const { plan, bug } = findingGround(io, id);
  const opened = openedAt(io, bug, issue.number);
  const problems = issueCheckProblems(issue, bug, { folder: evidenceFolder(plan, id), linked: await linkedBy(io, issue, bug, plan) });
  const waiver = problems.length ? issueWaiverOf(io, issue.number, opened) : null;
  if (problems.length && !waiver.waived) return issueUnfit(io, { plan, bug, issue, problems, why: waiver.why });
  const outcome = { state: 'issued', issue: `#${issue.number}`, ...(waiver && { waived: waiver.words }) };
  findingAgain(io, plan, { ...bug, outcome });
  return { out: { bug: id, issue: issue.number, problems, waived: waiver?.words ?? null }, code: waiver ? 'issue-waived' : 'issue-holds' };
}

module.exports = { bugIssue, bugCheck };
