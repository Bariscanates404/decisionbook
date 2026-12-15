// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The issue of a finding, in a real clone: built from the record alone once its evidence is committed, each file linked at the commit
// that holds it, nothing opened or pushed; read back as the host holds it and checked; a person's own words waive the check of an issue
// they changed by hand. The origin is a configured address only: nothing here ever reaches a remote.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const kit = require('@atlasbound/kit');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { bookWorld, begin, wire, runnerCaptured, screenRun, RUN_SHOT, screenAnswer, turnStops } = require('./world.cjs');

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 9)]);
const FINDING = { title: 'The cart total shows 10 where the two items add up to 12', class: 'product-bug', found_by: 'live-run',
  surface: 'screen', summary: 'On the checkout page the cart total leaves out the second item, so a buyer is shown and charged too little.',
  env: { address: 'http://localhost:3000', browser: 'Chromium 131', os: 'Linux', user: 'a buyer with no discount', data: 'two items at 5 and 7' },
  steps: [{ text: 'Sign in as a buyer and put the 5 and the 7 item in the cart' }, { text: 'Open the checkout page and read the total',
    evidence: ['total.png'] }], expected: 'The total line says 12, the sum of both items, as the cart page shows it before checkout.',
  actual: 'The total line says 10 and the second item is not counted, while both items are listed above it on the same page.',
  control: 'Works on the cart page, fails on the checkout page; both read the same two items.', links: { spec: 'e2e/checkout.spec.js:41' } };
const ORIGIN = 'https://github.com/example-org/shop.git';

function issueGit(dir, ...args) {
  const res = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  assert.equal(res.status, 0, `git ${args.join(' ')}: ${res.stderr}`);
  return res.stdout.trim();
}
/** A clone of its own (no remote: the origin is an address in its config), a plan, a reproduced finding with its shot and response;
 * the tests below go on with it in order: committed, built, checked. `captured`: how the screen runner's run took its screenshot
 * (none given: the same file again, in its run). */
async function issueClone(captured = (io, bug) => runnerCaptured(io, bug, ['total.png'])) {
  const dir = nodeFs.realpathSync(nodeFs.mkdtempSync(path.join(os.tmpdir(), 'db-issue-')));
  test.after(() => kit.testing.trash(dir));
  ['init -q -b main', 'config user.name Amy', 'config user.email amy@world.invalid', `config remote.origin.url ${ORIGIN}`]
    .forEach((line) => issueGit(dir, ...line.split(' ')));
  nodeFs.writeFileSync(path.join(dir, 'README.md'), 'shop\n');
  issueGit(dir, 'add', '-A');
  issueGit(dir, 'commit', '-q', '-m', 'start');
  const io = { ...bookWorld(), root: dir, fs: kit.io.createFs(dir), session: 's1',
    git: kit.io.createGit({ proc: kit.io.proc, root: dir, env: { PATH: process.env.PATH } }) };
  const plan = await begin(io);
  const bug = (await verbs.bugAdd(io, { rest: [plan, wire(FINDING)] })).out.bug;
  nodeFs.writeFileSync(path.join(dir, 'total.png'), PNG);
  nodeFs.writeFileSync(path.join(dir, 'cart.json'), '{"items": [{"price": 5}, {"price": 7}], "total": 10}\n');
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'total.png', kind: 'screen', step: '2' } });
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'cart.json', kind: 'response', step: '2' } });
  await verbs.bugVerify(io, { rest: [bug], flags: { result: 'reproduced', how: 'browser' } });
  await captured(io, bug, dir); // the screenshot is the screen runner's own run's
  return { dir, io, plan, bug };
}
const CLONE = issueClone();

