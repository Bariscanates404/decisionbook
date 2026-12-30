// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The review step (ADR I-42): the review agent is handed the plan's pack at its start; its answer is read from its last message and the
// product alone writes the review record (one a session sends is refused); close waits for a pass on the tree it ships for each agent's
// step its method names, and for the person's own words for a person's step.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { handlers, verbs } = require('@atlasbound/decisionbook');
const { keptFinding, bookWorld, readyOne, writeConfig, refusedWith, planRecords, closeAnswer, stepRows, starting, added, committedAs, logFile } = require('./world.cjs');
const { SPEC, e2eWorld, e2ePlan, READY_E2E, thrice, ASSERT, KEPT, e2eAnswer } = require('./e2e-world.cjs');

const FILE = 'src/report/export.js';
const REVIEWED = `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'reviewed', title: 'Reviewed', extends: 'standard',
  review: [{ step: 'decisions-diff', by: 'agent', model: 'opus', effort: 'high', rounds: 2 }] })}\n`;
const agent = { session_id: 's1', agent_type: 'decisionbook-review' };
const ends = (io, message) => handlers.reviewStop({ hook_event_name: 'SubagentStop', ...agent, last_assistant_message: message }, io);

test('[I-42] the review agent gets the plan at its start; its answer is the product\'s record; close waits for a pass there', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': REVIEWED } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...agent }, io)).context;
  assert.match(pack, /decision report\.export\.rule1 = v1/u);
  assert.match(pack, /review focus, decisions no check names: report\.export\.rule1, report\.export\.rule2, report\.export\.rule3/u);
  committedAs(io, 'c1', 'b\n');
  assert.match((await closeAnswer(io, id))[1], /^close-unreviewed: [^:]+: 1 decisions-diff by agent \(start it with model opus, effort high: a run below them is no pass\)$/u);
  assert.equal((await refusedWith(io, id, { t: 'review', step: 'decisions-diff', by: 'agent', verdict: 'pass' }))[0], 'record-verb-only');
  assert.equal((await ends(io, 'Looks fine to me.')).code, 'review-unread', 'no VERDICT line: nothing kept');
  assert.equal((await ends(io, 'FINDING: IMPORTANT | decision | src/report/export.js:1 | rounds half down | 1.005\n'
    + 'DECISION: report.export.rule1 | broken\nVERDICT: FIX')).code, 'review-fix');
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed', 'a fix is no pass');
  assert.equal((await ends(io, 'DECISION: report.export.rule1 | kept\nVERDICT: PASS')).code, 'review-pass');
  committedAs(io, 'c2', 'c\n'); // work after the pass: it read the tree before it
  assert.equal((await closeAnswer(io, id))[0], 'close-unreviewed');
  await ends(io, 'VERDICT: PASS');
  assert.equal(await closeAnswer(io, id), null);
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.verdict, r.important, r.family]),
    [['fix', 1, 'unread'], ['pass', 0, 'unread'], ['pass', 0, 'unread']]);
  io.state.changed = [logFile(id)]; // no commit holds the close yet: more work under it is reviewed as before it
  committedAs(io, 'c3', 'd\n');
  assert.ok((await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...agent }, io)).context?.includes('decision report.export.rule1 = v1'), 'the agent gets that plan at its start');
  assert.ok((await verbs.review(io, { rest: [id] })).text.includes('decisions-diff'), 'and `review` lists its step');
  assert.deepEqual([(await closeAnswer(io, id))?.[0], (await ends(io, 'VERDICT: PASS')).code, await closeAnswer(io, id)],
    ['close-unreviewed', 'review-pass', null]);
});

test('[I-42] where git holds no more the commit the plan began at, the pack says that the committed work cannot be named', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': REVIEWED } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
  await readyOne(io, { plans: ['src/report/**'] });
  Object.assign(io.git, { commits: async () => null, changedSince: async () => null }); // the port's answer for a base this clone lacks
  io.state.changed = [FILE];
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...agent }, io)).context.split('\n');
  assert.equal(pack.find((line) => line.startsWith('the files the work changed')), `the files the work changed since the plan began: ${FILE}, what `
    + 'its commits changed, which git cannot name: the commit it began at is not in this clone (read its commits in the branch\'s git log)');
});

