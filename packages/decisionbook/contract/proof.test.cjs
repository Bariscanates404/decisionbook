// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// Verified done (ADR I-41): where a plan's method asks it, a check command's end (green or red) is kept with the tree it ran on; another
// spelling and a run in the background count nothing; Stop blocks once per tree while a command is not green on the work as it is;
// close refuses until each ran green on the tree it ships, and the commit of the same bytes keeps that proof.
const test = require('node:test');
const assert = require('node:assert/strict');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, writeConfig, starting, closeAnswer, committedAs, logFile } = require('./world.cjs');

const FILE = 'src/report/export.js';
const METHOD = '.deci' + 'sionbook/methods/proven.json';
const PROVEN = `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'proven', title: 'Proven', extends: 'standard',
  done: { proof: 'checks', also: ['npm run lint'] } })}\n`;
const ended = (io, command, green = true, more = {}) => handlers.check({ hook_event_name: green ? 'PostToolUse' : 'PostToolUseFailure',
  session_id: 's1', tool_name: 'Bash', tool_input: { command, ...more } }, io);
const turnEnds = (io) => handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);

test('a test file another open plan plans is not this plan\'s work: its close asks no commit of it', async () => {
  const io = bookWorld({ files: { 'src/cart/discount.js': 'a\n', 'src/payments/limit.js': 'a\n' } });
  writeConfig(io, { protect: ['src/**'] });
  const cart = (await readyOne(io, { plans: ['src/cart/**'], title: 'Cart discount code' })).id;
  await readyOne(io, { plans: ['src/payments/**', 'test/payments.test.js'], title: 'Fraud limit' }); // open beside it, whatever its stage
  // seen live: the cart plan's work is committed; the fraud plan's new test lies untracked beside it
  io.fs.writeAtomic('test/payments.test.js', 'x\n');
  Object.assign(io.state, { changed: ['test/payments.test.js'], untracked: ['test/payments.test.js'] });
  assert.notEqual((await closeAnswer(io, cart))?.[0], 'plan-close-uncommitted', 'the other plan\'s file is not asked of this close');
  // a test no open plan plans is still the work of the plan that closes, as before
  io.fs.writeAtomic('test/cart.test.js', 'x\n');
  Object.assign(io.state, { changed: ['test/cart.test.js'], untracked: ['test/cart.test.js'] });
  assert.match((await closeAnswer(io, cart))?.[1] ?? '', /git add test\/cart\.test\.js, then git commit -m 'Cart discount code'/u);
});

test('[I-41] done is proven on the tree it ships: each command green there, kept as it ended; Stop says so once a tree', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/proven.json': PROVEN } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'proven' } });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  io.fs.writeAtomic(FILE, 'b\n');
  io.state.changed = [FILE];
  const first = await turnEnds(io);
  assert.deepEqual([first.verdict, first.code], ['deny', 'stop-unproven']);
  assert.match(first.reason, /npm test -- export, npm run lint/u, 'the commands, word for word');
  assert.notEqual((await turnEnds(io)).code, 'stop-unproven', 'once for the tree as it is');
  assert.equal((await ended(io, 'npm test')).code, 'check-other', 'another spelling is another command');
  assert.equal((await ended(io, 'npm test -- export', true, { run_in_background: true })).code, 'check-other', 'no exit here');
  assert.equal((await ended(io, 'npm  test --   export', false)).code, 'check-red');
  assert.equal((await closeAnswer(io, id))?.[0], 'plan-close-uncommitted');
  await ended(io, 'npm test -- export');
  await ended(io, 'npm run lint');
  io.fs.writeAtomic(FILE, 'c\n'); // an edit after the runs: they prove the tree before it, not this one
  io.state.changed = [];
  io.state.commits = [{ sha: 'c1', subject: 'Report export is slow', body: '', files: [FILE], after: 'h0' }];
  const refused = await closeAnswer(io, id);
  assert.equal(refused[0], 'close-unproven');
  assert.match(refused[1], /npm test -- export ; npm run lint/u);
  await ended(io, 'npm test -- export');
  await ended(io, 'npm run lint');
  assert.equal(await closeAnswer(io, id), null, 'green on the tree it ships: closed');
});

test('[I-41] work after a close no commit holds is proven as any other: its checks are kept, and the next close waits on them', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', [METHOD]: PROVEN } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'proven' } });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  const green = async () => [(await ended(io, 'npm test -- export')).code, (await ended(io, 'npm run lint')).code];
  committedAs(io, 'c1', 'b\n');
  await green();
  assert.equal(await closeAnswer(io, id), null);
  io.state.changed = [FILE, logFile(id)]; // the record is in no commit yet, and the person asks for one more change
  io.fs.writeAtomic(FILE, 'c\n');
  assert.equal((await turnEnds(io)).code, 'stop-unproven', 'the turn ends on work no check saw');
  io.state.changed = [logFile(id)];
  committedAs(io, 'c2', 'c\n');
  assert.equal((await closeAnswer(io, id))?.[0], 'close-unproven', 'the first close\'s checks saw the tree before it');
  assert.deepEqual(await green(), ['check-green', 'check-green']);
  assert.equal(await closeAnswer(io, id), null);
});

