// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// One list of what holds a plan, one reading of where a question stands: the gate, `ready`, a session's start, the inbox, the plans view and
// Handoff's note say the same of one plan, and no text names a way that then refuses.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers, answers } = require('@atlasbound/decisionbook');
const { bookWorld, readyOne, added, begin, writeConfig, editEvent, ruling, starting, textOf, READING, wire, committedAs, closeAnswer } = require('./world.cjs');

const FILE = 'src/report/export.js';
const ASK = { t: 'question', q: 'Q9', text: 'May a guest export?', decides: 'export.guest', whyNotCode: 'a product rule', proposal: 'no', blocking: true };
const LATER = { t: 'later', answers: 'Q9', by: 'Amy', said: 'we talk about it later' };
const MEANWHILE = { t: 'assumption', q: 'Q9', text: 'guests are refused', why: 'the safe way', changes: 'outcome' };
const ANSWER = { t: 'decision', key: 'export.guest', value: 'no', why: 'their rule', whose: 'person', answers: 'Q9', effect: ['check:AC-1'] };
async function readyWorld(level = 'normal') {
  const io = bookWorld({ files: { [FILE]: 'a\n' } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'standard' } });
  const { id } = await readyOne(io, { level });
  return { io, id, add: (record) => added(io, id, record) };
}
/** What each reader says of plan `id` now: the gate's verdict and code, whether `ready` says READY, the inbox's rows of it, what the plans view misses and
 * lists as open, and the start's text. */
async function readersSay({ io, id }) {
  const gate = ruling(await handlers.preEdit(editEvent(FILE), io));
  const inbox = (await verbs.inbox(io, {})).out.here.filter((row) => row.id === id);
  const [plan] = (await answers.plans(io)).filter((one) => one.id === id);
  const start = textOf(await handlers.session(starting('s9'), io));
  return { gate, inbox, plan, start, ready: (await verbs.ready(io, { rest: [id] })).out.ready }; // last: it may put right what holds the plan
}
const causesIn = ({ inbox }) => inbox.find((row) => row.waits === 'ready').heldBy;

test('a blocking question asked after READY holds the plan at every level, in every reader; either way on lifts it', async () => {
  for (const level of ['normal', 'critical']) {
    const w = await readyWorld(level);
    await w.add(ASK);
    const now = await readersSay(w);
    assert.deepEqual([now.gate, now.ready, causesIn(now), now.plan.unmet], [['deny', 'ready-open-question'], false, ['ready-open-question'], ['ready-open-question']], level);
    assert.ok(now.start.includes('a question waits for their answer') && now.start.includes('May a guest export?'), now.start);
    const { text: review } = await verbs.review(w.io, { rest: [w.id] });
    assert.ok(review.startsWith(`plan ${w.id} runs no review: its method names none\nthe plan is held, and its close with it: `) && review.includes('May a guest export?'), review);
    await w.add(ANSWER);
    const then = await readersSay(w);
    assert.deepEqual([then.gate, then.ready, causesIn(then)], [['allow', 'gate-in-scope'], true, []], `${level}: answered, with no new yes`);
  }
  const w = await readyWorld();
  await w.add([ASK, LATER, MEANWHILE]);
  const now = await readersSay(w);
  assert.deepEqual([now.gate, now.ready, causesIn(now)], [['allow', 'gate-in-scope'], true, []], 'they said to go on, on a stated assumption');
  assert.ok(now.plan.open.some((line) => line.includes('May a guest export?') && line.includes('guests are refused')), 'listed, as assumed for now');
});

test('one the person put off holds no edit of normal work, and every reader says it holds the close; critical work waits', async () => {
  const w = await readyWorld();
  await w.add([ASK, LATER]);
  const now = await readersSay(w);
  assert.deepEqual([now.gate, now.ready, causesIn(now), now.plan.unmet], [['allow', 'gate-in-scope'], true, [], []]);
  assert.deepEqual(now.inbox.filter((row) => row.waits === 'question').map((row) => row.q), ['Q9']);
  for (const text of [now.start, (await verbs.inbox(w.io, {})).text, now.plan.open.join()]) assert.ok(text.includes('put off by Amy') && text.includes('holds the close'), text);
  const critical = await readyWorld('critical');
  await critical.add([ASK, LATER]);
  assert.deepEqual([(await readersSay(critical)).gate, (await readersSay(critical)).ready], [['deny', 'ready-open-question'], false]);
});

