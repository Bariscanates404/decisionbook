// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The finding gates at the host, on the plan's own records: a turn's end and an agent's are held while a finding is open with no try
// (every end, then the person is asked), while a reproduced finding's files are not on disk as kept, and while an opened issue has not
// passed its check; a raw issue for a bug waits for the skill and a built body; the screen runner's capture is judged; close leaves no
// finding open; each finding verb traces its numbers on this machine.
const test = require('node:test');
const assert = require('node:assert/strict');
const { hash: { sha256 }, store: { sealedFile }, host: { DRAFTS }, paths: { resolveFrom } } = require('@atlasbound/kit');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { bookWorld, begin, wire, readyOne, committedAs, closeAnswer, stepRows, writeConfig, issuedFinding, screenAnswer, runnerStops: runnerEnds,
  runnerRan, runnerBegins, screenRun, RUN_SHOT, runnerCaptured, turnStops, planRecords, logFile, added, huntStops } = require('./world.cjs');

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000, 7)]);
const LOG = 'GET /cart 200: the total field holds 10 where the two items cost 5 and 7\n';
const FINDING = { title: 'The cart total shows 10 where the items add up to 12', class: 'product-bug', found_by: 'live-run',
  surface: 'screen', steps: [{ text: 'Open the cart', evidence: ['total.png'] }], expected: 'The total says 12', actual: 'The total says 10' };
const shellAsked = (io, command) => handlers.preShell({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command },
  cwd: '/fake' }, io);
const keepFile = (io, bug, file, kind) => verbs.bugEvidence(io, { rest: [bug], flags: { file, kind, ...(kind === 'screen' && { step: '1' }) } });
const tried = (io, bug, result, why) => verbs.bugVerify(io, { rest: [bug], flags: { result, how: 'app', ...(why && { why }) } });

async function findingWorld({ ready = false } = {}) {
  const io = bookWorld({ files: { 'total.png': PNG, 'cart.log': LOG, 'src/report/export.js': 'a\n' } });
  if (ready) writeConfig(io, { protect: ['src/**'], method: { default: 'standard' } }); // a method with no review step
  const plan = ready ? (await readyOne(io)).id : await begin(io);
  const bug = (await verbs.bugAdd(io, { rest: [plan, wire(FINDING)] })).out.bug;
  return { io, plan, bug };
}

test('an open finding with no try holds every end, a repeat too; after three, only asking the person about it goes on', async () => {
  const { io, bug } = await findingWorld();
  const first = await turnStops(io);
  assert.deepEqual([first.verdict, first.code], ['deny', 'finding-unproven']);
  assert.match(first.reason, new RegExp(`${bug} \\(The cart total[^\\n]*is open with no try in the running app[\\s\\S]*bug shot <id>`, 'u'));
  assert.equal((await turnStops(io, { stop_hook_active: true })).code, 'finding-unproven', 'never one nudge');
  await turnStops(io, { stop_hook_active: true });
  const ask = await turnStops(io, { stop_hook_active: true, last_assistant_message: 'Done for now.' });
  assert.deepEqual([ask.verdict, ask.code], ['deny', 'finding-ask-person']);
  assert.match(ask.reason, new RegExp(`ask the person now, naming each id \\(${bug}\\)`, 'u'));
  const asked = await turnStops(io, { stop_hook_active: true, last_assistant_message: `I could not run ${bug}: should I block it on the missing user?` });
  assert.deepEqual([asked.verdict, asked.code], ['allow', 'finding-asked']);
  assert.equal(stepRows(io, 'decisionbook.stop').at(-1).n.refusals, 5, 'each refusal is counted');
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  assert.equal((await turnStops(io)).verdict, 'allow', 'a legitimate exit: blocked with why');
});

test('a reproduced finding holds the end while its files are not on disk as kept', async () => {
  const { io, plan, bug } = await findingWorld();
  await keepFile(io, bug, 'total.png', 'screen');
  assert.equal((await turnStops(io)).code, 'finding-unproven', 'a file kept is no try');
  await assert.rejects(tried(io, bug, 'reproduced'), { code: 'bug-unproven' }, 'a screen bug needs an item from inside the app too');
  await keepFile(io, bug, 'cart.log', 'in-app');
  await tried(io, bug, 'reproduced');
  await runnerCaptured(io, bug, ['total.png']);
  assert.equal((await turnStops(io)).verdict, 'allow');
  io.fs.writeAtomic(`.decisionbook/evidence/${plan}/${bug}/cart.log`, LOG.replace('10', '12'));
  const held = await turnStops(io, { stop_hook_active: true });
  assert.deepEqual([held.code, /cart\.log: changed since it was kept/u.test(held.reason)], ['finding-evidence-missing', true]);
  const traced = stepRows(io, 'decisionbook.bug');
  assert.ok(traced.some((r) => r.codes['bug-class-product-bug'] && r.codes['bug-found-live-run']), 'the class and what found it');
  assert.ok(traced.some((r) => Number.isInteger(r.n.minutes_to_evidence) && r.codes['evidence-kind-screen']), 'minutes to the first file');
  assert.equal(traced.findLast((r) => r.n.evidence_files !== undefined).n.evidence_files, 2);
});

