// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The package is THE DecisionBook: its hooks, its texts, who answered, what it protects.
// Black box: the public entry, its published manifest and texts, kit's fake io. Every [I-n] names an invariant of this package.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { verbs, handlers } = require('@atlasbound/decisionbook');
const { READING, bookWorld: world, begin, added, recordsFor, readyOne, leavesOthers, unmetOf, editEvent, writeConfig, textOf, planTextOf, logFile } = require('./world.cjs');

const PKG = path.dirname(require.resolve('@atlasbound/decisionbook'));

test('[I-13] who, when and why on every answer; an AI assumption is its own record and never a person\'s answer',
  async () => {
  const io = world();
  const id = await begin(io);
  for (const record of recordsFor('normal', ['src/report/**']).filter((r) => r.t !== 'confirm')) await added(io, id, record);
  await added(io, id, { t: 'question', q: 'Q9', text: 'keep the old column?', decides: 'report.export.column', whyNotCode: 'a customer rule', blocking: true });
  await added(io, id, { t: 'decision', key: 'report.export.column', value: 'keep', why: 'seems safe', whose: 'assumed', answers: 'Q9', effect: ['check:AC-2'] });
  await added(io, id, { t: 'assumption', text: 'nobody reads the old column', why: 'no reader found by grep', changes: 'nothing-seen', q: 'Q9' });
  assert.deepEqual(await unmetOf(io, id), ['ready-open-question', 'ready-no-confirm'], 'neither the AI\'s decision nor its assumption answers for a person');
  await added(io, id, { t: 'decision', key: 'report.export.column', value: 'drop', why: 'the BI team moved off it', whose: 'person', answers: 'Q9',
    effect: ['check:AC-2'] });
  await assert.rejects(added(io, id, { t: 'confirm', by: 'ai', said: 'looks good' }), { code: 'confirm-by-person' });
  await added(io, id, { t: 'confirm', by: 'Amy', said: 'yes' }); // the last row: the plan is READY, frozen
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/other/extra.js', why: 'grew after the yes' });
  await added(io, id, { t: 'item', kind: 'step', order: 9, file: 'src/other/extra.js', change: 'the extra column', verify: 'AC-2' });
  assert.deepEqual(await unmetOf(io, id), [], 'the yes holds for the plan it saw and for what the READY plan grew by since');
  const readies = () => io.fs.readText(`.decisionbook/${id}.jsonl`).trim().split('\n').map((line) => JSON.parse(line)).filter((r) => r.t === 'ready');
  assert.deepEqual(readies().map((r) => r.scope), [['src/report/**']], 'a READY plan that holds is told, never stored again');
  await added(io, id, { t: 'confirm', by: 'Amy', said: 'yes, with extra.js' });
  assert.equal((await verbs.ready(io, { rest: [id] })).out.code, 'plan-ready');
  assert.deepEqual(readies().map((r) => r.scope), [['src/report/**'], ['src/report/**', 'src/other/extra.js']], 'a newer yes: READY once more, with what it saw');
  const lines = io.fs.readText(`.decisionbook/${id}.jsonl`).trim().split('\n').map((line) => JSON.parse(line));
  assert.ok(lines.filter((r) => r.t === 'decision').every((r) => r.by && r.why && /^2026-/.test(r.at)), 'who, why and when on every decision');
  const said = (await verbs.resume(io, { rest: [] })).text;
  assert.match(said, /\n- report\.export\.column = drop \(the BI team moved off it; by Amy, 2026-11-02\)\n/);
  assert.match(said, /assumed by the AI, not a person's answer:\n- nobody reads the old column \(no reader found by grep\)/);
  assert.match(said, /confirmed by Amy: yes, with extra\.js/);
  const ai = await begin(io, { title: 'AI answers only' });
  for (const record of recordsFor('normal', ['src/report/**'], '.ai').map((r) => (r.t === 'decision' ? { ...r, whose: 'assumed' } : r))) await added(io, ai, record);
  await leavesOthers(io, ai);
  assert.deepEqual(await unmetOf(io, ai), ['ready-open-question', 'ready-answers'], 'questions the AI answered itself are not a person\'s answers');
});

test('[I-13] a yes holds for the plan it saw: a draft that grew after it, a READY plan a danger path joined, need a new yes', async () => {
  const io = world();
  const draft = await begin(io, { title: 'Yes before the plan grew' });
  const records = recordsFor('normal', ['src/report/**'], '.grew');
  const bare = (r) => (r.id === 'AC-1' ? { t: 'check', id: 'AC-1', text: r.text, how: 'e2e' } : r); // no command yet: a draft at the yes
  for (const record of records.map(bare)) await added(io, draft, record);
  assert.deepEqual(await unmetOf(io, draft), ['ready-no-command'], 'the yes is on record');
  await added(io, draft, { t: 'link', rel: 'plans', to: 'file:src/other/extra.js', why: 'grew after the yes' });
  const filled = await added(io, draft, { t: 'check', id: 'AC-3', text: 'the export runs', command: 'npm test -- export' });
  assert.deepEqual([filled.out.state.ready, filled.out.state.unmet.map((u) => u.code)], [false, ['ready-no-confirm']],
    'no READY was made: the yes was given to a smaller plan, and nothing froze it');
  const { id } = await readyOne(io, { title: 'Frozen one' });
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/other/more.js', why: 'grew under READY' });
  assert.deepEqual(await unmetOf(io, id), [], 'a READY plan\'s yes covers a plain file it grew by');
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/db/schema.sql', why: 'the export needs a column' });
  const res = await verbs.ready(io, { rest: [id] });
  const row = res.out.unmet.find((u) => u.code === 'ready-no-confirm');
  assert.deepEqual([res.out.ready, res.out.level.level, row && row.yesFor], [false, 'critical', ['src/db/schema.sql']],
    'a danger path joined after the yes: the yes no longer holds, and the plan is read at the level code decides again');
  assert.match(res.text, /\n {2}the yes on record came before these danger paths joined the plan: src\/db\/schema\.sql: show the person and ask; their yes is needed again\n/);
});

test('[I-15] a danger zone is guarded even outside protect; a danger or schema file needs a READY plan of critical level', async () => {
  const io = world();
  writeConfig(io, { protect: ['src/**'], danger: ['ops/**'] });
  assert.equal((await handlers.preEdit(editEvent('ops/run.sh'), io)).code, 'plan-none');
  const { id } = await readyOne(io);
  assert.equal((await handlers.preEdit(editEvent('src/report/a.js'), io)).code, 'gate-in-scope');
  const hard = await handlers.preEdit(editEvent('src/report/db/schema.sql'), io);
  assert.deepEqual([hard.verdict, hard.code, hard.plan], ['deny', 'plan-not-critical', id]);
  assert.match(hard.reason, /plan-not-critical: src\/report\/db\/schema\.sql: .*critical/);
});

test('[I-16] at a prompt, /resume-handoff adds DecisionBook\'s shared part, and a task prompt with no READY plan is nudged', async () => {
  const io = world();
  const prompt = (text) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: text }, io);
  writeConfig(io, { protect: ['src/**'] });
  const nudge = await prompt('please make the export stream its rows instead of buffering');
  assert.deepEqual([nudge.code, /^write this JSON with your Write tool \(it makes the folder; no shell write\) to \.atlasbound\/drafts\/[0-9a-f]{12}\/new\.json:\n\{/m.test(textOf(nudge))], ['prompt-nudge', true], 'the plan pack\'s calls (as fill-in JSON)');
  for (const text of ['ok', '/decisionbook export', '/handoff']) assert.equal((await prompt(text)).code, 'prompt-passed', text);
  const { id } = await readyOne(io);
  await added(io, id, { t: 'question', q: 'Q7', text: 'a cap on rows?', decides: 'report.export.cap', whyNotCode: 'a product rule', blocking: false });
  const resumed = await prompt('/resume-handoff');
  assert.equal(resumed.code, 'prompt-resume');
  assert.match(textOf(resumed),
    new RegExp(`^## DecisionBook's shared part\\nPlan ${id} READY[^]*settled, do not re-ask[^]*report\\.export\\.rule1 = v1[^]*open questions:\\n- Q7: a cap on rows\\?`));
  assert.equal((await prompt('please make the export stream its rows instead of buffering')).code, 'prompt-passed', 'a READY plan needs no nudge');
});