test('a question that blocks nothing is listed after READY too, and holds neither the edit nor READY', async () => {
  const w = await readyWorld();
  await w.add({ ...ASK, blocking: false });
  const now = await readersSay(w);
  assert.deepEqual([now.gate, now.ready, now.inbox.filter((row) => row.waits === 'question').map((row) => row.q)], [['allow', 'gate-in-scope'], true, ['Q9']]);
});

test('what holds a READY plan stands in the plans view and in what Handoff\'s note gets, not a conflict alone', async () => {
  const w = await readyWorld();
  writeConfig(w.io, { protect: ['src/**'], method: { default: 'critical' } });
  const now = await readersSay(w);
  assert.deepEqual([now.gate, now.plan.unmet, causesIn(now)], [['deny', 'plan-method-moved'], ['plan-method-moved'], ['plan-method-moved']]);
  assert.ok(now.plan.open.includes('held: its development method moved'), now.plan.open.join());
});

test('a question parked with a teammate is theirs: no denial or start asks the person for it; put off too, it is one row', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n' } });
  writeConfig(io, { protect: ['src/**'] });
  const id = await begin(io);
  const parked = { ...ASK, to: 'Emma', source: 'the issue' };
  await added(io, id, [{ t: 'link', rel: 'plans', to: `file:${FILE}`, why: 'the export' }, parked]);
  const denied = await handlers.preEdit(editEvent(FILE), io);
  assert.equal(denied.code, 'plan-draft-here');
  assert.ok(!denied.reason.includes('May a guest export?'), denied.reason);
  assert.ok(!textOf(await handlers.session(starting('s9'), io)).split('\n').some((line) => line.includes('Ask them') && line.includes('May a guest export?')));
  const w = await readyWorld();
  await w.add([parked, LATER]);
  const rows = (await readersSay(w)).inbox.filter((row) => row.q === 'Q9');
  assert.deepEqual(rows.map((row) => row.waits), ['parked']);
  assert.ok((await verbs.inbox(w.io, {})).text.includes('holds the close'));
});

test('an answered question asked again is open again in the plan pack too: what stands in for it is said', async () => {
  const w = await readyWorld();
  await w.add([ASK]);
  await w.add(ANSWER);
  await w.add([{ ...ASK, text: 'May a guest export a draft?' }, LATER, MEANWHILE]);
  w.io.state.branch = 'feat/next';
  const pack = (await verbs.pack(w.io, { rest: [FILE] })).out.text;
  assert.ok(pack.includes('guests are refused'), pack);
});

test('a small fix the person let grow past its level is held by that in every reader', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', 'src/b.js': 'b\n', 'src/c.js': 'c\n' } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'standard' } }); // one method for every level: the level alone moves
  const { id } = await readyOne(io, { level: 'micro', plans: [FILE, 'src/b.js'] });
  const event = { ...editEvent('src/c.js'), tool_use_id: 't1', permission_mode: 'default' };
  assert.equal((await handlers.preEdit(event, io)).code, 'plan-outside');
  await handlers.postEdit({ ...event, hook_event_name: 'PostToolUse' }, io);
  const now = await readersSay({ io, id });
  assert.deepEqual([now.gate, now.ready, causesIn(now), now.plan.unmet], [['deny', 'plan-outgrown'], false, ['plan-outgrown'], ['plan-outgrown']]);
  assert.ok(now.start.includes('its level is higher than its READY\'s'), now.start);
});

test('a danger zone or a risk area the policy names after READY holds the plan in every reader, and says what it lacks', async () => {
  for (const [name, more] of [['a danger zone', { danger: ['src/report/**'] }], ['a risk area', { risk: ['report'] }]]) {
    const w = await readyWorld();
    writeConfig(w.io, { protect: ['src/**'], method: { default: 'standard' }, ...more });
    const now = await readersSay(w);
    assert.deepEqual([now.gate, now.ready, causesIn(now), now.plan.unmet], [['deny', 'plan-outgrown'], false, ['plan-outgrown'], ['plan-outgrown']], name);
    assert.ok(now.start.includes('its level is higher than its READY\'s') && !now.start.includes('pass in silence'), now.start);
    const { reason } = await handlers.preEdit(editEvent(FILE), w.io);
    assert.ok(reason.includes('it is critical work now: ') && reason.includes('lacks research, ') && reason.includes(`\`atlasbound decisionbook ready ${w.id}\``), reason);
    assert.equal((await closeAnswer(w.io, w.id))[0], 'plan-outgrown', 'what holds its edits holds its close');
  }
});