test('a raw issue for a bug waits for the skill and a built body; once opened, the end waits for its check', async () => {
  const { io, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  const built = `gh issue create --title 'x' --body-file .decisionbook/bugs/${bug}.md --label bug`;
  assert.equal((await shellAsked(io, built)).code, 'issue-skill-unloaded');
  await handlers.skill({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Skill', tool_input: { skill: 'decisionbook-issue' } }, io);
  assert.equal((await shellAsked(io, 'gh issue create --title "it breaks" --body "x" --label bug')).code, 'issue-unrecorded');
  assert.notEqual((await shellAsked(io, built)).verdict, 'deny', 'the built body of a kept finding opens');
  assert.equal((await shellAsked(io, 'gh issue create --title "docs" --label docs')).code, 'issue-unrecorded', 'any issue waits while the finding has none');
  const commit = `git add -- .decisionbook && git commit -m "evidence for ${bug}" && git push origin HEAD`;
  assert.notEqual((await shellAsked(io, commit)).verdict, 'deny', 'the records are committed with the work as any file is');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: built },
    tool_response: { stdout: 'https://github.com/acme/shop/issues/7\n' } }, io);
  const held = await turnStops(io);
  assert.deepEqual([held.code, /issue #7 of bug-[0-9a-f]{5} has not passed its check: gh issue view 7/u.test(held.reason)], ['issue-unchecked', true]);
});

test('an issue for a bug is held however its command is spelled: the alias new, a path, a wrapper, a command string, gh api', async () => {
  const { io, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  const body = `.decisionbook/bugs/${bug}.md`;
  const raw = ['gh issue new --title T --body x --label bug', '/opt/homebrew/bin/gh issue create -t T -b x -l bug', '"gh" issue create -t T -b x --label=ui,bug',
    'gh -R acme/shop issue create -t T -b x -lbug', 'GH_TOKEN=x command gh issue create -t T -b x -l bug', 'sudo -u amy env A=1 gh issue new -t T -l bug',
    'echo T | xargs gh issue create -l bug -t', 'bash -c "gh issue create -t T -b x --label bug"', 'echo "$(gh issue new -t T -l bug)" && true',
    'gh api repos/acme/shop/issues -f title=T -f "labels[]=bug"', 'gh api --method POST /repos/acme/shop/issues -f title=T -f labels=bug'];
  const built = [`gh issue new -t x -F ${body}`, `/usr/local/bin/gh issue create -t x --body-file=./${body} -l bug`,
    `gh api repos/acme/shop/issues -f title=x -F body=@${body} -f "labels[]=bug"`];
  for (const command of [...raw, ...built]) assert.equal((await shellAsked(io, command)).code, 'issue-skill-unloaded', command);
  await handlers.skill({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Skill', tool_input: { skill: 'decisionbook-issue' } }, io);
  for (const command of raw) assert.equal((await shellAsked(io, command)).code, 'issue-unrecorded', command);
  for (const command of built) assert.notEqual((await shellAsked(io, command)).verdict, 'deny', command);
  assert.equal((await shellAsked(io, built[0].replace(bug, 'bug-00000'))).code, 'issue-unrecorded', 'a body no finding here was built into');
});

test('an issue with no bug label and a hand-written body is held too while an open plan here keeps a finding with no issue', async () => {
  const { io, plan, bug } = await findingWorld();
  // seen live: the session opened such an issue for a finding its plan kept; no label, no built body, so nothing held it
  const hand = ['gh issue new --repo acme/shop --title \'crash on non JSON login\' --body \'server dies\'', 'gh issue create -t T -b x',
    '/opt/homebrew/bin/gh issue create --title T --body-file notes.md', 'gh api repos/acme/shop/issues -f title=T -f body=x'];
  for (const loaded of [false, true]) {
    for (const command of hand) {
      const held = await shellAsked(io, command);
      assert.deepEqual([held.verdict, held.code], ['deny', 'issue-unrecorded'], `${command} (skill loaded: ${loaded})`);
      assert.match(held.reason, new RegExp(`a plan open here keeps a finding with no issue \\(${bug}\\): an issue this `
        + 'session opens comes from a finding\'s built body \\(atlasbound decisionbook bug issue <id>[^\n]*an issue about something else: ask the person to open it$', 'u'));
    }
    await handlers.skill({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Skill', tool_input: { skill: 'decisionbook-issue' } }, io);
  }
  assert.notEqual((await shellAsked(io, 'gh issue list && gh issue view 7 && gh pr create -t T -b x')).verdict, 'deny', 'no issue is opened: nothing held');
  // a finding that has its issue, or was dropped, waits for none: an issue about something else opens
  await tried(io, bug, 'not-reproduced');
  assert.notEqual((await shellAsked(io, hand[0])).verdict, 'deny', 'the finding was dropped: nothing waits');
  const again = (await verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, title: 'The cart total shows 9 where the items add up to 12' })] })).out.bug;
  assert.equal((await shellAsked(io, hand[0])).code, 'issue-unrecorded', 'a new finding waits again');
  await tried(io, again, 'not-run', 'the test user with the cart role is missing');
  assert.equal((await shellAsked(io, hand[0])).code, 'issue-unrecorded', 'a finding set aside has no issue either');
  issuedFinding(io, plan, again, '#7');
  assert.notEqual((await shellAsked(io, hand[0])).verdict, 'deny', 'issued: nothing waits');
});

test('a torn record line is named by its file and line where findings are read, and holds the turn, an issue and the close', async () => {
  const { io, plan, bug } = await findingWorld({ ready: true });
  committedAs(io, 'c1', 'b\n');
  const lines = io.fs.readText(logFile(plan)).split('\n');
  const at = `${logFile(plan)}:${lines.findIndex((line) => line.includes(bug)) + 1}`;
  io.fs.writeAtomic(logFile(plan), lines.map((line) => (line.includes(bug) ? line.slice(0, line.length / 2) : line)).join('\n'));
  io.state.changed = [logFile(plan)]; // changed here and not committed: it can be this work's
  const shown = await verbs.bugShow(io, { rest: [bug] }).catch((err) => err);
  const [ended, issue, closed] = [await turnStops(io), await shellAsked(io, 'gh issue create -t T -b x'), await closeAnswer(io, plan)];
  assert.deepEqual([shown.code, ended.code, issue.code, closed?.[0]], ['bug-unread', 'finding-evidence-missing', 'issue-unrecorded', 'finding-evidence-missing']);
  const other = (await verbs.bugAdd(io, { rest: [plan, wire(FINDING)] })).out.bug;
  const told = [(await verbs.bugList(io, { rest: [] })).text, shown.message, ended.reason, issue.reason, closed[1], (await verbs.bugShow(io, { rest: [other] })).text];
  assert.deepEqual(told.filter((text) => !text.includes(at)), []);
  assert.ok(ended.reason.includes('takes line'), 'with the way out');
});

test('a command that opens no issue for a bug is not the issue gate\'s, whatever words it holds', async () => {
  const { io, bug } = await findingWorld();
  await tried(io, bug, 'not-reproduced'); // dropped: no finding waits for its issue here
  for (const command of ['gh issue list --label bug', 'gh issue create --title bug --body "-l bug"', 'gh issue create -t docs -l docs',
    'echo gh issue create --label bug', 'gh api -X GET repos/acme/shop/issues -f labels=bug', 'gh api repos/acme/shop/issues',
    'gh api repos/acme/shop/issues/7/comments -f body=bug -f labels=bug', 'gh pr create --label bug', 'git commit -m "gh issue create --label bug"']) {
    assert.notEqual((await shellAsked(io, command)).verdict, 'deny', command);
  }
});

// the session's shell hook after a command that opened an issue: the host printed `printed`
const issueOpened = (io, command, printed) => handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash',
  tool_input: { command }, tool_response: { stdout: printed } }, io);