test('[I-13] an assumption that changes an outcome, or does not say, is the person\'s to decide; an older one still reads', async () => {
  const io = world({ files: { 'src/report/export.js': 'x\n' } });
  const id = await begin(io);
  const guess = { t: 'assumption', text: 'halves round up', why: 'the usual way' };
  const refusal = (record) => added(io, id, record).then(() => null, (err) => err);
  for (const record of [guess, { ...guess, changes: 'outcome' }, { ...guess, changes: 'outcome', q: 'Q1' }]) {
    const { code, message } = await refusal(record);
    assert.deepEqual([code, message.includes('send it as a question to the person, with your proposal')], ['assumption-outcome', true], message);
  }
  assert.equal((await refusal({ ...guess, changes: 'maybe' })).message, 'record-invalid: nothing written: assumption.changes is not one of outcome, nothing-seen', 'its form first');
  assert.ok((await refusal(guess)).message.includes('does not say whether it does ("changes")'), 'the refusal names the field it lacks');
  assert.equal(await refusal({ ...guess, text: 'one helper holds the sum', changes: 'nothing-seen' }), null);
  // it is said back with the yes the plan still lacks, so that one a person must decide becomes a question before that yes
  const lacking = (await verbs.ready(io, { rest: [id] })).text;
  assert.ok(lacking.includes('their yes would take these choices of yours with it, unasked: "one helper holds the sum"'), lacking);
  // one that stands in for a question: only once the person put it off
  await added(io, id, { t: 'question', q: 'Q1', text: 'How do halves round?', decides: 'report.halves', whyNotCode: 'a money rule', blocking: true });
  assert.equal((await refusal({ ...guess, changes: 'outcome', q: 'Q1' })).code, 'assumption-outcome');
  await added(io, id, { t: 'later', answers: 'Q1', said: 'we talk about it later' });
  assert.equal(await refusal({ ...guess, changes: 'outcome', q: 'Q1' }), null);
  io.fs.append(logFile(id), `${JSON.stringify({ ...guess, text: 'written before the field', at: '2026-11-02T06:30:00.000Z' })}\n`);
  for (const text of [(await verbs.show(io, { rest: [id, 'assumptions'] })).text, (await verbs.resume(io, { rest: [] })).text]) assert.ok(!text.includes('could not be read'), text);
  assert.ok((await verbs.show(io, { rest: [id, 'assumptions'] })).text.includes('written before the field'));
});