test('an issue is built once its evidence is committed: each file linked at that commit, the commands printed, nothing opened', async () => {
  const { dir, io, plan, bug } = await CLONE;
  await assert.rejects(verbs.bugIssue(io, { rest: [bug] }), { code: 'evidence-uncommitted' });
  issueGit(dir, 'add', '-A');
  issueGit(dir, 'commit', '-q', '-m', `evidence for ${bug}`);
  const sha = issueGit(dir, 'rev-parse', 'HEAD');
  const { out, text } = await verbs.bugIssue(io, { rest: [bug] });
  const shot = `https://github.com/example-org/shop/blob/${sha}/.decisionbook/evidence/${plan}/${bug}/total.png?raw=true`;
  assert.ok(out.body.includes(`![total.png](${shot})`), 'the step\'s shot under it, at the commit that holds it');
  assert.deepEqual(out.commands, ['git push origin main',
    `gh issue create --title '${FINDING.title}' --body-file .decisionbook/bugs/${bug}.md --label bug`]);
  assert.equal(nodeFs.readFileSync(path.join(dir, out.file), 'utf8'), out.body);
  assert.match(text, /load the issue format's skill/);
  assert.equal(issueGit(dir, 'status', '--porcelain'), '', 'the body sits in a folder git ignores; nothing else moved');
  issueGit(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD'); // the branch as a fetch would show it pushed
  assert.deepEqual((await verbs.bugIssue(io, { rest: [bug] })).out.commands.map((line) => line.split(' ')[0]), ['gh']);
});

test('the recovery under another file name: the runner\'s own shot carries the end, the issue and its check', async () => {
  const { dir, io, plan, bug } = await issueClone(() => null);
  assert.equal((await turnStops(io)).code, 'finding-evidence-missing', 'the session kept total.png itself');
  const inRun = () => { // the runner keeps a copy of its own screenshot under a name of its own
    nodeFs.writeFileSync(path.join(dir, 'runner.png'), RUN_SHOT);
    return verbs.bugEvidence(io, { rest: [bug], flags: { file: 'runner.png', kind: 'screen', step: '2' } });
  };
  const run = await screenRun(io, { bytes: RUN_SHOT, inRun, said: (file) => screenAnswer(bug, { shots: [file], hud: 'hud:on lint:ok', verify: 'reproduced' }) });
  assert.equal(run.ended.code, 'runner-kept');
  assert.equal((await turnStops(io)).verdict, 'allow', 'nothing of the session\'s own screenshot holds the end');
  nodeFs.rmSync(path.join(dir, '.decisionbook', 'evidence', plan, bug, 'total.png')); // even gone from disk it is no problem: it counts nowhere
  assert.deepEqual((await verbs.bugShow(io, { rest: [bug] })).out.problems, []);
  issueGit(dir, 'add', '-A');
  issueGit(dir, 'commit', '-q', '-m', `evidence for ${bug}`);
  issueGit(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  const { out } = await verbs.bugIssue(io, { rest: [bug] });
  assert.match(out.body, /\n {3}!\[runner\.png\]\(https:[^)]*\/runner\.png\?raw=true\)/u, 'the runner\'s shot under its step');
  assert.doesNotMatch(out.body, /total\.png/u, 'the session\'s own screenshot is no image of the issue');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: out.commands.at(-1) },
    tool_response: { stdout: 'https://github.com/example-org/shop/issues/21\n' } }, io);
  const checked = (body) => verbs.bugCheck(io, { rest: [bug, wire({ number: 21, title: out.title, body, labels: [{ name: 'bug' }] })] });
  const sneaked = out.body.replace('runner.png](', 'total.png](').replaceAll('/runner.png?raw=true', '/total.png?raw=true');
  assert.match((await checked(sneaked)).out.problems.join('\n'), /total\.png: linked, but the finding keeps no such file/u, 'nor of its check');
  assert.equal((await checked(out.body)).out.problems.length, 0, 'it holds: issued');
  assert.equal((await verbs.bugShow(io, { rest: [bug] })).out.record.outcome.state, 'issued');
});