const builtFrom = (bug) => `gh issue create --title 'x' --body-file .decisionbook/bugs/${bug}.md --label bug`;
const address = (n) => `https://github.com/acme/shop/issues/${n}\n`;
const outcomeOf = async (io, bug) => (await verbs.bugShow(io, { rest: [bug] })).out.record.outcome;

test('the issue kept for its check is the last address the command printed, through any spelling that opened it', async () => {
  const { io, bug } = await findingWorld();
  await issueOpened(io, `/opt/homebrew/bin/gh issue new -t x -F .decisionbook/bugs/${bug}.md`,
    `Creating issue in acme/shop\nsee also https://github.com/acme/shop/issues/3\n${address(7)}`);
  assert.deepEqual(await outcomeOf(io, bug), { state: 'open', issue: '#7' }, 'the last address, not the first');
  const api = await findingWorld();
  await issueOpened(api.io, `gh api repos/acme/shop/issues -f title=x -F body=@.decisionbook/bugs/${api.bug}.md -f "labels[]=bug"`,
    '{"url":"https://api.github.com/repos/acme/shop/issues/9","html_url":"https://github.com/acme/shop/issues/9","number":9}');
  assert.deepEqual(await outcomeOf(api.io, api.bug), { state: 'open', issue: '#9' }, 'opened through gh api');
  await issueOpened(api.io, 'gh issue list --label bug', address(4));
  assert.deepEqual(await outcomeOf(api.io, api.bug), { state: 'open', issue: '#9' }, 'a command that opens none keeps none');
});

test('an opened issue whose number its finding\'s record does not take is still kept, and the hook\'s row says so', async () => {
  const { io, plan, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  const file = `.decisionbook/${plan}.jsonl`;
  const whole = io.fs.readText(file);
  io.fs.writeAtomic(file, `<<<<<<< HEAD\n${whole}=======\n>>>>>>> theirs\n`); // an unfinished merge of the record
  const kept = await issueOpened(io, builtFrom(bug), address(7));
  assert.deepEqual([kept.code, kept.issue, kept.why], ['issue-unnamed', 7, 'bug-unread']);
  const row = stepRows(io, 'decisionbook.check').at(-1);
  assert.deepEqual([row.codes['issue-unnamed'], row.codes['bug-unread'], row.codes['issue-opened']], [1, 1, undefined], 'the trace names the failed write and why');
  io.fs.writeAtomic(file, whole);
  assert.equal((await turnStops(io)).code, 'issue-unchecked', 'the session\'s own row still holds its ends');
  assert.equal((await issueOpened(io, builtFrom(bug), address(8))).code, 'issue-opened', 'a record that reads takes the number');
});

test('an opened issue whose finding stands issued holds no end after its plan closed', async () => {
  const { io, plan, bug } = await findingWorld({ ready: true });
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  await issueOpened(io, builtFrom(bug), address(7));
  assert.equal((await turnStops(io)).code, 'issue-unchecked');
  issuedFinding(io, plan, bug, '#7');
  committedAs(io, 'c1', 'b\n');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, io);
  assert.equal(await closeAnswer(io, plan), null);
  await begin(io, { title: 'Report export keeps its column order' });
  assert.equal((await turnStops(io)).verdict, 'allow', 'another plan is open here now: the closed plan\'s issue stands checked');
});