test('a task prompt names the protected paths and says any other file needs no plan; one naming only such hears no more', async () => {
  const io = world({ files: { 'README.md': '# Shop\n', 'docs/use.md': 'x\n', '.github/ci.yml': 'x\n', 'src/cart.js': 'x\n' } });
  const prompt = (text) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: text }, io);
  const ASKS = 'please change the title in';
  const ASKED_FIRST = 'In any file, before you edit: a rule the code cannot answer and a person must decide (what a user, a customer or an operator sees, pays or loses), or reversing a rule the code, its comments or an issue name as someone\'s, is asked first, with what each option gives; edit nothing until they answer.';
  const planAsked = (out) => ['decisionbook new', 'READY there needs', 'in this order:'].some((said) => textOf(out).includes(said));
  assert.equal(textOf(await prompt(`${ASKS} README.md`)), ASKED_FIRST, 'nothing protected: no word of a plan or of a protected file');
  writeConfig(io, { protect: ['src/**', 'test/**'], danger: ['ops/**'] });
  const SCOPE = `DecisionBook: protected here: src/**, test/**, ops/**; an edit there needs a READY plan. Any other file needs no plan: edit it directly. ${ASKED_FIRST}`;
  for (const file of ['README.md', 'docs/use.md', '.github/ci.yml']) {
    const free = await prompt(`${ASKS} ${file}`);
    assert.deepEqual([free.code, textOf(free).split('\n')[0], planAsked(free)], ['prompt-passed', SCOPE, false], file);
  }
  // the rule of whose words a decision holds, which such a message leaves out, comes with the call that opens a plan, once a context
  io.session = 's1';
  const RULED = 'Whose words a decision holds: one rule';
  const ruled = async () => (await verbs.pack(io, { rest: ['src/cart.js'] })).text.includes(RULED);
  assert.deepEqual([await ruled(), await ruled()], [true, false]);
  io.session = 's2';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's2', prompt: `${ASKS} README.md` }, io);
  const direct = await verbs.create(io, { rest: [JSON.stringify({ title: 'Cart', why: 'w', kind: 'refactor', level: 'micro', records: [READING] })] });
  assert.ok(direct.text.includes(RULED), 'a new with no pack before it');
  io.fs.remove(logFile(direct.out.id));
  io.session = undefined;
  for (const text of [`${ASKS} src/cart.js`, `${ASKS} README.md and src/cart.js`, 'please round the total of a cart']) {
    const asked = await prompt(text);
    assert.deepEqual([asked.code, textOf(asked).split('\n')[0], planAsked(asked)], ['prompt-nudge', SCOPE, true], text);
    assert.ok(textOf(asked).includes('\nIf this changes a protected file, in this order:'), 'the way to a plan is said for a protected file alone');
  }
  assert.equal(planTextOf(await handlers.session({ hook_event_name: 'SessionStart', source: 'startup', session_id: 's1' }, io)),
    'No plan on this branch. Before an edit of a protected file: one `atlasbound decisionbook new`.', 'the start asks a plan of a protected file alone');
  await begin(io); // the draft of this session: its rest is asked, and still only of protected files
  const drafted = await prompt(`${ASKS} README.md`);
  assert.deepEqual([drafted.code, textOf(drafted).split('\n')[0]], ['prompt-earlier', SCOPE]);
  writeConfig(io, { protect: Array.from({ length: 90 }, (_, i) => `services/part-${i}/**`) });
  assert.ok(textOf(await prompt(`${ASKS} README.md`)).includes('~ (all: atlasbound protect); an edit there needs'), 'a cut list says where it is whole');
});