// a review agent's own transcript as the host writes it: every row a side chain of the agent (`calls`: the tools its first answer called)
const agentTranscript = (calls) => `${[{ type: 'user', isSidechain: true, agentId: 'a1', message: { content: 'review' } },
  { type: 'assistant', isSidechain: true, agentId: 'a1', timestamp: '2026-11-02T08:00:00.000Z', effort: 'high',
    message: { model: 'claude-opus-5-5', content: calls.map(([name, input]) => ({ type: 'tool_use', name, input })) } },
].map((row) => JSON.stringify(row)).join('\n')}\n`;

test('[I-42] a review step\'s required skill: the pack says to load it first; a pass whose agent did not is no pass', async () => {
  const method = JSON.parse(REVIEWED);
  method.plan = { model: 'opus', effort: 'high', skill: { name: 'plan-way', required: false } };
  method.review[0].skill = { name: 'bug-hunt', required: true };
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': `${JSON.stringify(method)}\n`,
    '.claude/skills/bug-hunt/SKILL.md': '# how we hunt\n', '.claude/skills/plan-way/SKILL.md': '# how we plan\n' } });
  io.env = { userHome: () => '/home/ana' };
  writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  const madeReady = stepRows(io, 'decisionbook.add').find((row) => row.codes['plan-ready']);
  assert.deepEqual([madeReady.codes['model-plan-unread'], madeReady.codes['skill-plan-unloaded']], [1, 1],
    'READY in a session that did not load the plan skill: traced, never held');
  const pack = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...agent }, io)).context;
  assert.match(pack.split('\n')[0], /^first load the skill bug-hunt with the Skill tool/u);
  committedAs(io, 'c1', 'b\n');
  const stop = (message) => handlers.reviewStop({ hook_event_name: 'SubagentStop', ...agent, last_assistant_message: message,
    agent_transcript_path: '/home/ana/t/agent-a1.jsonl' }, io);
  io.home.writeAtomic('t/agent-a1.jsonl', agentTranscript([['Skill', { skill: 'another' }], ['Read', { file_path: FILE }]]));
  assert.equal((await stop('VERDICT: PASS')).code, 'review-pass');
  assert.match((await closeAnswer(io, id))[1], /^close-unreviewed: [^:]+: 1 decisions-diff by agent \(its agent passed without loading the skill bug-hunt: no pass; run it again, its first call the Skill tool with bug-hunt\)$/u, 'the cause said: the skill, never the model or the effort');
  io.home.writeAtomic('t/agent-a1.jsonl', agentTranscript([['Skill', { skill: 'bug-hunt' }]]));
  await stop('VERDICT: PASS');
  assert.equal(await closeAnswer(io, id), null);
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.place, r.family, r.skill]),
    [[1, 'opus', 'not-loaded'], [1, 'opus', 'loaded']], 'the family and the load read from the agent\'s own side-chain rows');
  assert.deepEqual(stepRows(io, 'decisionbook.review').map((row) => Object.keys(row.codes).filter((c) => c.startsWith('skill-')))
    .flat(), ['skill-review-unloaded', 'skill-review-loaded']);
});

