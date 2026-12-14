// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A finding lives in its plan's own file: a bug record kept the moment it is found, its later states new lines (the latest wins), each
// evidence file beside the plan with its evidence record; a reproduced claim holds only with the files its surface asks, on disk as kept.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs } = require('@atlasbound/decisionbook');
const { bookWorld, begin, wire, planRecords, added, runnerCaptured } = require('./world.cjs');

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 7)]);
const LOG = 'GET /orders 200: the total field holds 10 where the two items cost 5 and 7\n';
const FINDING = { title: 'The cart total shows 10 where the items add up to 12', class: 'product-bug', found_by: 'live-run',
  surface: 'screen', steps: [{ text: 'Put two items in the cart' }, { text: 'Open the checkout', evidence: ['total.png'] }],
  expected: 'The total says 12', actual: 'The total says 10' };
const bugRefusal = (promise) => promise.then(() => null, (err) => err.code);

/** A world with a plan and one finding of it, the files of `files` in the work tree. -> { io, plan, bug } */
async function bugWorld(files = {}, finding = FINDING) {
  const io = bookWorld({ files, tracked: ['fixtures/known.png'] });
  const plan = await begin(io);
  const bug = (await verbs.bugAdd(io, { rest: [plan, wire(finding)] })).out.bug;
  return { io, plan, bug };
}
const keptAs = (io, bug, file, kind, step) => verbs.bugEvidence(io, { rest: [bug], flags: { file, kind, ...(step && { step }) } });
const bugTriedAs = (io, bug, result, why) => verbs.bugVerify(io, { rest: [bug], flags: { result, how: 'browser', ...(why && { why }) } });

test('a finding is a bug record of its plan, later states are new lines and the latest wins; add never writes one', async () => {
  const { io, plan, bug } = await bugWorld();
  assert.match(bug, /^bug-[0-9a-f]{5}$/);
  assert.equal(await bugRefusal(bugTriedAs(io, bug, 'not-run', 'no test user')), 'bug-invalid', 'not run says why in 20+ characters');
  await bugTriedAs(io, bug, 'not-run', 'the test user with the refund role is missing');
  await bugTriedAs(io, bug, 'not-reproduced');
  const lines = planRecords(io, plan).filter((r) => r.t === 'bug');
  assert.deepEqual(lines.map((r) => r.outcome.state), ['open', 'blocked', 'dropped']);
  const { out } = await verbs.bugList(io, { rest: [] });
  assert.deepEqual(out.found.map(({ bug: one }) => [one.id, one.outcome.state]), [[bug, 'dropped']]);
  assert.deepEqual(out.refused, [], 'the plan still reads whole');
  assert.equal(await bugRefusal(added(io, plan, { ...FINDING, t: 'bug', id: 'bug-00000', outcome: { state: 'open' } })), 'record-verb-only');
  assert.equal(await bugRefusal(verbs.bugAdd(io, { rest: ['no-such-plan', wire(FINDING)] })), 'plan-unknown');
  assert.equal(await bugRefusal(verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, surface: 'none' })] })), 'bug-invalid',
    'a bug with no screen says why no one sees it');
  assert.equal(await bugRefusal(verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, class: 'bug' })] })), 'bug-invalid');
});

test('an evidence file is kept beside its plan with its sha256: copied in, the file given stays where it is', async () => {
  const { io, plan, bug } = await bugWorld({ 'total.png': PNG, 'fixtures/known.png': PNG, 'app.log': LOG });
  const folder = `.decisionbook/evidence/${plan}/${bug}`;
  const { out } = await keptAs(io, bug, 'total.png', 'screen', '2');
  assert.deepEqual([out.file, io.fs.exists('total.png'), out.row.sha256.length, out.row.step], [`${folder}/total.png`, true, 64, 2],
    'a file this clone made stays too: a new spec kept as a trace is still the spec');
  await keptAs({ ...io, start: `${io.root}/fixtures` }, bug, 'known.png', 'screen'); // typed in that folder
  assert.deepEqual([io.fs.exists('fixtures/known.png'), io.fs.exists(`${folder}/known.png`)], [true, true], 'a tracked file stays');
  const rows = planRecords(io, plan).filter((r) => r.t === 'evidence');
  assert.deepEqual(rows.map((r) => [r.bug, r.file, r.kind]), [[bug, 'total.png', 'screen'], [bug, 'known.png', 'screen']]);
});