test('[I-5] an unprotected file is never stopped, whatever plan the branch holds; a protected one only in its READY plan', async () => {
  const io = world({ files: { 'README.md': 'x\n', 'src/report/export.js': 'x\n', 'src/cart.js': 'x\n' } });
  writeConfig(io, { protect: ['src/**'] });
  const says = () => Promise.all(['README.md', 'src/report/export.js', 'src/cart.js']
    .map(async (file) => (await handlers.preEdit(editEvent(file), io)).verdict));
  assert.deepEqual(await says(), ['allow', 'deny', 'deny'], 'no plan');
  const { id } = await readyOne(io);
  assert.deepEqual(await says(), ['allow', 'allow', 'ask'], 'READY');
  io.fs.append(logFile(id), `${JSON.stringify({ t: 'aside', by: 'Amy', said: 'set it aside', at: '2026-11-02T07:00:00.000Z' })}\n`);
  assert.deepEqual(await says(), ['allow', 'deny', 'deny'], 'set aside');
  const draft = await begin(io, { title: 'Totals are rounded' });
  await added(io, draft, { t: 'link', rel: 'plans', to: 'file:src/cart.js', why: 'the total' });
  assert.deepEqual(await says(), ['allow', 'deny', 'deny'], 'a draft');
  io.state.changed = [logFile('torn')];
  io.fs.writeAtomic(logFile('torn'), '<<<<<<< HEAD\n');
  assert.deepEqual(await says(), ['allow', 'deny', 'deny'], 'a plan file that does not read');
});