test('an opened issue whose finding stands issued holds no end on another branch with a plan of its own', async () => {
  const { io, plan, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  await issueOpened(io, builtFrom(bug), address(7));
  issuedFinding(io, plan, bug, '#7');
  assert.equal((await turnStops(io)).verdict, 'allow');
  io.state.branch = 'feat/other';
  await begin(io, { title: 'The report page shows its totals' });
  assert.equal((await turnStops(io)).verdict, 'allow', 'the finding is looked up in every plan this checkout holds');
});

test('an opened issue not yet checked holds the end from a closed plan\'s finding too, and its check lets it go', async () => {
  const { io, plan, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  await issueOpened(io, builtFrom(bug), address(7));
  io.state.branch = 'feat/other';
  await begin(io, { title: 'The report page shows its totals' });
  assert.equal((await turnStops(io)).code, 'issue-unchecked', 'not issued yet: it still waits, on any branch that holds its plan');
  issuedFinding(io, plan, bug, '#7');
  assert.equal((await turnStops(io)).verdict, 'allow');
});

test('an opened issue whose finding no plan in this checkout holds any more holds nothing', async () => {
  const { io, plan, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  await issueOpened(io, builtFrom(bug), address(7));
  assert.equal((await turnStops(io)).code, 'issue-unchecked');
  io.fs.remove(`.decisionbook/${plan}.jsonl`); // the person switched to a branch that does not hold that plan's file
  assert.equal((await turnStops(io)).verdict, 'allow', 'nothing here to check');
});

test('of the issues opened for one finding only the newest waits for its check', async () => {
  const { io, plan, bug } = await findingWorld();
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  await issueOpened(io, builtFrom(bug), address(7));
  await issueOpened(io, builtFrom(bug), address(8)); // opened again after #7 failed its check
  const held = await turnStops(io);
  assert.deepEqual([held.code, held.reason.includes('issue #8'), held.reason.includes('issue #7')], ['issue-unchecked', true, false]);
  issuedFinding(io, plan, bug, '#8');
  assert.equal((await turnStops(io)).verdict, 'allow', 'the first issue is not asked for again');
});

test('the close of a plan waits only for the issues of its own findings', async () => {
  const { io, plan, bug } = await findingWorld({ ready: true });
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  io.state.branch = 'feat/other';
  const other = await begin(io, { title: 'The report page shows its totals' });
  const theirs = (await verbs.bugAdd(io, { rest: [other, wire({ ...FINDING, title: 'The report page drops its last row' })] })).out.bug;
  await tried(io, theirs, 'not-run', 'the report role has no test user here');
  await issueOpened(io, builtFrom(theirs), address(9));
  io.state.branch = 'feat/export';
  committedAs(io, 'c1', 'b\n');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, io);
  io.session = 's1'; // the close runs in the session that opened the issue
  assert.equal(await closeAnswer(io, plan), null, 'the unchecked issue is another plan\'s finding\'s');
});

test('a close waits for the unchecked issue of its own finding', async () => {
  const { io, plan, bug } = await findingWorld({ ready: true });
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  await issueOpened(io, builtFrom(bug), address(7));
  committedAs(io, 'c1', 'b\n');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, io);
  io.session = 's1'; // the close runs in the session that opened the issue
  assert.equal((await closeAnswer(io, plan))[0], 'issue-unchecked');
});

// a reproduced finding whose issue #7 this session opened and the person then edited by hand: its check fails until they waive it
async function editedIssue() {
  const { io, bug } = await findingWorld();
  await keepFile(io, bug, 'total.png', 'screen');
  await keepFile(io, bug, 'cart.log', 'in-app');
  await tried(io, bug, 'reproduced');
  await runnerCaptured(io, bug, ['total.png']);
  await issueOpened(io, builtFrom(bug), address(7));
  io.session = 's1'; // the check runs in the session whose chat the person types in
  const typed = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
  const checked = () => verbs.bugCheck(io, { rest: [bug, wire({ number: 7, title: 'x', body: 'edited by hand', labels: [] })] });
  return { io, bug, typed, checked };
}

test('a complaint, a question or a request that names the issue waives nothing, and the refusal says the forms that do', async () => {
  const { io, bug, typed, checked } = await editedIssue();
  for (const words of ['#7 has broken screenshots, please fix', 'what is wrong with #7 now?', 'please look at #7 again and repair its steps',
    'Have I changed #7?', 'I changed the template yesterday. #7 looks wrong since then, fix it', 'I accept #7', '#7 ok',
    'I changed my mind, look at #7 again', '#7 broke after I changed the template']) {
    await typed(words);
    const held = await checked();
    assert.equal(held.exit, 1, words);
    assert.match(held.out.why, /name #7 and do not say they changed it or accept it[^\n]*: "I changed #7", "I edited #7", "I accept #7 as it is", "#7 ben değiştirdim", "#7は私が変更しました", "私が#7を変更しました", "#7は私が編集しました", "#7はこのままで構いません"$/u, words);
  }
  assert.equal((await outcomeOf(io, bug)).state, 'open');
});

test('a sentence of the person that names the issue and states a waiver form waives its check and is kept with the finding', async () => {
  for (const words of ['#7 ben değiştirdim: the shot is in the comment now', 'I changed #7 myself, keep it', 'i EDITED #7 by hand',
    'The steps are mine. I accept #7 as it is.']) {
    const { io, bug, typed, checked } = await editedIssue();
    await typed('#7 has broken screenshots, please fix');
    await typed(words);
    const waived = await checked();
    assert.deepEqual([waived.exit, waived.out.waived], [undefined, words.split('. ').at(-1)], words);
    assert.deepEqual(await outcomeOf(io, bug), { state: 'issued', issue: '#7', waived: words.split('. ').at(-1) });
  }
});

test('an end reads each plan\'s records once for all its finding gates', async () => {
  const { io, plan } = await findingWorld();
  const file = `.decisionbook/${plan}.jsonl`;
  const read = io.fs.readText.bind(io.fs);
  let reads = 0;
  io.fs.readText = (key, ...more) => { reads += Number(key === file); return read(key, ...more); };
  assert.equal((await turnStops(io)).code, 'finding-unproven');
  assert.equal(reads, 3, 'the plans\' web, the stop\'s own reading and ONE reading for the finding gates');
});

test('an unread plan file that can be this work\'s holds every end; after three refusals, asking the person goes on', async () => {
  const { io, plan } = await findingWorld();
  assert.equal((await turnStops(io)).code, 'finding-unproven');
  const file = `.decisionbook/${plan}.jsonl`;
  io.fs.writeAtomic(file, `<<<<<<< HEAD\n${io.fs.readText(file)}=======\n>>>>>>> theirs\n`); // an unfinished merge of the record
  io.state.changed = [file];
  const held = await turnStops(io, { stop_hook_active: true });
  assert.deepEqual([held.verdict, held.code], ['deny', 'finding-evidence-missing']);
  assert.ok(held.reason.includes(`${plan}.jsonl has unresolved git conflict markers`), held.reason);
  await turnStops(io, { stop_hook_active: true });
  await turnStops(io, { stop_hook_active: true });
  assert.equal((await turnStops(io, { last_assistant_message: 'I will go on.' })).code, 'finding-ask-person');
  assert.equal((await turnStops(io, { last_assistant_message: `The record of ${plan} does not read: shall I restore it from git?` })).code,
    'finding-asked');
});

const HUD_OK = 'hud:on lint:ok';
const AT_PATH = String.raw`\.atlasbound\/shots\/[0-9a-f]{12}\.(jpg|png)`;
// a run of the screen runner on finding `bug`: it saves its own screenshot at the path it was handed, keeps a copy of it under the
// name the finding's step names and an item from inside the app, says reproduced, and names the file at its path (`over`: what its
// answer says otherwise; `more`: the run, as screenRun takes it)
const captured = (io, bug, over = {}, more = {}) => screenRun(io, { bytes: RUN_SHOT,
  inRun: async () => {
    io.fs.writeAtomic('total.png', RUN_SHOT);
    await keepFile(io, bug, 'total.png', 'screen');
    await keepFile(io, bug, 'cart.log', 'in-app');
    await tried(io, bug, 'reproduced');
  },
  said: (file) => screenAnswer(bug, { shots: [file], hud: HUD_OK, verify: 'reproduced', ...over }), ...more });
const marked = (io, plan) => planRecords(io, plan).filter((r) => r.t === 'evidence' && r.runner === true);

test('the screen runner on a finding: a HUD lint that failed, or none said where the HUD is on, is shot again', async () => {
  const { io, plan, bug } = await findingWorld();
  for (const hud of ['hud:on lint:overlaps=1', 'hud:on lint:ok:false']) {
    assert.equal((await captured(io, bug, { hud })).ended.code, 'hud-covers-mark', `${hud}: a failed lint as the lint says it`);
  }
  for (const [hud, said] of [[undefined, 'no hud'], ['hud:off', 'hud:off']]) {
    const held = (await captured(io, bug, { hud })).ended;
    assert.deepEqual([held.verdict, held.code], ['deny', 'hud-covers-mark'], `${said}: the switch is on`);
    assert.match(held.reason, new RegExp(`: the HUD is on in this repository and this answer says ${said}: put the HUD into the page`, 'u'));
  }
  assert.deepEqual(marked(io, plan), [], 'a capture held marks nothing');
  assert.equal((await captured(io, bug)).ended.code, 'runner-kept');
  assert.equal(marked(io, plan).length, 1);
  await verbs.hud(io, { rest: ['off'] });
  assert.equal((await captured(io, bug, { hud: 'hud:off' })).ended.code, 'runner-kept', 'the person turned the HUD off: a plain screenshot');
  assert.equal((await captured(io, bug, { hud: 'hud:on lint:overlaps=1' })).ended.code, 'hud-covers-mark', 'a HUD drawn all the same is still linted');
  // another finding, open with no try, is not this runner's to prove: its own answer names one finding
  const other = (await verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, title: 'The cart badge counts a removed item' })] })).out.bug;
  assert.equal((await captured(io, bug, { hud: 'hud:off' })).ended.code, 'runner-kept');
  assert.equal((await turnStops(io)).code, 'finding-unproven', 'the session\'s own end still waits for it');
  // a runner that could not capture: not-run with why, then its verify alone; said before the record holds it, it is held
  const none = screenAnswer(other, { verify: 'not-run', end: 'blocked' });
  assert.equal((await runnerEnds(io, none)).code, 'finding-unproven', 'its own finding, still untried');
  await tried(io, other, 'not-run', 'the browser tool of this session does not start');
  assert.equal((await runnerEnds(io, none)).code, 'runner-kept', 'no file is owed for a finding that could not be captured, and no transcript');
  assert.match((await runnerEnds(io, screenAnswer(other, { verify: 'reproduced' }))).reason, /verify says reproduced and its record holds not-run/u);
  await verbs.hud(io, { rest: ['on'] });
  const steps = (await verbs.bugShot(io, { rest: [bug] })).out.steps.join('\n');
  assert.match(steps, /hud[/\\]hud\.js[\s\S]*decisionbookHud\.lint\(\)[\s\S]*--kind screen --step <n>[\s\S]*--kind in-app/u);
});