test('a file of DecisionBook\'s own folder that is not the finding\'s, or a name git ignores, is never kept as evidence', async () => {
  const { io, plan, bug } = await bugWorld({ 'total.png': PNG, 'app.log': LOG });
  const other = (await verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, title: 'The cart badge counts a removed item' })] })).out.bug;
  await keptAs(io, other, 'total.png', 'screen', '2');
  const before = io.fs.readText(`.decisionbook/${plan}.jsonl`);
  // the plan's own record, and another finding's kept file: refused, nothing moved, the plan still reads
  await assert.rejects(keptAs(io, bug, `.decisionbook/${plan}.jsonl`, 'log'), { code: 'evidence-refused', message: /a file of DecisionBook's own folder/u });
  await assert.rejects(keptAs(io, bug, `.decisionbook/evidence/${plan}/${other}/total.png`, 'screen'), { code: 'evidence-refused' });
  assert.equal(io.fs.readText(`.decisionbook/${plan}.jsonl`), before);
  assert.equal(io.fs.exists(`.decisionbook/evidence/${plan}/${other}/total.png`), true, 'the other finding keeps its file');
  assert.equal((await verbs.bugList(io, { rest: [plan] })).out.refused.length, 0);
  // a name the repository ignores would be in no commit: refused, no copy left
  io.state.ignored = [`.decisionbook/evidence/${plan}/${bug}/app.log`];
  await assert.rejects(keptAs(io, bug, 'app.log', 'log'), { code: 'evidence-refused', message: /the repository ignores this name/u });
  assert.equal(io.fs.exists(`.decisionbook/evidence/${plan}/${bug}/app.log`), false);
});

test('an evidence record the plan\'s file does not take leaves the folder as it was: the kept bytes stay', async () => {
  const { io, plan, bug } = await bugWorld({ 'shots/total.png': PNG, 'later/total.png': Buffer.concat([PNG, Buffer.from('later')]), 'cart.log': LOG });
  await keptAs(io, bug, 'shots/total.png', 'screen', '2');
  const folder = `.decisionbook/evidence/${plan}/${bug}`;
  const append = io.fs.append.bind(io.fs);
  io.fs.append = (key, ...more) => { // the disk takes no further line of the plan's file
    if (key === `.decisionbook/${plan}.jsonl`) throw new Error('no space left on the disk');
    return append(key, ...more);
  };
  await assert.rejects(keptAs(io, bug, 'later/total.png', 'screen', '2'), /no space left/u);
  await assert.rejects(keptAs(io, bug, 'cart.log', 'in-app'), /no space left/u);
  io.fs.append = append;
  assert.deepEqual(Buffer.from(io.fs.readBytes(`${folder}/total.png`)), PNG, 'the bytes its record keeps, not the copy whose record was not written');
  assert.equal(io.fs.exists(`${folder}/cart.log`), false, 'a new name leaves no copy');
  assert.deepEqual((await verbs.bugShow(io, { rest: [bug] })).out.problems.filter((one) => /total\.png: (changed|not on disk)/u.test(one)), []);
});

test('a finding asked for by its id while a plan file does not read is refused naming that plan, never as unknown', async () => {
  const { io, plan, bug } = await bugWorld();
  const other = await begin(io, { title: 'The report page shows its totals' });
  const file = `.decisionbook/${plan}.jsonl`;
  io.fs.writeAtomic(file, `<<<<<<< HEAD\n${io.fs.readText(file)}=======\n>>>>>>> theirs\n`); // an unfinished merge of the record
  for (const asked of [verbs.bugShow(io, { rest: [bug] }), bugTriedAs(io, bug, 'not-reproduced'), verbs.bugShot(io, { rest: [bug] })]) {
    await assert.rejects(asked, (err) => err.code === 'bug-unread' && err.message.includes(`${plan}.jsonl has unresolved git conflict markers`)
      && err.message.includes(`${bug}: no plan that reads holds a finding of that id`));
  }
  io.fs.remove(file);
  assert.equal(await bugRefusal(verbs.bugShow(io, { rest: [bug] })), 'bug-unknown', 'every plan here reads and none holds it: unknown');
  assert.notEqual(other, plan);
});

