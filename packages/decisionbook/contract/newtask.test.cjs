// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// A later session and the plan an earlier one left open. A READY plan is frozen: the session's start gives it as the intake to build
// from (the same text after /resume-handoff) and a task prompt adds nothing to it. Its edits pass in a session that works on it: one
// that resumed the handoff or began with no new task; a session that began with a new task is denied and plans its own (a teammate's
// READY plan is no cover for another job's edits), or records that the person goes on with the plan. A draft is said as the work in
// progress and a denial under it names its ONE next call.
const test = require('node:test');
const assert = require('node:assert/strict');
const decisionbook = require('@atlasbound/decisionbook');
const { AFFECTS, READING, readFor, added, committedAs, bookWorld, readyOne, starting, writeConfig, textOf, planTextOf, LEVEL_KEPT } = require('./world.cjs');

const { handlers } = decisionbook;
const { WORDS } = decisionbook.codes;
const TASK = 'Add tenants and quotas to the scheduler, with tests';
/** How a READY plan's start opens: its title line, then the freeze, in the words of words.json. */
const intake = (id) => `Plan ${id} READY on feat/export: Report export is slow\n${WORDS.frozen}\n${WORDS.data}\n${LEVEL_KEPT}\n`
  + 'why: large exports time out\nfiles: app/x.rb\n';

/** A READY plan of an earlier session, app/** protected, and a later session `session` started; `prompt` and `edit` are that session's. */
async function earlierWorld(session = 's2') {
  const io = bookWorld({ files: { 'app/x.rb': 'class X\n' } });
  writeConfig(io, { protect: ['app/**'] });
  const { id } = await readyOne(io, { plans: ['app/x.rb'] });
  await handlers.start(starting(session), io);
  const prompt = (text) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: session, prompt: text }, io);
  const edit = () => handlers.preEdit({ hook_event_name: 'PreToolUse', session_id: session, tool_name: 'Edit', tool_input: { file_path: '/fake/app/x.rb' } }, io);
  return { io, id, prompt, edit };
}

test('a later session gets the READY plan as the frozen intake; a new task is no cover for its edits until the person resumes', async () => {
  const { io, id, prompt, edit } = await earlierWorld();
  const start = planTextOf(await handlers.session(starting('s2'), io));
  assert.ok(start.startsWith(intake(id)), start);
  assert.ok(!/earlier session|"t":"resume"|--file /.test(start), 'no call to send before the work goes on');
  const asked = await prompt(TASK);
  const other = await edit();
  assert.deepEqual([other.verdict, other.code, other.plan], ['deny', 'plan-other-task', id], 'another task\'s edit inside the plan is not silent');
  // the message already says that the plan stands and each thing it may ask for, in the denial's own words
  for (const said of [textOf(asked), other.reason]) {
    for (const way of [`plan ${id} (Report export is slow) stands READY on this branch from an earlier session`, '{"t":"resume","why":', 'Other work: one `atlasbound decisionbook new` naming its files, that plan\'s files too',
      `\`atlasbound decisionbook close ${id}\``, '{"t":"aside","by":"","said":']) assert.ok(said.includes(way), `${way}\n${said}`);
  }
  const resumed = await prompt('/resume-handoff');
  assert.equal(resumed.code, 'prompt-resume');
  assert.equal(resumed.context, `## DecisionBook's shared part\n${start}`, 'after the person\'s /resume-handoff: the same intake');
  assert.deepEqual([(await edit()).verdict, (await edit()).code], ['allow', 'gate-in-scope']);
});

test('beside an earlier session\'s READY plan each way the prompt names works: a second plan, the close, setting it aside', async () => {
  const ways = {
    'a second plan of the same file': async ({ io }) => (await decisionbook.verbs.create(io, { rest: [JSON.stringify({ title: 'Quotas', why: 'tenants', success: 'they hold', kind: 'refactor', level: 'micro',
      records: [READING, { t: 'link', rel: 'plans', to: 'file:app/x.rb', why: 'the quota' }] })] })).out.code,
    'closing it': async ({ io, id }) => {
      committedAs(io, 'c1', 'class Y\n', 'app/x.rb');
      return (await decisionbook.verbs.close(io, { rest: [id] })).out.code;
    },
    'setting it aside': async ({ io, id }) => (await added(io, id, { t: 'aside', by: '', said: 'Set the export plan aside.' })).out.state.state,
  };
  const got = [];
  for (const [name, way] of Object.entries(ways)) {
    const w = await earlierWorld();
    await w.prompt(`${TASK}. Set the export plan aside.`);
    w.io.session = 's2';
    got.push([name, await way(w)]);
  }
  assert.deepEqual(got, [['a second plan of the same file', 'plan-created'], ['closing it', 'plan-closed'], ['setting it aside', 'aside']]);
});