test('[I-17] protect: candidates are tracked files by kit\'s roles and a root entry file; each answer keeps its door, no time',
  async () => {
  const io = world({ tracked: ['src/a.js', 'src/b/c.py', 'test/a.test.js', 'README.md', 'docs/x.md', 'main.go'] });
  const listed = await verbs.protect(io, {});
  assert.deepEqual(listed.out.candidates, [{ glob: 'main.go', files: 1, testFiles: 0, total: 1 },
    { glob: 'src/**', files: 2, testFiles: 0, total: 2 }, { glob: 'test/**', files: 1, testFiles: 1, total: 1 }]);
  assert.deepEqual([listed.out.leftOut, listed.out.leftOutLine], [[], null]);
  assert.deepEqual([listed.out.answer, listed.out.current], [null, null]);
  const quiet = await handlers.session({ hook_event_name: 'SessionStart', source: 'startup' }, io);
  assert.deepEqual([quiet.code, /protects nothing[^]*atlasbound protect/.test(textOf(quiet))], ['session-unprotected', true]);
  const source = await verbs.protect(io, { flags: { source: true } });
  assert.match(source.text, /protected paths: main\.go, src\/\*\*, test\/\*\*/);
  const config = JSON.parse(io.fs.readText('.decisionbook/config.json'));
  assert.deepEqual([config.protect, config.answer], [['main.go', 'src/**', 'test/**'], { answer: 'source', door: 'protect-command' }]);
  await verbs.protect(io, { rest: ['docs/**,main.go'], door: 'setup-terminal', asksSources: true });
  assert.deepEqual(JSON.parse(io.fs.readText('.decisionbook/config.json')).protect, ['main.go', 'src/**', 'test/**', 'docs/**']);
  await assert.rejects(verbs.protect(io, { flags: { none: true } }), { code: 'protect-person' },
    'no terminal, no person to ask: taking protection away is refused');
  const asked = [];
  const typed = (answer) => async (info) => {
    asked.push(info);
    return answer;
  };
  for (const answer of [false, 'yes']) {
    await assert.rejects(verbs.protect(io, { flags: { none: true }, ask: typed(answer) }), { code: 'protect-person' }, 'only the typed phrase');
  }
  assert.equal(JSON.parse(io.fs.readText('.decisionbook/config.json')).protect.length, 4, 'a refusal writes nothing');
  await verbs.protect(io, { flags: { none: true }, ask: typed(true) }); // the root's question answers whether the phrase was typed
  assert.equal(asked[0], 'this takes protection away from main.go, src/**, test/**, docs/**: an AI session may then edit them with no plan');
  assert.deepEqual([JSON.parse(io.fs.readText('.decisionbook/config.json')).protect, JSON.parse(io.fs.readText('.decisionbook/config.json')).answer.door],
    [[], 'protect-terminal']);
  assert.equal((await handlers.preEdit(editEvent('src/a.js'), io)).code, 'gate-off');
  assert.match((await verbs.notice(io, {})).text, /protected paths: none, as a person answered[^]*atlasbound protect/);
  await assert.rejects(verbs.protect(world({ tracked: ['README.md'] }), { flags: { source: true } }), { code: 'protect-refused' });
  await assert.rejects(verbs.protect(io, { rest: ['**'] }), (err) => err.code === 'protect-refused' && /whole repository/.test(err.message));
  assert.deepEqual(JSON.parse(io.fs.readText('.decisionbook/config.json')).protect, [], 'a refusal writes nothing');
});

