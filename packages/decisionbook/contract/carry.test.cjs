// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// What crosses /clear beside the plan (ADR I-39): a shape is a line of the task word for word, written only where it stands in a message
// the person typed; at READY the person's task as they wrote it is kept in their home; a later session's start gives both in one frame
// of data, in its own room, where the plan's method carries them, and nothing where it carries none.
const test = require('node:test');
const assert = require('node:assert/strict');
const { verbs, handlers, codes: { WORDS } } = require('@atlasbound/decisionbook');
const { bookWorld, begin, added, refusedWith, planRecords, writeConfig, textOf, starting } = require('./world.cjs');

const TASK = 'Export the report as CSV: the first line is the header id,name,email and every row follows it in that order.';
const told = async (io, prompt = TASK) => {
  await handlers.start({ hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' }, io);
  io.session = 's1';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
};
const COMMITTED = { commits: [{ sha: 'c1', subject: 'the export', body: '', files: ['src/report/export.js'], after: 'h0' }] };
const YES = 'Yes, that is the plan, build it as it stands.';
// a small fix made READY in the session the person told the task in: its file, then their yes in their words
async function readyHere(io, title = 'Report export is slow') {
  const id = await begin(io, { level: 'micro', title });
  await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the export' });
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: YES }, io);
  await added(io, id, { t: 'confirm', by: '', said: YES });
  return { id };
}
const afterClear = (io) => handlers.session({ hook_event_name: 'SessionStart', session_id: 's2', source: 'clear' }, io);

test('[I-39] a shape is written where it stands word for word in a message the person typed, and refused where it does not', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(io);
  const { id } = await readyHere(io);
  await added(io, id, { t: 'shape', text: 'id,name,email', why: 'the CSV header' });
  assert.deepEqual(planRecords(io, id).filter((r) => r.t === 'shape').map((r) => [r.text, r.why]), [['id,name,email', 'the CSV header']]);
  assert.equal((await refusedWith(io, id, { t: 'shape', text: 'id,name,e-mail', why: 'the CSV header' }))[0], 'shape-unquoted');
  assert.equal(planRecords(io, id).filter((r) => r.t === 'shape').length, 1, 'nothing of the refused call was written');
});

test('[I-39] after /clear the next session gets the task as the person wrote it and the shapes, as data, in their own room', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(io);
  const { id } = await readyHere(io);
  await added(io, id, { t: 'shape', text: 'id,name,email', why: 'the CSV header' });
  const text = textOf(await afterClear(io));
  assert.ok(text.includes(WORDS.carryHead) && text.includes(WORDS.carryEnd), text);
  assert.ok(text.includes(`task: ${TASK}`), 'the task, word for word');
  assert.ok(text.includes('- id,name,email   (the CSV header)'), 'the shape, word for word');
  // a long task is cut in the carry's own room, with where the rest is
  const long = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(long, `${TASK} ${'Every column keeps its order and its name. '.repeat(400)}`);
  await readyHere(long);
  const cut = textOf(await afterClear(long));
  const frame = cut.slice(cut.indexOf(WORDS.carryHead), cut.indexOf(WORDS.carryEnd) + WORDS.carryEnd.length);
  assert.ok(Buffer.byteLength(frame) <= 6144, `${Buffer.byteLength(frame)} bytes`);
  assert.ok(frame.includes('~'), 'cut with a mark');
});

test('[I-39] the task carried is the one its own plan was made from, never that of a plan made before it in the same session', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n' }, method: 'standard' });
  await told(io);
  const first = await readyHere(io);
  await verbs.close(Object.assign(io, { state: { ...io.state, ...COMMITTED } }), { rest: [first.id] });
  const next = 'Rename the column id to order_id in the exported file and in its reader.';
  await handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: next }, io);
  await readyHere(io, 'Rename the id column');
  const text = textOf(await afterClear(io));
  assert.deepEqual([text.includes(`task: ${next}`), text.includes(TASK)], [true, false], text);
});