// where the product cannot read the agent's transcript: [what, the path the host hands]
const UNREAD = [['outside the person\'s home', '/data/claude/t/agent-a1.jsonl'], ['no path handed', undefined], ['a Windows path', 'C:\\Users\\ana\\t\\agent-a1.jsonl']];
test('[I-42] a pass whose agent\'s transcript cannot be read is said as that, never as a low model; the person\'s words settle', async () => {
  const method = JSON.parse(REVIEWED);
  method.review[0].skill = { name: 'bug-hunt', required: true };
  for (const [what, path] of UNREAD) {
    const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': `${JSON.stringify(method)}\n`, '.claude/skills/bug-hunt/SKILL.md': '# hunt\n' } });
    io.env = { userHome: () => '/home/ana' };
    writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
    await handlers.start(starting('s1'), io);
    const { id } = await readyOne(io, { plans: ['src/report/**'] });
    committedAs(io, 'c1', 'b\n');
    io.home.writeAtomic('t/agent-a1.jsonl', agentTranscript([['Skill', { skill: 'bug-hunt' }]])); // it did load it, where no read reaches
    await handlers.reviewStop({ hook_event_name: 'SubagentStop', ...agent, last_assistant_message: 'VERDICT: PASS', agent_transcript_path: path }, io);
    assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.verdict, r.skill]), [['pass', 'unread']], what);
    assert.match((await closeAnswer(io, id))[1], /^close-unreviewed: [^:]+: 1 decisions-diff by agent \(its agent passed, but its transcript could not be read here, so whether it loaded the skill bug-hunt is not known: the person decides, in their own words as a decision of key review\.person\)$/u, what);
    assert.deepEqual(stepRows(io, 'decisionbook.review').flatMap((row) => Object.keys(row.codes).filter((c) => c.startsWith('skill-'))), [], 'a load not read is no code');
    const words = 'I read the review myself, it passed';
    await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: words }, io);
    io.session = 's1';
    await added(io, id, { t: 'decision', key: 'review.person', value: 'read', why: 'the person read it', whose: 'person', said: words });
    assert.equal(await closeAnswer(io, id), null, `${what}: the person's own words settle it`);
  }
});

test('[I-42] a step\'s rounds: each fix is said once at the turn\'s end; its rounds spent, the person decides, no agent', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': REVIEWED } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
  await handlers.start(starting('s1'), io);
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  const turnEnds = async () => (await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io)).code;
  const fix = 'FINDING: IMPORTANT | decision | src/report/export.js:1 | rounds half down | 1.005\nVERDICT: FIX';
  await ends(io, fix);
  const first = await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);
  assert.equal(first.code, 'stop-review-fix');
  assert.match(first.reason, /Tell the person this, in these words: "The decisions-diff review asked for a fix \(1 of its 2 rounds asked for fixes so far\)\. It has not passed\."$/u);
  assert.notEqual(await turnEnds(), 'stop-review-fix', 'once for each fix it asks');
  assert.match((await verbs.review(io, { rest: [id] })).text, /1 decisions-diff by agent \(start it with model opus, effort high: a run below them is no pass\): owed, 1 of 2 rounds asked for fixes/u);
  committedAs(io, 'c2', 'c\n');
  await ends(io, fix);
  const asked = await handlers.stop({ hook_event_name: 'Stop', session_id: 's1' }, io);
  assert.deepEqual([asked.code, /ask the person/u.test(asked.reason)], ['stop-review-person', true]);
  // the chat says what the record holds: the sentence is handed whole, the rounds as the review verb says them
  assert.match(asked.reason, /Tell the person this, in these words: "The decisions-diff review asked for fixes in all 2 of its rounds\. It did not pass, and no further run of it counts\. You decide now: tell me in your own words that the work stands as it is, and I record them as your decision, or tell me what to fix\."$/u);
  assert.match((await verbs.review(io, { rest: [id] })).text, /its 2 rounds asked for fixes; the person decides/u);
  await ends(io, 'VERDICT: PASS'); // an agent's pass after its rounds counts nothing
  assert.match((await closeAnswer(io, id))[1], /1 decisions-diff by agent \(start it with model opus, effort high: a run below them is no pass\): its 2 rounds asked for fixes; the person decides/u);
  const words = 'I looked at the export diff myself, it is fine';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: words }, io);
  io.session = 's1';
  await added(io, id, { t: 'decision', key: 'review.person', value: 'looked', why: 'the person reviewed it', whose: 'person', said: words });
  assert.equal(await closeAnswer(io, id), null, 'the person\'s own words settle it');
});

