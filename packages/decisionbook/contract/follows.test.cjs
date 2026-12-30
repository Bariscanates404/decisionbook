// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A plan follows its work: opened on one branch, it is the plan of the branch the work is committed on, from the first edit to the close.
// The shape is the one a coding AI makes by itself: a plan on main, a branch made just before the first commit. Real git, every ending by hand.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const path = require('node:path');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { begin, added, recordsFor, readOf, logFile, planRecords, ruling, turnStops, starting, textOf, bookWorld, readyOne, committedAs, editEvent, writeConfig,
  READING, wire } = require('./world.cjs');
const { realRepo, writePlan } = require('./repo.cjs');

const FILE = 'src/report/export.js';
/** A repository with a protected src/, its session s1 begun on main and a plan of src/report/** made READY there by the verbs, as a session makes it: its
 * record in no commit. `edit(file)`: what the gate says of an edit; `work(text)`: a planned file written; `told()`: a session's start here. */
async function plannedOnMain(before = () => null) {
  const repo = realRepo();
  nodeFs.writeFileSync(path.join(repo.root, '.decisionbook/config.json'), JSON.stringify({ protect: ['src/**'], method: { default: 'standard' } }));
  repo.commit(FILE, 'export const a = 1;\n', 'start');
  before(repo);
  await handlers.start(starting('s1'), repo.io);
  const { io } = repo;
  const id = await begin(io); // by the person at their terminal; the session s1 builds from it
  const at = (file) => path.join(repo.root, file);
  await handlers.recall({ ...readOf('', 's0'), tool_input: { file_path: at(FILE) } }, io);
  await added(io, id, recordsFor('normal', ['src/report/**']));
  io.session = 's1';
  const edit = async (file = FILE) => ruling(await handlers.preEdit({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Edit', tool_input: { file_path: at(file) } }, io));
  const work = (text = 'export const a = 2;\n', file = FILE) => nodeFs.writeFileSync(at(file), text);
  const waiting = async () => (({ here, pulled }) => ({ here: here.map((r) => [r.id, r.waits]), pulled: pulled.map((r) => [r.id, r.branch]) }))((await verbs.inbox(io, {})).out);
  const told = async () => textOf(await handlers.session(starting('s9'), io));
  const close = () => verbs.close(io, { rest: [id] }).then((res) => [res.out.code, res.out.own?.map((c) => c.sha)], (err) => [err.code, err.message]);
  return { ...repo, io, id, edit, work, waiting, told, close, record: logFile(id) };
}
const commitNow = ({ git }, ...files) => {
  git('add', '--', ...files);
  git('commit', '-q', '-m', 'Stream the export');
  return git('rev-parse', 'HEAD');
};

test('[I-1] a plan opened on main, its work committed on a branch made for it: no alarm, no second plan, and it closes there', async () => {
  const repo = await plannedOnMain();
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope'], 'READY on main');
  repo.work();
  repo.git('switch', '-q', '-c', 'feat/export');
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope'], 'the branch made for the work: the same plan');
  assert.deepEqual([(await turnStops(repo.io)).code, (await turnStops(repo.io)).code], ['stop-unclosed', 'stop-clean'], 'the turn\'s end names the plan, once');
  const work = commitNow(repo, FILE, repo.record);
  assert.deepEqual(ruling(await turnStops(repo.io)), ['allow', 'stop-clean'], 'a committed file its plan covers is recorded: no alarm');
  assert.ok((await repo.told()).includes(`Plan ${repo.id} READY on feat/export`), 'a later session on the branch builds from it');
  repo.git('switch', '-q', 'main');
  assert.deepEqual(await repo.waiting(), { here: [], pulled: [] }, 'main holds no plan: the branch carries it');
  repo.git('switch', '-q', 'feat/export');
  assert.deepEqual(await repo.close(), ['plan-closed', [work]]);
  assert.deepEqual([(await repo.waiting()).here, ruling(await turnStops(repo.io))], [[[repo.id, 'ready']], ['allow', 'stop-clean']], 'its record waits for its commit');
  commitNow(repo, repo.record);
  assert.deepEqual([await repo.waiting(), ruling(await turnStops(repo.io))], [{ here: [], pulled: [] }, ['allow', 'stop-clean']], 'closed and committed: nothing waits, nothing is owed');
  assert.equal(planRecords(repo.io, repo.id)[0].branch, 'main', 'the record says where it was opened, as it was written');
});

test('the record committed apart, or not at all, changes nothing; main keeps no plan the branch carries', async () => {
  const apart = await plannedOnMain();
  apart.work();
  apart.git('switch', '-q', '-c', 'feat/export');
  const work = commitNow(apart, FILE);
  assert.deepEqual(await apart.close(), ['plan-closed', [work]], 'the record in no commit');
  const kept = await plannedOnMain();
  commitNow(kept, kept.record); // the record alone, on main, before any work
  kept.git('switch', '-q', '-c', 'feat/export');
  assert.deepEqual(await kept.edit(), ['allow', 'gate-in-scope'], 'main holds the record and no work of the plan');
  kept.work();
  const own = commitNow(kept, FILE);
  await added(kept.io, kept.id, { t: 'note', text: 'streamed' });
  commitNow(kept, kept.record);
  kept.git('switch', '-q', 'main');
  assert.deepEqual([(await kept.waiting()).here, await kept.edit()], [[], ['deny', 'plan-none']], 'main\'s older record is no open plan of main');
  assert.ok((await verbs.show(kept.io, { rest: [kept.id] })).text.startsWith(`${kept.id} ready on feat/export: `), 'show places it where the gate does');
  assert.deepEqual(await kept.close(), ['plan-close-off-branch', `plan-close-off-branch: ${kept.id}: close it on feat/export, the branch that carries its work (gone, and merged nowhere yet? git branch feat/export `
    + '<its last commit, in git reflog>); HEAD: main. Where that branch is gone and its work was merged, rebased or squashed into another, it closes there'], 'and its close is sent to the branch that carries it');
  kept.git('switch', '-q', 'feat/export');
  assert.deepEqual(await kept.close(), ['plan-closed', [own]]);
});

test('main moved on by a teammate before the branch was made: the plan\'s work is the branch\'s own, never the teammate\'s', async () => {
  const repo = await plannedOnMain();
  nodeFs.writeFileSync(path.join(repo.root, 'src/report/format.js'), 'export const f = 1;\n');
  repo.git('add', '--', 'src/report/format.js');
  repo.git('-c', 'user.name=Mate', '-c', 'user.email=mate@x', 'commit', '-q', '-m', 'format the dates', '--author', 'Mate <mate@x>');
  repo.git('switch', '-q', '-c', 'feat/export');
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope'], 'a teammate\'s commit on a planned file is not the plan\'s work');
  repo.work();
  const work = commitNow(repo, FILE, repo.record);
  assert.deepEqual(await repo.close(), ['plan-closed', [work]]);
});

test('main brought forward to the branch: the plan closes on main while the branch still stands', async () => {
  const repo = await plannedOnMain();
  repo.work();
  repo.git('switch', '-q', '-c', 'feat/export');
  const work = commitNow(repo, FILE);
  commitNow(repo, repo.record);
  repo.git('switch', '-q', 'main');
  repo.git('merge', '-q', '--ff-only', 'feat/export');
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope']);
  assert.deepEqual(await repo.close(), ['plan-closed', [work]]);
});

test('the branch squashed into main unclosed: the plan is main\'s again and closes there with the squash', async () => {
  const repo = await plannedOnMain();
  repo.work();
  repo.git('switch', '-q', '-c', 'feat/export');
  commitNow(repo, FILE, repo.record);
  repo.git('switch', '-q', 'main');
  repo.git('merge', '-q', '--squash', 'feat/export');
  repo.git('commit', '-q', '-m', 'Stream the export (#7)');
  const squash = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', '-c', 'feat/next');
  assert.deepEqual((await repo.waiting()).here, [], 'a branch cut from main later is other work: main holds the plan\'s');
  repo.git('switch', '-q', 'main');
  assert.deepEqual(await repo.close(), ['plan-closed', [squash]]);
});

/** `repo`'s branch `b` rebased onto a main that moved on (its record stays in the tree, in no commit). */
function rebasedOn(repo, b) {
  repo.git('stash', '-u', '-q');
  repo.git('switch', '-q', 'main');
  repo.commit('other.txt', 'x\n', 'main moves on');
  repo.git('switch', '-q', b);
  repo.git('rebase', '-q', 'main');
  repo.git('stash', 'pop', '-q');
}
test('a branch with an earlier commit of its own, its plan opened there, then rebased onto main: it closes with its work alone', async () => {
  const repo = await plannedOnMain((made) => {
    made.git('switch', '-q', '-c', 'feat/export');
    made.commit('src/report/format.js', 'export const f = 1;\n', 'earlier on this branch'); // a planned file, before the plan
  });
  repo.work();
  commitNow(repo, FILE);
  rebasedOn(repo, 'feat/export');
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope']);
  assert.deepEqual(await repo.close(), ['plan-closed', [repo.git('rev-parse', 'HEAD')]], 'never the earlier commit the rebase wrote again');
  assert.equal(planRecords(repo.io, repo.id).at(-1).unsure, undefined);
});

test('the commit a plan began at written again under its branch, or not in the clone at all: it closes where it was worked on', async () => {
  const repo = await plannedOnMain((made) => made.commit('x.txt', '1\n', 'the start'));
  repo.git('switch', '-q', '-c', 'feat/export');
  repo.work();
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope'], 'the plan followed its work here');
  const start = repo.git('rev-parse', 'main');
  commitNow(repo, FILE, repo.record);
  repo.git('switch', '-q', 'main');
  repo.git('commit', '-q', '--amend', '-m', 'the start, in other words');
  repo.git('switch', '-q', 'feat/export');
  repo.git('rebase', '-q', '--onto', 'main', start);
  assert.deepEqual([await repo.edit(), await repo.close()], [['allow', 'gate-in-scope'], ['plan-closed', [repo.git('rev-parse', 'HEAD')]]]);
  const lost = await plannedOnMain();
  lost.work();
  commitNow(lost, FILE);
  lost.commit('src/report/format.js', 'export const f = 1;\n', 'format the dates');
  lost.git('add', '--', lost.record);
  lost.git('commit', '-q', '-m', 'the record');
  const { commits } = lost.io.git;
  lost.io.git.commits = async (base, how) => (base === null ? commits(base, how) : null); // the port's answer for a commit no object here holds
  lost.git('branch', 'older', 'HEAD~3');
  const { out, text } = await verbs.close(lost.io, { rest: [lost.id] });
  assert.deepEqual([out.code, out.own.map((c) => c.subject), out.unsure.map((c) => c.subject)], ['plan-closed', [], ['format the dates', 'Stream the export']]);
  assert.ok(text.includes('is not in this clone (git fetch --unshallow'), text);
});

test('squashed into main, its pushed copy or a next branch there: it closes on main and says what it could not tell', async () => {
  const squashed = async (after) => {
    const repo = await plannedOnMain((made) => made.git('switch', '-q', '-c', 'feat/export'));
    repo.work();
    commitNow(repo, FILE); // its record in no commit
    repo.git('update-ref', 'refs/remotes/origin/feat/export', 'feat/export');
    repo.git('switch', '-q', 'main');
    repo.git('merge', '-q', '--squash', 'feat/export');
    repo.git('commit', '-q', '-m', 'Stream the export (#7)');
    repo.git('branch', '-q', '-D', 'feat/export');
    after(repo);
    assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope'], 'main took the work: the plan is main\'s');
    const { out } = await verbs.close(repo.io, { rest: [repo.id] });
    return [out.own, out.unsure ?? []].map((list) => list.map((c) => c.subject));
  };
  assert.deepEqual(await squashed(() => null), [['Stream the export (#7)'], []]);
  assert.deepEqual(await squashed((repo) => repo.git('branch', 'feat/next')), [[], ['Stream the export (#7)']]);
});

test('why finds the plan of a line whose commit a rebase wrote again or a squash took in, and no plan of another line', async () => {
  const whyOf = async (repo, file = FILE) => (await verbs.why(repo.io, { rest: [file] })).out.commits.flatMap((c) => c.plans.map((p) => [p.id === repo.id, p.how]));
  const shipped = async (then) => {
    const repo = await plannedOnMain();
    repo.git('switch', '-q', '-c', 'feat/export');
    repo.work();
    commitNow(repo, FILE);
    await repo.close();
    commitNow(repo, repo.record);
    then(repo);
    return whyOf(repo);
  };
  const again = 'as a rebase or a squash wrote it again';
  assert.deepEqual(await shipped(() => null), [[true, undefined]]);
  assert.deepEqual(await shipped((repo) => { repo.git('switch', '-q', 'main'); repo.commit('other.txt', 'x\n', 'main moves on'); repo.git('switch', '-q', 'feat/export'); repo.git('rebase', '-q', 'main'); }), [[true, again]]);
  assert.deepEqual(await shipped((repo) => { repo.git('switch', '-q', 'main'); repo.git('merge', '-q', '--squash', 'feat/export'); repo.git('commit', '-q', '-m', 'squash (#1)'); }), [[true, again]]);
  assert.deepEqual(await shipped((repo) => { repo.work('export const a = 9;\n'); commitNow(repo, FILE); repo.git('commit', '-q', '--amend', '-m', 'something else'); }), [], 'near miss: a later commit on the file');
});

test('a branch renamed, or made from a detached HEAD, keeps its plan', async () => {
  const repo = await plannedOnMain();
  repo.git('branch', '-m', 'feat/export');
  assert.deepEqual(await repo.edit(), ['allow', 'gate-in-scope'], 'renamed: no branch main is left');
  repo.work();
  const work = commitNow(repo, FILE, repo.record);
  assert.deepEqual(await repo.close(), ['plan-closed', [work]]);
  const loose = realRepo();
  const head = loose.commit(FILE, 'export const a = 1;\n', 'start');
  writePlan(loose.root, { id: 'a-export', title: 'Report export', head, plan: 'src/report/**', day: 1, branch: null });
  loose.git('switch', '-q', '-c', 'feat/export');
  const own = loose.commit(FILE, 'export const a = 2;\n', 'stream the rows');
  assert.deepEqual((await verbs.close(loose.io, { rest: ['a-export'] })).out.own.map((c) => c.sha), [own]);
});

test('near misses: a branch that does not hold where the plan was opened, one whose origin holds the work, a teammate\'s plan', async () => {
  const older = await plannedOnMain();
  older.git('switch', '-q', '--orphan', 'pages');
  older.commit('index.html', '<p>', 'pages');
  assert.deepEqual([(await older.waiting()).here, (await older.close())[0]], [[], 'plan-close-off-branch'], 'another line of work');
  const held = await plannedOnMain();
  held.work();
  commitNow(held, FILE);
  held.git('switch', '-q', '-c', 'feat/other');
  assert.deepEqual([(await held.waiting()).here, (await held.close())[0]], [[], 'plan-close-off-branch'], 'main holds the work: it is main\'s plan');
  const theirs = realRepo();
  const head = theirs.commit(FILE, 'export const a = 1;\n', 'start');
  writePlan(theirs.root, { id: 'a-export', title: 'Report export', head, plan: 'src/report/**', day: 1, branch: 'main' });
  theirs.git('add', '--', logFile('a-export'));
  theirs.git('commit', '-q', '-m', 'a plan', '--author', 'Mate <mate@x>');
  theirs.git('switch', '-q', '-c', 'feat/mine');
  assert.deepEqual((await verbs.inbox(theirs.io, {})).out.here, [], 'a teammate\'s plan stays where they opened it');
  const earlier = realRepo(); // an earlier plan of this person's: its branch is gone, its record names no start
  earlier.commit(FILE, 'export const a = 1;\n', 'start');
  writePlan(earlier.root, { id: 'a-export', title: 'Report export', plan: 'src/report/**', day: 1, branch: 'old-work' });
  earlier.git('add', '--', logFile('a-export'));
  earlier.git('commit', '-q', '-m', 'a plan');
  assert.deepEqual((await verbs.inbox(earlier.io, {})).out.here, [], 'every commit ever made of its files is no work of it');
});

/** A plan of src/report/** closed on its work's commit, its record in no commit, in the fake world: { io, id, commit: the record's one command }. */
async function closedUnkept() {
  const io = bookWorld({ files: { [FILE]: 'a\n' }, method: 'standard' });
  writeConfig(io, { protect: ['src/**'] });
  const { id } = await readyOne(io);
  io.session = 's1';
  committedAs(io, 'c1', 'b\n', FILE);
  await verbs.close(io, { rest: [id] });
  io.state.changed = [logFile(id)];
  return { io, id, commit: `git add ${logFile(id)}, then git commit -m "DecisionBook: close ${id}" ${logFile(id)}` };
}

test('a close whose record no commit holds: the start and every message name that commit next, and a new plan is free', async () => {
  const { io, id, commit } = await closedUnkept();
  const next = `DecisionBook: plan ${id} is closed and no commit holds its record yet: the next step is that one commit. Give the person this, as printed: the work is `
    + `committed; the plan record is one more commit: ${commit}`;
  const start = textOf(await handlers.session(starting('s2'), io));
  assert.ok(start.startsWith(`${next}\nPlan ${id} is closed on feat/export: `) && !start.includes('No plan on this branch'), start);
  const said = await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'ok' }, io);
  assert.ok(said.context.split('\n').includes(next), said.context);
  const again = await verbs.create(io, { rest: [wire({ title: 'Round the totals', why: 'they differ', success: 'half-even', kind: 'feature', level: 'normal',
    records: [READING, { t: 'link', rel: 'plans', to: `file:${FILE}`, why: 'the export' }] })] });
  assert.equal(again.out.code, 'plan-created', 'the same files, planned anew');
  io.state.changed = [];
  assert.ok(!textOf(await handlers.session(starting('s3'), io)).includes('no commit holds its record'), 'near miss: a commit holds it');
});

test('a closed plan whose method moved before its record is committed: gate and close say to commit it, never ready', async () => {
  const { io, id, commit } = await closedUnkept();
  assert.deepEqual(ruling(await handlers.preEdit(editEvent(FILE), io)), ['allow', 'gate-in-scope'], 'near miss: nothing moved, the work goes on under it');
  writeConfig(io, { protect: ['src/**'], method: { default: 'critical' } });
  const held = await handlers.preEdit(editEvent(FILE), io);
  assert.deepEqual([ruling(held), held.reason.includes(commit), held.reason.includes('decisionbook ready')], [['deny', 'plan-method-moved'], true, false], held.reason);
  assert.equal((await verbs.ready(io, { rest: [id] })).out.code, 'plan-close-done', 'ready frees nothing here, so no text names it');
  writeConfig(io, { protect: ['src/**'], method: { default: 'gone' } }); // no such method here: a second close cannot be judged by it
  const refused = await verbs.close(io, { rest: [id] }).then(() => '', (err) => err.message);
  assert.ok(refused.startsWith('plan-method-moved') && refused.includes(commit) && !refused.includes('decisionbook ready'), refused);
});