test('[I-39] a plan made again after the first was set aside, or a second plan of one message, carries the real task', async () => {
  const task = 'Export the report as CSV with the header id,name,email. After that, rename the column id to order_id in the reader.';
  const wrong = 'Set that plan aside, it is the wrong file.';
  const built = 'Yes, build that first plan as it stands.';
  for (const [what, between] of [['built', async (say, io, id) => { await say(built); await added(io, id, { t: 'confirm', by: '', said: built }); }], ['set aside', async (say, io, id) => { await say(wrong); await added(io, id, { t: 'aside', by: '', said: wrong }); }], ['one message', async () => null]]) {
    const io = bookWorld({ files: { 'src/report/export.js': 'a\n', 'src/report/read.js': 'b\n' }, method: 'standard' });
    await handlers.start(starting('s1'), io);
    io.session = 's1';
    const say = (prompt) => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt }, io);
    await say(task);
    const first = await begin(io, { level: 'micro', title: 'A first try' });
    await added(io, first, { t: 'link', rel: 'plans', to: 'file:src/report/read.js', why: 'the reader' });
    await between(say, io, first);
    const id = await begin(io, { level: 'micro', title: 'Export the report as CSV' });
    await added(io, id, { t: 'link', rel: 'plans', to: 'file:src/report/export.js', why: 'the export' });
    await say('Yes, that is the plan, build it as it stands.');
    assert.equal((await added(io, id, { t: 'confirm', by: '', said: 'Yes, that is the plan, build it as it stands.' })).out.state.ready, true, what);
    const told = textOf(await handlers.session(starting('s2', 'clear'), io));
    assert.ok(told.includes(`task: ${task.slice(0, 40)}`) && !told.includes('wrong file') && !told.includes(built), `${what}: ${told}`);
  }
});

test('[I-39] a method that carries nothing gives no frame; the plan alone crosses', async () => {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', '.decisionbook/methods/bare.json': `${JSON.stringify({
    schema: 'decisionbook-method/1', id: 'bare', title: 'Bare', extends: 'standard', carry: [] })}\n` } });
  writeConfig(io, { protect: ['src/**'], method: { default: 'bare' } });
  await told(io);
  const { id } = await readyHere(io);
  assert.equal((await verbs.ready(io, { rest: [id] })).out.method.id, 'bare');
  assert.ok(!textOf(await afterClear(io)).includes(WORDS.carryHead));
});

/** A session `s1` told `messages` (a text, or the title and file of a plan made READY there), and what the session after /clear is told of the last plan. */
async function carriedAfter(...messages) {
  const io = bookWorld({ files: { 'src/report/export.js': 'a\n', 'src/mail/send.js': 'b\n' }, method: 'standard' });
  await handlers.start(starting('s1'), io);
  io.session = 's1';
  const say = (prompt, session = 's1') => handlers.prompt({ hook_event_name: 'UserPromptSubmit', session_id: session, prompt }, io);
  for (const one of messages) {
    if (typeof one === 'string') await say(one);
    else {
      const id = await begin(io, { level: 'micro', title: one.title });
      await added(io, id, { t: 'link', rel: 'plans', to: `file:${one.file}`, why: 'the code' });
      if (one.readyIn) { await handlers.start(starting(one.readyIn), io); io.session = one.readyIn; }
      await say(YES, io.session);
      assert.equal((await added(io, id, { t: 'confirm', by: '', said: YES })).out.state.ready, true, one.title);
    }
  }
  return textOf(await handlers.session(starting('s9', 'clear'), io)).split('\n').filter((line) => [UNTOLD, NONE].includes(line) || (line.startsWith('  ') && !line.startsWith('  shapes')));
}
const TWO = 'Set the export timeout to 30 seconds in src/report/export.js. Make the mail export use a semicolon delimiter in src/mail/send.js.';
const [EXPORT, MAIL] = [{ title: 'Timeout', file: 'src/report/export.js' }, { title: 'Semicolon in the mail export', file: 'src/mail/send.js' }];
const [UNTOLD, NONE] = [WORDS.carryUntold, WORDS.carryNone];

test('[I-39] the task carried is what asked for this very plan, READY in another session or after an unrelated message', async () => {
  const between = 'Show me the full plan for the first one once more please';
  assert.deepEqual(await carriedAfter(TWO, { ...EXPORT, readyIn: 's2' }), [`  task: ${TWO}`], 'made in one session, READY in another');
  assert.deepEqual(await carriedAfter(TWO, EXPORT, between, MAIL), [`  task: ${TWO}`], 'never the message between');
  const next = 'Please add the total to the footer of the mail export.';
  assert.deepEqual(await carriedAfter(TWO, EXPORT, next, { ...MAIL, title: 'Add the total to the mail footer' }), [`  task: ${next}`], 'a task typed since, on this plan');
  assert.deepEqual(await carriedAfter('Bitte die Fusszeile anpassen, wie besprochen.', EXPORT, between, MAIL),
    ['  task: Bitte die Fusszeile anpassen, wie besprochen.', `  task: ${between}`, UNTOLD], 'none is on it by its words: all are given, and the person is asked');
  assert.deepEqual(await carriedAfter(EXPORT), [NONE], 'no message of theirs is kept: said, and nothing stands in for it');
});