test('the issue skill counts as loaded only from the Skill tool or the person\'s own slash, never from a text that names it', async () => {
  const { io, bug } = await CLONE;
  await handlers.prompt({ prompt: 'open its issue with the decisionbook-issue skill, it is the format we use here', session_id: 's1' }, io);
  assert.equal((await verbs.bugIssue(io, { rest: [bug] })).out.skill, false);
  await handlers.skill({ tool_name: 'Skill', tool_input: { skill: 'decisionbook-issue' }, session_id: 's1' }, io);
  assert.equal((await verbs.bugIssue(io, { rest: [bug] })).out.skill, true);
});

test('an issue read back is checked against its finding; a pass marks it issued, a hand edit holds until the person waives it', async () => {
  const { dir, io, plan, bug } = await CLONE;
  const { out } = await verbs.bugIssue(io, { rest: [bug] });
  const checked = (issue) => verbs.bugCheck(io, { rest: [bug, wire({ number: 12, title: out.title, body: out.body, labels: [{ name: 'bug' }],
    ...issue })] });
  const edited = out.body.replace(/\n {3}!\[total\.png\]\([^)]*\)/u, ''); // the shot taken out from under its step by hand
  // typed JSON alone checks nothing: no issue opened from this finding's body yet, and the person's task words name a number
  await handlers.prompt({ prompt: 'write the e2e tests for the checkout of issue #12 please, as we said', session_id: 's1' }, io);
  await assert.rejects(checked({}), { code: 'issue-refused', message: /no issue #12 opened from this finding's built body/u });
  const untried = (await verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, title: 'The checkout badge counts a removed item twice' })] })).out.bug;
  await assert.rejects(verbs.bugCheck(io, { rest: [untried, wire({ number: 99999, title: out.title, body: out.body, labels: ['bug'] })] }),
    { code: 'issue-refused', message: /no issue before it is reproduced/u }, 'an untried finding is never issued by a check');
  assert.equal((await verbs.bugShow(io, { rest: [untried] })).out.record.outcome.state, 'open');
  await verbs.bugVerify(io, { rest: [untried], flags: { result: 'not-run', how: 'browser', why: 'kept only to judge the check of an untried finding' } });
  // the session opens it with the printed command: its shell hook keeps the issue and names it on the record
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: out.commands.at(-1) },
    tool_response: { stdout: 'https://github.com/example-org/shop/issues/12\n' } }, io);
  assert.deepEqual((await verbs.bugShow(io, { rest: [bug] })).out.record.outcome, { state: 'open', issue: '#12' });
  await assert.rejects(verbs.bugCheck(io, { rest: [bug, wire({ number: 13, title: out.title, body: out.body, labels: ['bug'] })] }),
    { code: 'issue-refused' }, 'another number than the one that opened');
  assert.equal((await checked({ body: edited })).exit, 1, 'the task\'s words, typed before the issue opened, waive nothing');
  assert.equal((await checked({})).out.problems.length, 0, 'it holds: issued');
  const unfit = await checked({ body: edited, labels: [] });
  assert.equal(unfit.exit, 1);
  assert.deepEqual((await verbs.bugShow(io, { rest: [bug] })).out.record.outcome, { state: 'open', issue: '#12' },
    'an issue edited until it fails its check opens its finding again');
  assert.deepEqual(unfit.out.problems.filter((one) => /label|total\.png/.test(one)).length, 3, 'the label, the shot, the step\'s shot');
  // each link is asked of git: one at a commit that does not hold the file is said, whatever its name
  const [linked, first] = [/blob\/([0-9a-f]{40})\//u.exec(out.body)[1], issueGit(dir, 'rev-list', '--max-parents=0', 'HEAD')];
  const elsewhere = await checked({ body: out.body.replaceAll(linked, first) });
  assert.equal(elsewhere.exit, 1);
  assert.match(elsewhere.out.problems.join('\n'), /total\.png: commit [0-9a-f]{7} does not hold it/u);
  await handlers.prompt({ prompt: '#12 ok', session_id: 's1' }, io);
  assert.equal((await checked({ body: edited })).exit, 1, 'words that state no waiver waive nothing');
  await handlers.prompt({ prompt: '#12 ben değiştirdim: the shot is in the comment now', session_id: 's1' }, io);
  const waived = await checked({ body: edited });
  assert.deepEqual([waived.exit, waived.out.waived], [undefined, '#12 ben değiştirdim: the shot is in the comment now']);
  const held = await checked({});
  assert.deepEqual([held.exit, held.out.problems], [undefined, []], 'the record moved since its commit: the linked commit still holds each file');
  const { out: shown } = await verbs.bugShow(io, { rest: [bug] });
  assert.deepEqual(shown.record.outcome, { state: 'issued', issue: '#12' });
  assert.equal(shown.plan, plan);
  await assert.rejects(verbs.bugIssue(io, { rest: [bug] }), { code: 'evidence-uncommitted' }, 'its record changed since the commit');
  issueGit(dir, 'config', 'remote.origin.url', '/srv/git/shop.git');
  await assert.rejects(verbs.bugIssue(io, { rest: [bug] }), { code: 'evidence-host', message: /shop\.git: read as not GitHub.*bug show \S+ prints/u });
});