test('[I-42] a step\'s `when`: critical runs on a critical plan, asked where the person\'s words name its id; a skip is traced', async () => {
  const method = { ...JSON.parse(REVIEWED), review: [{ step: 'decisions-diff', by: 'agent', model: 'opus', effort: 'high', when: 'critical' },
    { step: 'decisions-diff', by: 'person', when: 'asked' }] };
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': `${JSON.stringify(method)}\n` } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
  await handlers.start(starting('s1'), io);
  const { id, res } = await readyOne(io, { plans: ['src/report/**'] });
  assert.match(res.text, /review 1 decisions-diff by agent runs on a critical plan only: not run: it runs on a critical plan only, and this plan is normal/u);
  assert.match(res.text, /review 2 decisions-diff by person runs only where the person asks for it by its id: not run: it runs only where/u);
  committedAs(io, 'c1', 'b\n');
  const owedNow = async () => (await closeAnswer(io, id))?.[1] ?? 'closed';
  const ask = async (words) => {
    await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: words }, io);
    io.session = 's1';
    await added(io, id, { t: 'decision', key: 'review.ask', value: 'decisions-diff', why: 'the person asked for it', whose: 'person', said: words,
      ...(planRecords(io, id).some((r) => r.key === 'review.ask') && { supersedes: [`${id}/review.ask`] }) });
  };
  await ask('Please have a person look over the diff as well.'); // their words, but no step's id: free words ask nothing
  assert.match((await verbs.review(io, { rest: [id] })).text, /2 decisions-diff by person: not run: it runs only where the person asks/u);
  await ask('Run the decisions-diff review by me as well.');
  assert.match(await owedNow(), /2 decisions-diff by person$/u, 'their own words named the step: it is owed');
  const looked = 'I looked at it myself, all fine';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: looked }, io);
  await added(io, id, { t: 'decision', key: 'review.person', value: 'looked', why: 'the person reviewed it', whose: 'person', said: looked });
  assert.equal(await owedNow(), 'closed');
  const closedRow = stepRows(io, 'plan.flow').findLast((row) => row.codes['flow-closed']);
  assert.deepEqual(Object.keys(closedRow.codes).filter((code) => code.startsWith('review-skip-')), ['review-skip-level'],
    'the step not run is traced with why; the asked one ran');
  const critical = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': `${JSON.stringify(method)}\n` } });
  writeConfig(critical, { protect: ['src/**'], method: { default: 'reviewed' } });
  const hard = await readyOne(critical, { plans: ['src/report/**'], level: 'critical' });
  assert.match(hard.res.text, /review 1 decisions-diff by agent runs on a critical plan only: it runs on this plan/u);
});