test('the screen runner answers one capture per launch, as seen: two, another form, a pass beside an error are refused', async () => {
  const { io, plan, bug } = await findingWorld();
  const other = (await verbs.bugAdd(io, { rest: [plan, wire({ ...FINDING, title: 'The cart badge counts a removed item' })] })).out.bug;
  const good = { shots: ['shots/total.png'], hud: HUD_OK, verify: 'reproduced' };
  for (const [what, message, said] of [['two findings', screenAnswer([bug, other], good), /^one capture per launch: "capture" is one finding's id, or proof/u],
    ['a proof beside a finding', `${screenAnswer('proof')}\n${screenAnswer(bug, good)}`, /^the answer is not one JSON object of at most 40 lines/u],
    ['the old lines', `SHOT: ${bug} | shots/total.png | hud:off\nVERIFY: ${bug} | reproduced`, /^the answer is not one JSON object/u],
    ['a pass beside an HTTP error', screenAnswer(bug, { ...good, pass: true, http_errors: ['500 GET /cart'] }), /^pass is true beside 1 errors or failed checks/u]]) {
    const held = await runnerEnds(io, message);
    assert.deepEqual([held.verdict, held.code], ['deny', 'runner-answer'], what);
    assert.match(held.reason, said, what);
  }
  const again = await runnerEnds(io, 'done', { stop_hook_active: true });
  assert.deepEqual([again.verdict, again.code], [undefined, 'runner-answer'], 'the same again ends the run: nothing is judged or kept');
  assert.equal((await captured(io, bug)).ended.code, 'runner-kept');
});

test('a finding\'s capture counts from a run on haiku alone here; a run that does not read keeps no mark: blocked, it goes on', async () => {
  const { io, plan, bug } = await findingWorld();
  for (const model of ['claude-sonnet-5-5', 'claude-opus-5-5']) {
    const held = (await captured(io, bug, {}, { model, id: `agent-${model}` })).ended;
    assert.deepEqual([held.verdict, held.code], ['deny', 'runner-model'], model);
    assert.match(held.reason, /^this run was on (sonnet|opus), and the screen runner runs on haiku, so nothing it captured is judged: say in notes that it must be started again with no model override, and end$/u);
  }
  const unread = (await captured(io, bug, {}, { unread: true, id: 'agent-u' })).ended;
  assert.deepEqual([unread.verdict, unread.code], ['deny', 'runner-unread'], 'its own shot at its own path, and still no mark: which model ran is not known');
  assert.match(unread.reason, new RegExp(`^${bug}: this run could not be read here, so the product cannot tell which model ran: no screenshot is marked as its own\\. Say so in notes and end; the session tells the person, and blocks the finding with why \\(atlasbound decisionbook bug verify ${bug} --result not-run --how browser --why [^)]*\\) or the person decides it \\(a decision of key finding\\.${bug}\\)$`, 'u'));
  assert.deepEqual((await captured(io, bug, {}, { unread: true, id: 'agent-u', more: { stop_hook_active: true } })).ended, { code: 'runner-unread' });
  assert.deepEqual(marked(io, plan), [], 'a failed reading is no pass: nothing was marked on any of these runs');
  assert.equal((await turnStops(io)).code, 'finding-evidence-missing', 'so the turn\'s end holds');
  await tried(io, bug, 'not-run', 'the screen runner\'s run cannot be read on this machine');
  assert.equal((await turnStops(io)).verdict, 'allow', 'the way on the record has: blocked, with why');
  const read = await findingWorld();
  assert.equal((await captured(read.io, read.bug)).ended.code, 'runner-kept');
  assert.deepEqual(Object.keys(stepRows(read.io, 'decisionbook.review').at(-1).codes), ['runner-kept'], 'on its own model: nothing more to say');
});

const UNMARKED = /total\.png: a screenshot no screen runner's run took: start the agent decisionbook-screen-runner with BUG: bug-[0-9a-f]+ on its first line/u;
// a finding a person sees, reproduced with a screenshot and an item the session kept itself through the verbs
async function selfKept() {
  const world = await findingWorld();
  await keepFile(world.io, world.bug, 'total.png', 'screen');
  await keepFile(world.io, world.bug, 'cart.log', 'in-app');
  await tried(world.io, world.bug, 'reproduced');
  return world;
}

test('a finding with only a screenshot the session kept itself is refused at every end, with the one sentence', async () => {
  const { io, plan, bug } = await selfKept();
  const held = await turnStops(io);
  assert.deepEqual([held.verdict, held.code], ['deny', 'finding-evidence-missing'], 'reproduced by the verbs alone: the try reads every line, the end does not');
  assert.match(held.reason, UNMARKED);
  assert.equal((held.reason.match(/total\.png/gu) ?? []).length, 1, 'one sentence: the file is no problem of its own beside it');
  assert.equal((await huntStops(io, 'VERDICT: PASS')).code, 'finding-evidence-missing', 'an agent\'s end too');
  await assert.rejects(verbs.bugIssue(io, { rest: [bug] }), (err) => err.code === 'issue-refused' && UNMARKED.test(err.message));
  await assert.rejects(verbs.bugCheck(io, { rest: [bug, wire({ number: 7, title: 'x', body: 'x', labels: ['bug'] })] }),
    (err) => err.code === 'issue-refused' && UNMARKED.test(err.message));
  const shown = await verbs.bugShow(io, { rest: [bug] });
  assert.match(shown.out.problems.join('\n'), UNMARKED);
  assert.match(shown.text, /total\.png: screen, step 1, \d+ bytes \(does not count: no screen runner's run took it\)\n/u);
  const page = io.fs.readText((await verbs.bugs(io, { rest: [plan] })).out.file);
  assert.match(page, /total\.png: not shown, it does not count: no screen runner&#39;s run took it\./u);
  assert.doesNotMatch(page, /<img [^>]*total\.png/u, 'the page shows no picture of it');
});

test('never by name: the session\'s own screenshot, named by a runner\'s answer, gets no mark; a shell call is no capture', async () => {
  const { io, plan, bug } = await selfKept();
  const named = (shots) => () => screenAnswer(bug, { shots, hud: HUD_OK, verify: 'reproduced' });
  // the run's transcript holds a shell call that names a script, as every run of these tests does: that is no screenshot
  const nothing = (await screenRun(io, { said: named(['total.png']) })).ended;
  assert.deepEqual([nothing.verdict, nothing.code], ['deny', 'finding-evidence-missing'], 'it saved nothing at its own path');
  assert.match(nothing.reason, new RegExp(`^no screenshot is at ${AT_PATH}, the one path this run was handed at its start`, 'u'));
  const elsewhere = (await screenRun(io, { bytes: RUN_SHOT, said: named(['total.png']) })).ended;
  assert.match(elsewhere.reason, new RegExp(`^total\\.png is not the path this run was handed: its screenshot is the file at ${AT_PATH}`, 'u'));
  const kept = (await screenRun(io, { bytes: RUN_SHOT, said: (file) => named([file])() })).ended;
  assert.match(kept.reason, new RegExp(`^${bug}: its record keeps no screenshot with the bytes of the file at ${AT_PATH}, the one path this run was handed: keep that file`, 'u'),
    'its own file, which it never kept: the session\'s line is no line of those bytes');
  assert.deepEqual(marked(io, plan), [], 'three runs, each naming or passing by the session\'s total.png: no mark');
  assert.equal((await turnStops(io)).code, 'finding-evidence-missing', 'and the turn\'s end still holds');
  const own = await screenRun(io, { bytes: RUN_SHOT, inRun: (file) => keepFile(io, bug, file, 'screen'), said: (file) => named([file])() });
  assert.equal(own.ended.code, 'runner-kept');
  const [line] = marked(io, plan);
  assert.deepEqual([marked(io, plan).length, `.atlasbound/shots/${line.file}`, line.sha256], [1, own.file, sha256(RUN_SHOT)],
    'the mark sits on the line of the bytes at the run\'s own path, and on no other');
  assert.equal((await turnStops(io)).verdict, 'allow');
  assert.match((await verbs.bugShow(io, { rest: [bug] })).text, /total\.png: screen, step 1, \d+ bytes \(does not count/u, 'the session\'s own still counts nowhere');
});

test('the path is the run\'s own, handed at its start: a run that was handed none, or another run\'s, marks nothing', async () => {
  const { io, plan, bug } = await selfKept();
  const answer = screenAnswer(bug, { shots: ['total.png'], hud: HUD_OK, verify: 'reproduced' });
  const refused = await runnerEnds(io, answer, runnerRan(io, 'agent-x', 'claude-haiku-5-5'));
  assert.deepEqual([refused.verdict, refused.code], ['deny', 'finding-evidence-missing']);
  assert.match(refused.reason, new RegExp(`^${bug}: this run was handed no path for its screenshot \\(its start did not reach the product\\), so no screenshot can be marked as its own: say so in notes and end; the session tells the person to run atlasbound update`, 'u'));
  assert.deepEqual(await runnerEnds(io, answer, { ...runnerRan(io, 'agent-x', 'claude-haiku-5-5'), stop_hook_active: true }),
    { code: 'finding-evidence-missing' }, 'the same again ends the run');
  const { shot } = await runnerBegins(io, 'agent-a');
  assert.match(shot, /^\.atlasbound\/shots\/[0-9a-f]{12}$/u);
  // the handed path is a file of the product's sealed store: the seal's one owner (kit) names it, with the drafts folder open as a
  // session has it, so no write tool or shell write of a session puts a file there (the port's gate asks this same function)
  const session = { ...io, sessionWrites: () => [DRAFTS] };
  assert.equal(sealedFile(session, resolveFrom(io.root, `${shot}.jpg`)), `${shot}.jpg`);
  assert.equal(sealedFile(session, resolveFrom(io.root, `${DRAFTS}run.cjs`)), null, 'where its script and its text items go is open to it');
  assert.notEqual((await runnerBegins(io, 'agent-a2')).shot, shot, 'a path of its own for every run');
  io.fs.writeAtomic(`${shot}.png`, RUN_SHOT);
  await keepFile(io, bug, `${shot}.png`, 'screen');
  const other = await runnerEnds(io, screenAnswer(bug, { shots: [`${shot}.png`], hud: HUD_OK, verify: 'reproduced' }), runnerRan(io, 'agent-b', 'claude-haiku-5-5'));
  assert.match(other.reason, /this run was handed no path for its screenshot/u, 'agent-a\'s path is not agent-b\'s');
  assert.deepEqual(marked(io, plan), []);
  assert.equal((await runnerEnds(io, screenAnswer(bug, { shots: [`${shot}.png`], hud: HUD_OK, verify: 'reproduced' }),
    runnerRan(io, 'agent-a', 'claude-haiku-5-5'))).code, 'runner-kept', 'its own run ends on it');
  assert.equal(marked(io, plan).length, 1);
  assert.equal((await turnStops(io)).verdict, 'allow', 'and a start row is nothing the turn\'s end tells');
});

test('a screenshot a run took that this machine could not read is said as that, at every end: never "start the runner again"', async () => {
  const { io, plan, bug } = await findingWorld();
  assert.equal((await captured(io, bug, {}, { unread: true, id: 'agent-u' })).ended.code, 'runner-unread');
  const CAUSE = new RegExp(`total\\.png: the screen runner's own run took it, but this machine cannot read that run, so the product cannot tell which model ran and the screenshot cannot be counted here: block the finding with that reason \\(atlasbound decisionbook bug verify ${bug} --result not-run --how browser --why "the screen runner's run cannot be read on this machine"\\) or ask the person to decide it \\(a decision of key finding\\.${bug}\\); starting the runner again changes nothing on this machine`, 'u');
  const held = await turnStops(io);
  assert.deepEqual([held.verdict, held.code], ['deny', 'finding-evidence-missing']);
  assert.match(held.reason, CAUSE);
  assert.doesNotMatch(held.reason, /start the agent|no screen runner's run took/u, 'the run took it: the sentence never sends the session to the runner again');
  assert.match((await huntStops(io, 'VERDICT: PASS')).reason, CAUSE, 'an agent\'s end says the same');
  io.session = 's1'; // the verbs of the session that started that run
  const shown = await verbs.bugShow(io, { rest: [bug] });
  assert.match(shown.out.problems.join('\n'), CAUSE);
  assert.match(shown.text, /total\.png: screen, step 1, \d+ bytes \(does not count: this machine cannot read the screen runner's run that took it\)\n/u);
  await assert.rejects(verbs.bugIssue(io, { rest: [bug] }), (err) => err.code === 'issue-refused' && CAUSE.test(err.message));
  assert.match(io.fs.readText((await verbs.bugs(io, { rest: [plan] })).out.file),
    /total\.png: not shown, it does not count: this machine cannot read the screen runner&#39;s run that took it\./u);
  // by the bytes at that run's path, never by a name: the session's own bytes under the same name keep the other sentence
  io.fs.writeAtomic('total.png', PNG);
  await keepFile(io, bug, 'total.png', 'screen');
  const own = await turnStops(io, { stop_hook_active: true });
  assert.match(own.reason, UNMARKED);
  assert.doesNotMatch(own.reason, /cannot read that run/u);
  await tried(io, bug, 'not-run', 'the screen runner\'s run cannot be read on this machine');
  assert.equal((await turnStops(io)).verdict, 'allow', 'the way on the sentence names');
});

test('an unread run\'s screenshot is said as that where the run ended naming none and its agent then ran again on a new path', async () => {
  const { io, bug } = await findingWorld();
  // the run saves its screenshot at its path and keeps it, then ends blocked, naming no screenshot: its stop refuses nothing
  const first = await screenRun(io, { id: 'agent-u', bytes: RUN_SHOT, unread: true,
    inRun: async () => {
      io.fs.writeAtomic('total.png', RUN_SHOT);
      await keepFile(io, bug, 'total.png', 'screen');
      await tried(io, bug, 'not-run', 'the cart page answers 401 after the sign-in');
    },
    said: () => screenAnswer(bug, { end: 'blocked', verify: 'not-run' }) });
  assert.notEqual(first.ended.code, 'runner-unread', 'a run that keeps nothing by its answer is not refused for its model');
  io.session = 's1';
  const COUNTS_NOT = /total\.png: screen, step 1, \d+ bytes \(does not count: this machine cannot read the screen runner's run that took it\)\n/u;
  assert.match((await verbs.bugShow(io, { rest: [bug] })).text, COUNTS_NOT, 'said of its file from that stop on, whatever its answer named');
  // the same agent runs again: a new path, where it saves nothing; it ends reproduced, naming the screenshot of its run before
  const again = await screenRun(io, { id: 'agent-u', unread: true,
    inRun: async () => {
      await keepFile(io, bug, 'cart.log', 'in-app');
      await tried(io, bug, 'reproduced');
    },
    said: () => screenAnswer(bug, { shots: [first.file], hud: HUD_OK, verify: 'reproduced' }) });
  assert.equal(again.ended.code, 'runner-unread');
  const held = await turnStops(io, { stop_hook_active: true });
  assert.equal(held.code, 'finding-evidence-missing');
  assert.match(held.reason, /total\.png: the screen runner's own run took it, but this machine cannot read that run/u);
  assert.doesNotMatch(held.reason, /start the agent|no screen runner's run took/u, 'never sent to the runner again for a file a run took');
  // a run that was cut before its stop (its turns ran out) left its screenshot at its path: the agent's next run says it too
  const cut = await findingWorld();
  const path = `${(await runnerBegins(cut.io, 'agent-c')).shot}.png`;
  cut.io.fs.writeAtomic(path, RUN_SHOT);
  cut.io.fs.writeAtomic('total.png', RUN_SHOT);
  await keepFile(cut.io, cut.bug, 'total.png', 'screen');
  await screenRun(cut.io, { id: 'agent-c', unread: true, said: () => screenAnswer(cut.bug, { end: 'blocked', verify: 'not-run' }),
    inRun: () => tried(cut.io, cut.bug, 'not-run', 'the cart page answers 401 after the sign-in') });
  cut.io.session = 's1';
  assert.match((await verbs.bugShow(cut.io, { rest: [cut.bug] })).text, COUNTS_NOT, 'every path its agent was handed, not the last alone');
});

test('only the screen runner\'s stop sets the mark: the verb never does, and a marked line is not written again', async () => {
  const { io, plan, bug } = await selfKept();
  const lines = () => planRecords(io, plan).filter((r) => r.t === 'evidence' && r.kind === 'screen');
  await verbs.bugEvidence(io, { rest: [bug], flags: { file: 'total.png', kind: 'screen', step: '1', runner: true, by: 'decisionbook-screen-runner' } });
  assert.deepEqual(lines().map((r) => r.runner), [undefined, undefined], 'whatever the verb is handed');
  await assert.rejects(added(io, plan, { ...lines()[0], runner: true }), (err) => /evidence/u.test(err.message), 'and no session writes the line itself');
  const own = await screenRun(io, { bytes: RUN_SHOT, inRun: (file) => keepFile(io, bug, file, 'screen'),
    said: (file) => screenAnswer(bug, { shots: [file], hud: HUD_OK, verify: 'reproduced' }) });
  assert.equal(own.ended.code, 'runner-kept');
  assert.deepEqual(lines().map((r) => [r.runner, r.sha256 === sha256(RUN_SHOT)]), [[undefined, false], [undefined, false], [undefined, true], [true, true]],
    'the line of the run\'s own bytes, written again with the mark; the session\'s lines never');
  assert.equal((await runnerEnds(io, screenAnswer(bug, { shots: [own.file], hud: HUD_OK, verify: 'reproduced' }),
    runnerRan(io, 'agent-r1', 'claude-haiku-5-5'))).code, 'runner-kept');
  assert.equal(marked(io, plan).length, 1, 'a marked line is not written again');
});

test('no dead end for a screenshot no runner took: dropped or blocked it goes on; after three refusals the person is asked', async () => {
  const dropped = await selfKept();
  await tried(dropped.io, dropped.bug, 'not-reproduced');
  assert.equal((await turnStops(dropped.io)).verdict, 'allow', 'dropped');
  const blocked = await selfKept();
  await tried(blocked.io, blocked.bug, 'not-run', 'no browser tool starts in this session');
  assert.equal((await turnStops(blocked.io)).verdict, 'allow', 'blocked with why');
  const { io, bug } = await selfKept();
  for (const turn of [1, 2, 3]) assert.equal((await turnStops(io, { stop_hook_active: turn > 1 })).code, 'finding-evidence-missing', `turn ${turn}`);
  assert.equal((await turnStops(io, { last_assistant_message: 'I will go on.' })).code, 'finding-ask-person');
  assert.equal((await turnStops(io, { last_assistant_message: `No screen runner starts here for ${bug}: shall I drop it or block it?` })).code, 'finding-asked');
  const quiet = await findingWorld();
  const none = (await verbs.bugAdd(quiet.io, { rest: [quiet.plan, wire({ ...FINDING, surface: 'none', steps: [{ text: 'Run the nightly export' }],
    unseen: 'the total is only written to the nightly export' })] })).out.bug;
  await tried(quiet.io, quiet.bug, 'not-run', 'no browser tool starts in this session');
  await keepFile(quiet.io, none, 'cart.log', 'log');
  await keepFile(quiet.io, none, 'total.png', 'screen');
  await tried(quiet.io, none, 'reproduced');
  assert.equal((await turnStops(quiet.io)).verdict, 'allow', 'a bug with no screen asks no runner, whatever files it keeps');
});

test('a finding left open is refused; blocked with why goes on', async () => {
  const { io, plan, bug } = await findingWorld({ ready: true });
  committedAs(io, 'c1', 'b\n');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, io);
  const open = await closeAnswer(io, plan);
  assert.equal(open[0], 'close-findings-open');
  assert.match(open[1], new RegExp(`${bug} \\[open\\] The cart total[^;]*decision of key finding\\.${bug}`, 'u'));
  await tried(io, bug, 'not-run', 'the test user with the cart role is missing');
  // a plan that writes no end-to-end tests: a test line naming a finding is not judged as a known failure
  committedAs(io, 'c2', `test('${bug} stays fixed', () => {})\n`, 'test/export.test.js');
  io.state.diff = ['--- /dev/null', '+++ b/test/export.test.js', '@@ -0,0 +1 @@', `+test('${bug} stays fixed', () => {})`].join('\n');
  await handlers.check({ hook_event_name: 'PostToolUse', session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test -- export' } }, io);
  assert.equal(await closeAnswer(io, plan), null);
});