test('a plan set aside is not closed as shipped, and one held is not closed: each says what lifts it, and then it closes', async () => {
  const w = await readyWorld();
  committedAs(w.io, 'c1', 'b\n');
  await w.add({ t: 'aside', by: 'Amy', said: 'Drop this work.' });
  const [code, said] = await closeAnswer(w.io, w.id);
  assert.deepEqual([code, said.includes(`\`atlasbound decisionbook ready ${w.id}\` takes it up again`)], ['plan-set-aside', true], said);
  assert.equal((await verbs.ready(w.io, { rest: [w.id] })).out.ready, true);
  await w.add({ t: 'decision', key: 'export.fee', value: 'five a month', why: 'a default', whose: 'assumed' });
  const [held, why] = await closeAnswer(w.io, w.id);
  assert.deepEqual([held, why.includes('nothing was written') && why.includes('"export.fee = five a month"') && why.includes('their yes again')], ['plan-yes-taken', true], why);
  await w.add({ t: 'confirm', by: 'Amy', said: 'yes, that too' });
  assert.equal(await closeAnswer(w.io, w.id), null);
});

test('the reply gives the reason a "start" is no yes to the plan, as it does for an approval', async () => {
  const io = bookWorld({ files: { [FILE]: 'a\n', 'src/b.js': 'b\n' } });
  writeConfig(io, { protect: ['src/**'] });
  await handlers.start(starting('s1'), io);
  io.session = 's1';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'Sınır 99 olsun. Aşılınca ne olacağından emin değilim, sonra konuşuruz. Sen başla.' }, io);
  const made = await verbs.create(io, { rest: [wire({ title: 'Cap the export', why: 'too large', success: 'it is capped', kind: 'refactor', level: 'micro',
    records: [READING, { t: 'link', rel: 'plans', to: `file:${FILE}`, why: 'the cap' }, { t: 'link', rel: 'plans', to: 'file:src/b.js', why: 'the other' }, ASK, { ...LATER, by: '', said: 'Aşılınca ne olacağından emin değilim, sonra konuşuruz.' }, MEANWHILE] })] });
  assert.ok(made.text.includes('the plan changes more than one source file') && made.text.includes('is no yes to this plan'), made.text);
});

test('a record whose list is a text, or whose words are none, is refused by its field, never a crash', async () => {
  const { add } = await readyWorld();
  for (const field of ['keeps', 'supersedes', 'effect', 'files']) {
    for (const [value, whose] of [['p0/k', 'person'], ['p0/k', 'assumed'], [{ a: 1 }, 'person']]) {
      const err = await add({ ...ANSWER, key: 'export.other', answers: undefined, effect: undefined, whose, [field]: value }).then(() => null, (one) => one);
      assert.ok(err?.code === 'record-invalid' && err.message.includes(`decision.${field} is not `), `${field} ${whose}: ${err?.stack}`);
    }
  }
  for (const text of [5, null, { a: 1 }]) {
    const err = await add({ t: 'item', kind: 'no-fork', text }).then(() => null, (one) => one);
    assert.ok(err?.code === 'record-invalid' && err.message.includes('item.text is not '), `no-fork: ${err?.stack}`);
  }
});

test('a plan whose start this clone does not hold, and no commit of it either: nothing is recorded, and the fetch is named', async () => {
  const w = await readyWorld();
  const { commits, shared } = w.io.git;
  Object.assign(w.io.git, { commits: async (base) => (base === null ? [] : null), shared: async () => null }); // the port's answer for a commit that is not here
  const close = () => verbs.close(w.io, { rest: [w.id], flags: { subject: 'the rows' } });
  const empty = await close();
  assert.deepEqual([empty.out.code, empty.text.includes('git fetch <remote> h0, brings it back')], ['plan-close-empty', true], empty.text);
  Object.assign(w.io.git, { commits, shared }); // fetched
  w.io.state.commits = [{ sha: 'c1', subject: 'the rows', body: '', files: [FILE], after: 'h0' }];
  assert.equal((await close()).out.code, 'plan-closed');
  const gone = await readyWorld();
  await gone.add({ t: 'aside', by: 'Amy', said: 'set it aside' });
  assert.ok((await verbs.inbox(gone.io, {})).out.here.every((row) => row.waits === 'aside'), 'set aside: no open plan is left behind');
});