test('a stub, a file past its cap, a placeholder, a secret or a file outside the repository is refused and nothing is kept', async () => {
  const big = Buffer.concat([PNG, Buffer.alloc(409600)]);
  const { io, plan, bug } = await bugWorld({ 'tiny.png': PNG.subarray(0, 200), 'big.png': big, 'todo.log': 'TODO\n', 'not.png': 'a text file',
    'key.log': `request failed, header Authorization: Bearer ghp_${'a1B2c3D4e5'.repeat(4)}\n`, 'two.png': PNG });
  const refusals = [['tiny.png', 'screen'], ['big.png', 'screen'], ['not.png', 'screen'], ['todo.log', 'log'], ['key.log', 'log'],
    ['/etc/hosts', 'log']];
  const got = await Promise.all(refusals.map(([file, kind]) => keptAs(io, bug, file, kind).then(() => null, (err) => [err.code, err.message])));
  assert.deepEqual(got.map(([code]) => code), refusals.map(() => 'evidence-refused'));
  assert.match(got[1][1], /capture smaller/);
  assert.match(got[4][1], /holds a secret/);
  assert.equal(await bugRefusal(keptAs(io, bug, 'two.png', 'screen', '9')), 'plan-args', 'the step is one of the finding\'s');
  assert.deepEqual(planRecords(io, plan).filter((r) => r.t === 'evidence'), []);
});

test('reproduced needs what its surface asks, unchanged on disk: a shot and an in-app item, or a log and the unseen line', async () => {
  const { io, bug } = await bugWorld({ 'total.png': PNG, 'app.log': LOG });
  await keptAs(io, bug, 'total.png', 'screen', '2');
  assert.equal(await bugRefusal(bugTriedAs(io, bug, 'reproduced')), 'bug-unproven', 'a screen alone is no proof of a bug a person sees');
  await keptAs(io, bug, 'app.log', 'response');
  assert.equal((await bugTriedAs(io, bug, 'reproduced')).out.state, 'open');
  assert.match((await verbs.bugShow(io, { rest: [bug] })).out.problems.join('\n'), /^total\.png: a screenshot no screen runner's run took/u);
  await runnerCaptured(io, bug, ['total.png']);
  const { out } = await verbs.bugShow(io, { rest: [bug] });
  assert.deepEqual(out.problems, []);
  io.fs.writeAtomic(`${out.folder}/app.log`, LOG.replace('10', '12')); // the file on disk is no longer the one kept
  assert.match((await verbs.bugShow(io, { rest: [bug] })).out.problems.join('\n'), /app\.log: changed since it was kept/);
  assert.equal(await bugRefusal(bugTriedAs(io, bug, 'reproduced')), 'bug-unproven');
  const quiet = await bugWorld({ 'trace.txt': LOG }, { ...FINDING, surface: 'none', unseen: 'the total is only written to the nightly export',
    steps: [{ text: 'Run the nightly export' }] });
  await keptAs(quiet.io, quiet.bug, 'trace.txt', 'trace');
  assert.equal((await bugTriedAs(quiet.io, quiet.bug, 'reproduced')).code, undefined);
  assert.equal((await verbs.bugShow(quiet.io, { rest: [quiet.bug] })).out.problems.length, 0);
});

test('the HUD switch is on until the person turns it off in the policy; another word is refused by its name', async () => {
  const io = bookWorld();
  const shown = await verbs.hud(io, { rest: [] });
  assert.deepEqual([shown.out.on, /hud[/\\]hud\.js$/.test(shown.out.script)], [true, true]);
  assert.equal((await verbs.hud(io, { rest: ['off'] })).out.on, false);
  assert.equal(JSON.parse(io.fs.readText('.decisionbook/config.json')).hud, 'off');
  assert.equal(await bugRefusal(verbs.hud(io, { rest: ['dim'] })), 'plan-args');
  io.fs.writeAtomic('.decisionbook/config.json', '{"hud":"dim"}');
  assert.equal(await bugRefusal(verbs.hud(io, { rest: [] })), 'policy-word-unknown');
});

test('the report page is made again from the findings of every plan, in a folder that ignores itself', async () => {
  const { io, plan, bug } = await bugWorld({ 'total.png': PNG, 'app.log': LOG });
  await keptAs(io, bug, 'total.png', 'screen', '2');
  await keptAs(io, bug, 'app.log', 'response');
  await bugTriedAs(io, bug, 'reproduced');
  await runnerCaptured(io, bug, ['total.png']); // a picture is shown only of a screenshot the screen runner's run took
  const { out } = await verbs.bugs(io, { rest: [] });
  const page = io.fs.readText(out.file);
  assert.deepEqual([out.file, out.count, io.fs.readText('.decisionbook/bugs/.gitignore')], ['.decisionbook/bugs/index.html', 1, '*\n']);
  assert.ok(page.includes(`../evidence/${plan}/${bug}/total.png`) && page.includes(FINDING.title), 'its card links the shot beside the plan');
  assert.equal((await verbs.bugs(io, { rest: [plan] })).out.count, 1);
});