test('an issue on a company\'s GitHub is built where gh is set for its host, and refused with the way on where not', async () => {
  const { io, bug, dir } = await issueClone();
  issueGit(dir, 'add', '-A');
  issueGit(dir, 'commit', '-q', '-m', 'the finding and its evidence');
  issueGit(dir, 'config', 'remote.origin.url', 'git@git.corp.invalid:example-org/shop.git');
  const asked = (gh) => verbs.bugIssue({ ...io, tracker: { host: async () => ({ host: 'git.corp.invalid', served: gh ? 'git.corp.invalid' : null }) } }, { rest: [bug] });
  const { out } = await asked(true);
  assert.ok(out.body.includes('](https://git.corp.invalid/example-org/shop/blob/') && !out.body.includes('github.com'), out.body);
  const refusal = await asked(false).then(() => null, (err) => err);
  assert.equal(refusal.code, 'evidence-host');
  for (const part of ['shop.git: read as not GitHub (the host is not github.com, and your gh is not set for it)', 'gh auth login --hostname git.corp.invalid, or GH_HOST=git.corp.invalid']) assert.ok(refusal.message.includes(part), refusal.message);
});

test('a kept file that became a link is its finding\'s problem at a turn\'s end and in show, never a throw', async () => {
  const { dir, io, plan, bug } = await CLONE;
  const kept = path.join(dir, '.decisionbook', 'evidence', plan, bug, 'total.png');
  nodeFs.linkSync(kept, path.join(dir, 'elsewhere.png')); // a second hard link of the kept file
  const end = await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);
  assert.deepEqual([end.verdict, end.code], ['deny', 'finding-evidence-missing'], 'the gate refuses; a thrown Stop would be no verdict');
  assert.match(end.reason, /total\.png: not readable as kept/u);
  assert.match((await verbs.bugShow(io, { rest: [bug] })).out.problems.join('\n'), /total\.png: not readable as kept/u);
  nodeFs.rmSync(path.join(dir, 'elsewhere.png'));
  assert.deepEqual((await verbs.bugShow(io, { rest: [bug] })).out.problems, []);
});

test('evidence under a name the repository ignores is refused when it is kept: no commit would hold it', async () => {
  const { dir, io, bug } = await CLONE;
  const ignore = path.join(dir, '.gitignore');
  nodeFs.writeFileSync(ignore, '*.log\n');
  nodeFs.writeFileSync(path.join(dir, 'server.log'), 'GET /checkout 200: total 10 where the two items cost 5 and 7\n');
  await assert.rejects(verbs.bugEvidence(io, { rest: [bug], flags: { file: 'server.log', kind: 'log' } }),
    { code: 'evidence-refused', message: /the repository ignores this name/u });
  assert.equal((await verbs.bugShow(io, { rest: [bug] })).out.record.evidence.length, 2, 'nothing kept');
  nodeFs.rmSync(ignore);
});