test('[I-42] bug-hunt, in a method that writes e2e tests: its agent gets the hunt pack, its skill first; close waits for each', async () => {
  const pkg = (file) => fs.readFileSync(path.join(path.dirname(require.resolve('@atlasbound/decisionbook')), file), 'utf8');
  const { atlasbound: manifest } = JSON.parse(pkg('package.json'));
  for (const [step, agent] of Object.entries(JSON.parse(pkg('contracts/method.json')).reviewSteps)) {
    assert.ok(manifest.commands.some((c) => c.dest === `.claude/agents/${agent}.md` && pkg(c.src).includes(`name: ${agent}\n`)),
      `setup places the agent of ${step}`);
    assert.ok(manifest.hooks.filter((h) => h.event.startsWith('Subagent')).every((h) => new RegExp(h.matcher, 'u').test(agent)), agent);
  }
  // a company's own method that writes end-to-end tests: the decisions-diff review, then the bug hunt with the team's own skill
  const hunting = (when) => `${JSON.stringify({ schema: 'decisionbook-method/1', id: 'reviewed', title: 'Reviewed', extends: 'e2e',
    review: [...JSON.parse(REVIEWED).review, { step: 'bug-hunt', by: 'agent', model: 'opus', effort: 'high', ...(when && { when }),
      skill: { name: 'acme-bug-hunt', required: true } }] })}\n`;
  const world = (when) => e2eWorld({ default: 'reviewed' }, { '.decisionbook/methods/reviewed.json': hunting(when),
    '.claude/skills/acme-bug-hunt/SKILL.md': '# hunt\n' });
  const io = world();
  const id = await e2ePlan(io, READY_E2E);
  const hunter = { session_id: 's1', agent_type: 'decisionbook-bug-hunt' };
  const hunt = (await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, io)).context.split('\n');
  assert.match(`${hunt[0]}\n${hunt[1]}`, /^first load the skill acme-bug-hunt with the Skill tool[^\n]*\nbug hunt of plan /u);
  assert.match(hunt.at(-1), /^answer with LENS, MUTANT, FINDING, DROPPED, TREE and VERDICT lines only[^\n]*checked before you may stop$/u);
  assert.match((await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...agent }, io)).context, /^review of plan [^\n]+decisions-diff review/u);
  committedAs(io, 'c1', 'test.cart\n', SPEC);
  await thrice(io);
  io.home.writeAtomic('t/agent-h1.jsonl', agentTranscript([['Skill', { skill: 'acme-bug-hunt' }], ['Bash', { command: 'node -e "x"' }]]));
  const huntEnds = (message) => handlers.reviewStop({ hook_event_name: 'SubagentStop', ...hunter, last_assistant_message: message,
    agent_transcript_path: '/home/ana/t/agent-h1.jsonl' }, io);
  await ends(io, 'VERDICT: PASS');
  assert.match((await closeAnswer(io, id))[1], /: 2 bug-hunt by agent \(start it with model opus, effort high: a run below them is no pass\)$/u);
  const kept = await keptFinding(io, id);
  await huntEnds(e2eAnswer([ASSERT(), ...KEPT], { lenses: { edges: 1 }, findings: [`IMPORTANT | product-bug | crash | src/cart/total.js:1 | from:src/cart/run.js:4 | "" -> TypeError | node -e "x" => TypeError browser-none ${kept} | edges | reproduced`] }));
  committedAs(io, 'c2', 'test.cart.more\n', SPEC);
  await thrice(io);
  await huntEnds(e2eAnswer([ASSERT(), ...KEPT]));
  assert.match((await closeAnswer(io, id))[1], /: 1 decisions-diff by agent [^;]+$/u, 'the fix moved the tree: decisions-diff runs again');
  await ends(io, 'VERDICT: PASS');
  assert.equal(await closeAnswer(io, id), null);
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.step, r.place, r.verdict]),
    [['decisions-diff', 1, 'pass'], ['bug-hunt', 2, 'fix'], ['bug-hunt', 2, 'pass'], ['decisions-diff', 1, 'pass']]);
  const normal = world('critical');
  await e2ePlan(normal, READY_E2E);
  const told = await handlers.reviewStart({ hook_event_name: 'SubagentStart', ...hunter }, normal);
  assert.deepEqual([told.code, /does not run its bug-hunt step now: it runs on a critical plan only/u.test(told.context)], ['review-not-run', true]);
});

test('[I-42] a review counts on its step\'s model and effort or above, as the agent\'s rows name them; unread never holds', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', '.decisionbook/methods/reviewed.json': REVIEWED } });
  io.env = { userHome: () => '/home/ana' };
  writeConfig(io, { protect: ['src/**'], method: { default: 'reviewed' } });
  const { id } = await readyOne(io, { plans: ['src/report/**'] });
  committedAs(io, 'c1', 'b\n');
  const ranOn = async (model, effort) => {
    io.home.writeAtomic('t/agent-a1.jsonl', `${JSON.stringify({ type: 'assistant', isSidechain: true, agentId: 'a1', ...(effort && { effort }),
      timestamp: '2026-11-02T08:00:00.000Z', message: { model, content: [{ type: 'text', text: 'VERDICT: PASS' }] } })}\n`);
    await handlers.reviewStop({ hook_event_name: 'SubagentStop', ...agent, last_assistant_message: 'VERDICT: PASS',
      agent_transcript_path: '/home/ana/t/agent-a1.jsonl' }, io);
    return (await closeAnswer(io, id))?.[0] ?? 'closed';
  };
  assert.equal(await ranOn('claude-sonnet-5-5', 'high'), 'close-unreviewed', 'below the step\'s model');
  assert.equal(await ranOn('claude-opus-5-5', 'medium'), 'close-unreviewed', 'below the step\'s effort');
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'review').map((r) => [r.family, r.effort]), [['sonnet', 'high'], ['opus', 'medium']]);
  assert.equal(await ranOn('claude-opus-5-5', null), 'closed', 'an effort the rows do not name is never held');
});