test('two tasks in one message: once the first plan is closed, the second still quotes that message as theirs', async () => {
  const { io, id, prompt } = await earlierWorld();
  io.session = 's2';
  const second = 'Make the mail export use a semicolon.';
  await prompt(`Go on with the export plan. ${second}`);
  committedAs(io, 'c1', 'class Y\n', 'app/x.rb');
  assert.equal((await decisionbook.verbs.close(io, { rest: [id] })).out.code, 'plan-closed');
  const made = await decisionbook.verbs.create(io, { rest: [JSON.stringify({ title: 'Semicolon', why: 'asked', success: 'it shows', kind: 'refactor', level: 'micro',
    records: [READING, { t: 'decision', key: 'mail.delimiter', value: 'semicolon', why: 'asked', whose: 'person', said: second }] })] });
  assert.deepEqual(made.out.theirs.map((d) => [d.key, d.said]), [['mail.delimiter', second]]);
});

test('a session that began with a new task builds from the READY plan once it records that the person goes on with it', async () => {
  const { io, id, prompt, edit } = await earlierWorld();
  await prompt(TASK);
  assert.equal((await edit()).code, 'plan-other-task');
  io.session = 's2';
  await decisionbook.verbs.add(io, { rest: [id, JSON.stringify({ t: 'resume', why: 'the person goes on with the export plan' })] });
  assert.deepEqual([(await edit()).verdict, (await edit()).code], ['allow', 'gate-in-scope'], 'its write to the plan says it works on it');
  await handlers.start(starting('s3'), io);
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's3', prompt: 'devam' }, io);
  const later = await handlers.preEdit({ hook_event_name: 'PreToolUse', session_id: 's3', tool_name: 'Edit', tool_input: { file_path: '/fake/app/x.rb' } }, io);
  assert.equal(later.code, 'gate-in-scope', 'a session begun with a short reply goes on with the plan (after /clear)');
});

// the session's own plan lacks only the person's yes: the denial names this plan, whose each missing part is and the ONE call that shows it
test('an edit while the branch\'s plan is a draft is denied, naming that plan, what it lacks, whose it is and its one call', async () => {
  const io = bookWorld({ files: { 'app/x.rb': 'class X\n' } });
  writeConfig(io, { protect: ['app/**'] });
  await handlers.start(starting('s2'), io);
  const made = await decisionbook.verbs.create(io, { rest: [JSON.stringify({ title: 'Quota statement', why: 'teams share it', success: 'quotas hold', kind: 'refactor',
    level: 'micro', records: [AFFECTS, { t: 'research', tool: 'read', asked: 'how x starts', answer: 'class X', source: 'app/x.rb:1' }, { t: 'item', kind: 'feature', text: 'quotas' },
      { t: 'link', rel: 'plans', to: 'file:app/x.rb', why: 'the quota' }, { t: 'check', id: 'AC-1', text: 'a quota holds', command: 'rake test' },
      { t: 'item', kind: 'task', text: 'add it', covers: ['AC-1'] }] })] });
  const own = made.out.id;
  await readFor(io, own, ['app/x.rb']);
  const denied = await handlers.preEdit({ hook_event_name: 'PreToolUse', session_id: 's2', tool_name: 'Edit', tool_input: { file_path: '/fake/app/x.rb' } }, io);
  assert.deepEqual([denied.verdict, denied.code], ['deny', 'plan-draft-here']);
  assert.equal(denied.reason, `DecisionBook gate: plan-draft-here: app/x.rb: this branch's plan is not READY yet, so it covers no edit (${own} `
    + 'lacks confirm. The person\'s: their yes to the plan. Show them the plan as it stands now, with its line of who else it affects, and ask whether to go ahead; the yes is their next message, '
    + `never one typed before you showed it. The one call that shows what is missing, as one add you fill and send: \`atlasbound decisionbook ready ${own}\`; the person types no command)`);
  assert.ok(!/earlier session/.test(denied.reason) && !denied.reason.includes('\n'), 'one sentence, no fill-in pasted into the denial');
});

test('an earlier session\'s READY plan, none of this one: a file outside it is asked, a danger path outside it asks the person', async () => {
  const { io, id, edit } = await earlierWorld();
  const write = (file) => handlers.preEdit({ hook_event_name: 'PreToolUse', session_id: 's2', tool_name: 'Write', tool_input: { file_path: `/fake/${file}` } }, io);
  assert.deepEqual([(await edit()).verdict, (await edit()).code], ['allow', 'gate-in-scope']);
  const grown = await write('app/quota.rb'); // the different task's file: asked, told to plan it apart, nothing taken in
  assert.deepEqual([grown.verdict, grown.code, grown.plan], ['ask', 'plan-outside', id]);
  assert.match(grown.reason, /open a new plan for this file/);
  assert.ok(textOf(await handlers.session(starting('s3'), io)).includes('\nfiles: app/x.rb\n'), 'the next session\'s intake names no file asked about');
  const asked = await write('app/db/schema.rb');
  assert.deepEqual([asked.verdict, asked.code, asked.plan, 'context' in asked], ['ask', 'plan-out-of-scope', id, false]);
});