test('[I-18] the manifest declares its hooks and its commands, and the texts research first',
  async () => {
  const { atlasbound: manifest } = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
  assert.deepEqual(manifest.hooks.map((h) => [h.event, h.handler]), [['SessionStart', 'session'], ['UserPromptSubmit', 'prompt'], ['PreToolUse', 'preEdit'],
    ['PostToolUse', 'postEdit'], ['PostToolUse', 'recall'],
    ['PreToolUse', 'preShell'], ['SessionStart', 'start'], ['Stop', 'stop'], ['PostModelSwitch', 'model'], ['PostToolUse', 'check'],
    ['PostToolUseFailure', 'check'], ['PostToolUse', 'skill'], ['SubagentStart', 'reviewStart'], ['SubagentStop', 'reviewStop'], ['PostToolUse', 'browser'],
    ['PostToolUse', 'called'], ['PostToolUseFailure', 'called']]);
  assert.deepEqual(manifest.hooks.slice(5).map((h) => h.matcher), ['Bash|PowerShell', null, null, null, 'Bash|PowerShell', 'Bash|PowerShell', '^Skill$', '^decisionbook-(review|bug-hunt|bug-hunt-lens|screen-runner)$', '^decisionbook-(review|bug-hunt|bug-hunt-lens|screen-runner)$',
    '^mcp__.*(playwright|chrome|browser).*$', '^(mcp__(?!atlasbound).*|WebFetch|Bash|PowerShell)$', '^(mcp__(?!atlasbound).*|WebFetch|Bash|PowerShell)$'],
    'the shell tools and what a look in a source goes through, never our own servers, so the port is not spawned on every tool call');
  assert.ok(manifest.hooks.every((h) => typeof handlers[h.handler] === 'function'));
  [2, 3].forEach((i) => assert.deepEqual(manifest.hooks[i].matcher.split('|').sort(), ['Edit', 'MultiEdit', 'NotebookEdit', 'Write']));
  assert.deepEqual(manifest.hooks[4].matcher.split('|').sort(), ['Edit', 'MultiEdit', 'NotebookEdit', 'Read', 'Write'],
    'a read is a first touch, the gate never sees one');
  assert.deepEqual(manifest.commands.map((c) => c.dest), ['.claude/commands/decisionbook.md', '.claude/commands/decide.md', '.claude/commands/resume-handoff.md',
    '.claude/commands/resume-handoff.md', '.claude/commands/sources.md', '.claude/commands/analytics.md', '.claude/agents/decisionbook-review.md',
    '.claude/agents/decisionbook-bug-hunt.md', '.claude/agents/decisionbook-bug-hunt-lens.md', '.claude/skills/decisionbook-hunt/SKILL.md',
    '.claude/skills/decisionbook-browser-proof/SKILL.md', '.claude/skills/decisionbook-e2e/SKILL.md', // the hunt's lens worker and its two
    // skills: the hunt used, not only named; the e2e method's writing skill
    '.claude/skills/decisionbook-issue/SKILL.md', // the issue format's skill, loaded before a finding's issue opens
    '.claude/skills/decisionbook-contracts/SKILL.md', // the contracts skill: find, add and test the contracts of a module
    '.claude/agents/decisionbook-screen-runner.md']); // the screen runner: the one agent that drives a screen, one capture per launch
  assert.deepEqual(manifest.commands.slice(2, 4).map((c) => [c.src, c.with, c.without]),
    [['commands/resume-handoff.md', 'handoff', undefined], ['commands/resume-handoff-alone.md', undefined, 'handoff']], '/resume-handoff: one file beside Handoff, one without it');
  const texts = manifest.commands.map((c) => fs.readFileSync(path.join(PKG, c.src), 'utf8'));
  const runs = texts.join('\n').match(/`[^`\n]*`/g).map((s) => s.slice(1, -1)).filter((s) => /^(atlasbound|node|npx|bash|sh) /.test(s));
  assert.ok(runs.length > 8 && runs.every((cmd) => /^atlasbound (decisionbook|protect|analytics|sources)\b/.test(cmd)), runs.join('\n'));
  const [plan] = texts;
  assert.ok(plan.includes('**The yes is a message of its own.**') && plan.includes('"changes":"<nothing-seen | outcome>"'), plan);
  // the records the pack's two calls carry are shaped there once (`decisionbook plan`), never a second copy here
  for (const word of [/Research first, zero questions/, /A `new` with no research is refused/, /"decides":/, /"whyNotCode":/, /`"effect"`/,
    /"settles":/, /`git log`/, /only points you at a file to open/, /small fix/, /normal work/, /critical work/, /atlasbound decisionbook plan <path\|words>/,
    /one per shell call/]) assert.match(plan, word);
  // the research steps by name, every question at once and none offered as a whole, the colleague, the freeze
  for (const word of [/the issue or task thread, read whole/, /past plans of the area/, /a sideways search/, /Ask every open question in one message/,
    /do not offer to take your proposals as a whole/,
    /Who answers/, /"to":"<who>"/, /READY is the freeze/]) assert.match(plan, word);
  assert.doesNotMatch(plan, /"t":"resume"|"kind":"gap"|earlier session/, 'no resume call and no gap record is asked of a session');
  assert.doesNotMatch(plan, /"t":"confirm"|"kind":"step"|"rel":"plans"/, 'no second copy of a shape the pack hands');
});

test('the /decisionbook command\'s last step closes after the person\'s commit, and the record is a commit of its own', () => {
  const last = fs.readFileSync(path.join(PKG, 'commands', 'decisionbook.md'), 'utf8').split('\n').filter((l) => /^\d+\. /.test(l)).at(-1);
  assert.match(last, /^9\. When the work is done and the person has committed it, on the branch it is committed on .*`atlasbound decisionbook close <id>` .*for the plan record alone/);
  assert.doesNotMatch(last, /before its commit|--amend/);
});