test('a session that changed nothing is not held for the checks a READY plan owes; the session that did the work is', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', [METHOD]: PROVEN } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'proven' } });
  await handlers.start(starting('s1'), io);
  await readyOne(io, { plans: ['src/report/**'] });
  io.fs.writeAtomic(FILE, 'b\n');
  io.state.changed = [FILE];
  await handlers.start(starting('s2'), io); // seen live: a later session asked about analytics, and edited nothing
  const quiet = await handlers.stop({ hook_event_name: 'Stop', session_id: 's2' }, io);
  assert.deepEqual([quiet.code === 'stop-unproven', (await turnEnds(io)).code], [false, 'stop-unproven']);
});

test('a turn\'s end says the unclosed plan where no path is protected or the policy is torn', async () => {
  for (const [policy, after] of [['{}', 'gate-off'], ['{ torn', 'policy-unreadable']]) {
    const io = bookWorld({ files: { [FILE]: 'a\n' } });
    await readyOne(io, { plans: ['src/report/**'] });
    io.fs.writeAtomic(FILE, 'b\n');
    io.state.changed = [FILE];
    io.fs.writeAtomic('.decisionbook/config.json', policy);
    assert.deepEqual([(await turnEnds(io)).code, (await turnEnds(io)).code], ['stop-unclosed', after], `${policy}: said once`);
  }
});

/** A plan of the `proven` method, its work committed, and `greens`: both its commands run green on the work as it stands (`proven`: now). */
async function provenWork(files = {}, proven = true) {
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/proven.json': PROVEN, ...files } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'proven' } });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  const greens = async () => { await ended(io, 'npm test -- export'); await ended(io, 'npm run lint'); };
  if (proven) await greens();
  return { io, id, greens };
}
const newFiles = (io, keys) => Object.assign(io.state, { changed: keys, untracked: keys }); // as git's status names files it does not track

test('[I-41] a new file that is not the plan\'s work moves no proof (a stray file, the screenshot); the work does, named', async () => {
  const { io, id } = await provenWork();
  const strays = ['.DS_Store', 'coverage/lcov.info', 'notes.md', 'shots/returns-footer-proof.png'];
  strays.forEach((stray) => io.fs.writeAtomic(stray, 'x\n'));
  newFiles(io, strays);
  assert.notEqual((await turnEnds(io)).code, 'stop-unproven', 'the turn\'s end is not held');
  io.fs.remove(strays.at(-1)); // the browser-proof skill's clean-up
  newFiles(io, strays.slice(0, -1));
  assert.notEqual((await turnEnds(io)).code, 'stop-unproven');
  io.fs.writeAtomic('test/report/export.test.js', 't\n'); // a new test is the plan's work: the runs before it prove the work without it
  newFiles(io, [...strays.slice(0, -1), 'test/report/export.test.js']);
  assert.equal((await turnEnds(io)).code, 'stop-unproven');
  io.fs.remove('test/report/export.test.js');
  newFiles(io, strays.slice(0, -1));
  committedAs(io, 'c2', 'c\n'); // an edit of the work after the runs
  const refused = await closeAnswer(io, id);
  assert.equal(refused[0], 'close-unproven');
  assert.match(refused[1], /npm test -- export ; npm run lint ; the work changed after the last run kept for it: src\/report\/export\.js$/u, 'which file moved it');
});

test('[I-41] a changed entry that is a folder is never read as a file: a nested repository, a submodule the work bumps', async () => {
  const { io, id, greens } = await provenWork({ '.worktrees/feature-x/x.txt': 'x\n', 'vendor/lib/x.txt': 'x\n' });
  newFiles(io, ['.worktrees/feature-x']); // git names the folder of a nested repository, never its files
  assert.equal((await turnEnds(io)).verdict, 'allow', 'the turn\'s end forms its verdict');
  assert.equal((await verbs.review(io, { rest: [id] })).out.id, id, 'the review verb answers');
  io.state.commits = [...io.state.commits, { sha: 'c2', subject: 'bump vendor/lib', body: '', files: ['vendor/lib'], after: 'h0' }];
  for (const commit of ['aaa111', 'bbb222']) { // the submodule's commit, as git's index holds it, is what the tree takes of it
    io.state.gitlinks = { 'vendor/lib': commit };
    const moved = await closeAnswer(io, id);
    assert.deepEqual([moved[0], /the work changed after the last run kept for it: vendor\/lib$/u.test(moved[1])], ['close-unproven', true], commit);
    await greens();
  }
  assert.equal(await closeAnswer(io, id), null, 'green on the tree it ships, the submodule at its commit: closed');
});

test('[I-41] a check the host moved to the background before its end has no exit here: nothing is kept, close waits', async () => {
  const { io, id } = await provenWork({}, false);
  // the host's own time limit or the person's key (the result names the task), or the person stopped it: no exit
  for (const unended of [{ backgroundTaskId: 'bash_7', backgroundedByUser: false }, { backgroundTaskId: 'bash_7', backgroundedByUser: true }, { interrupted: true }]) {
    const moved = await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash',
      tool_input: { command: 'npm test -- export', timeout: 120000 }, tool_response: { stdout: '', stderr: '', interrupted: false, ...unended } }, io);
    assert.equal(moved.code, 'check-other', JSON.stringify(unended));
  }
  await ended(io, 'npm run lint');
  assert.match((await closeAnswer(io, id))[1], /^close-unproven: [^:]+: npm test -- export$/u, 'the command that never ended here is still owed');
  assert.equal((await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' },
    tool_response: { stdout: 'ok', stderr: '', interrupted: false } }, io)).code, 'check-green', 'a result with no background task is its end');
  assert.equal(await closeAnswer(io, id), null);
});
